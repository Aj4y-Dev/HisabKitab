import {
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  forwardRef,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import {
  Invoice,
  InvoiceStatus,
  PaymentMethod,
} from './entities/invoice.entity';
import { InvoiceItem } from 'src/invoice-item/entities/invoice-item.entity';
import { Product, ProductStatus } from 'src/product/entities/product.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { InvoiceQueryDto } from './dto/invoice-query.dto';
import { KhataService } from 'src/khata-entry/khata-entry.service';
import { StockTransactionService } from 'src/stock-transaction/stock-transaction.service';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

// Explicit status-transition table. A status not listed as a key (or a
// target not in its list) is rejected with 400 rather than silently
// allowed — PAID and CANCELLED are terminal.
const ALLOWED_INVOICE_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  [InvoiceStatus.DRAFT]: [InvoiceStatus.ISSUED, InvoiceStatus.CANCELLED],
  [InvoiceStatus.ISSUED]: [
    InvoiceStatus.PARTIALLY_PAID,
    InvoiceStatus.PAID,
    InvoiceStatus.CANCELLED,
  ],
  [InvoiceStatus.PARTIALLY_PAID]: [InvoiceStatus.PAID, InvoiceStatus.CANCELLED],
  [InvoiceStatus.PAID]: [],
  [InvoiceStatus.CANCELLED]: [],
};

@Injectable()
export class InvoiceService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @Inject(forwardRef(() => KhataService))
    private readonly khataService: KhataService,
    private readonly stockTransactionService: StockTransactionService,
  ) {}

  async create(
    businessId: string,
    createdBy: string,
    dto: CreateInvoiceDto,
  ): Promise<Invoice> {
    if (dto.paymentMethod === PaymentMethod.CREDIT && !dto.customerId) {
      throw new BadRequestException('Credit invoices require a customer');
    }

    try {
      return await this.createInTransaction(businessId, createdBy, dto);
    } catch (err) {
      // Backstop for the (should-be-impossible-now) unique(businessId,
      // invoiceNumber) violation — a clean 409 instead of a raw 500.
      if (this.isUniqueViolation(err)) {
        throw new ConflictException('Invoice number collision — please retry');
      }
      throw err;
    }
  }

  private async createInTransaction(
    businessId: string,
    createdBy: string,
    dto: CreateInvoiceDto,
  ): Promise<Invoice> {
    return this.dataSource.transaction(async (manager) => {
      // Serialize invoice-number generation per business: an advisory
      // lock keyed by businessId, held for the rest of this transaction.
      // Without it, two concurrent invoice creations for the same
      // business can both read the same COUNT(*) and generate duplicate
      // invoice numbers. This needs no schema change (unlike a counter
      // table) and works across multiple app instances since it's a
      // Postgres-side lock, not an in-process one.
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        businessId,
      ]);

      const invoiceNumber = await this.generateInvoiceNumber(
        businessId,
        manager,
      );

      // Build line items first — pricing and tax come from each Product
      // record, never from the request body, so a client can't submit
      // unit_price: 0.01 and buy stock below cost.
      const lineData = await Promise.all(
        dto.items.map((itemDto) =>
          this.buildLineItem(businessId, itemDto, manager),
        ),
      );

      const subtotal = lineData.reduce(
        (sum, l) => sum + l.quantity * l.unitPrice,
        0,
      );
      const lineDiscountTotal = lineData.reduce(
        (sum, l) => sum + l.discount,
        0,
      );
      const taxAmount = lineData.reduce((sum, l) => sum + l.tax, 0);
      const invoiceDiscount = dto.invoiceDiscount ?? 0;
      const discount = lineDiscountTotal + invoiceDiscount;
      const total = subtotal - discount + taxAmount;

      if (total < 0) {
        throw new BadRequestException('Discount cannot exceed subtotal + tax');
      }

      // Credit invoices are unpaid until a khata payment comes in; every
      // other payment method is settled at the point of sale.
      const isCredit = dto.paymentMethod === PaymentMethod.CREDIT;

      const invoice = manager.create(Invoice, {
        businessId,
        customerId: dto.customerId ?? null,
        invoiceNumber,
        subtotal,
        taxAmount,
        discount,
        total,
        paymentMethod: dto.paymentMethod,
        status: isCredit ? InvoiceStatus.ISSUED : InvoiceStatus.PAID,
        amountPaid: isCredit ? 0 : total,
        notes: dto.notes,
        createdBy,
      });

      const savedInvoice = await manager.save(Invoice, invoice);

      const items = lineData.map((l) =>
        manager.create(InvoiceItem, {
          invoiceId: savedInvoice.id,
          productId: l.productId,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discount: l.discount,
          tax: l.tax,
          lineTotal: l.lineTotal,
        }),
      );
      await manager.save(InvoiceItem, items);

      // Deduct stock per line, in the same transaction — if any product
      // doesn't have enough stock, recordSale throws and the whole invoice
      // (and every prior stock deduction in this loop) rolls back.
      for (const l of lineData) {
        await this.stockTransactionService.recordSale(
          l.productId,
          businessId,
          l.quantity,
          `Invoice ${invoiceNumber}`,
          manager,
        );
      }

      if (dto.paymentMethod === PaymentMethod.CREDIT) {
        await this.khataService.recordCreditSale(
          dto.customerId!,
          businessId,
          total,
          savedInvoice.id,
          `Invoice ${invoiceNumber}`,
          manager,
        );
      }

      const created = await manager.findOneOrFail(Invoice, {
        where: { id: savedInvoice.id },
        relations: { items: true },
      });
      return this.withDue(created);
    });
  }

  private async buildLineItem(
    businessId: string,
    itemDto: { productId: string; quantity: number; discount?: number },
    manager: EntityManager,
  ) {
    const product = await manager.findOne(Product, {
      where: { id: itemDto.productId, businessId },
    });

    if (!product) {
      throw new NotFoundException(`Product ${itemDto.productId} not found`);
    }

    if (product.status !== ProductStatus.ACTIVE) {
      throw new BadRequestException(
        `Product ${product.name} is not active and cannot be sold`,
      );
    }

    const unitPrice = Number(product.sellingPrice);
    const discount = itemDto.discount ?? 0;
    const lineSubtotal = itemDto.quantity * unitPrice - discount;

    if (lineSubtotal < 0) {
      throw new BadRequestException(
        `Discount exceeds line value for product ${product.name}`,
      );
    }

    const taxRate = Number(product.taxRate ?? 0);
    const tax = Math.round(((lineSubtotal * taxRate) / 100) * 100) / 100;
    const lineTotal = lineSubtotal + tax;

    return {
      productId: product.id,
      quantity: itemDto.quantity,
      unitPrice,
      discount,
      tax,
      lineTotal,
    };
  }

  async findAll(
    businessId: string,
    query: InvoiceQueryDto,
  ): Promise<PaginatedResult<Invoice>> {
    const { page, limit, status, customerId, from, to } = query;
    const qb = this.invoiceRepo
      .createQueryBuilder('invoice')
      .where('invoice.business_id = :businessId', { businessId });

    if (status) {
      qb.andWhere('invoice.status = :status', { status });
    }
    if (customerId) {
      qb.andWhere('invoice.customer_id = :customerId', { customerId });
    }
    if (from) {
      qb.andWhere('invoice.created_at >= :from', { from });
    }
    if (to) {
      qb.andWhere('invoice.created_at <= :to', { to });
    }

    qb.orderBy('invoice.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return paginate(data.map((i) => this.withDue(i)), total, page, limit);
  }

  async findOne(id: string, businessId: string): Promise<Invoice> {
    const invoice = await this.invoiceRepo.findOne({
      where: { id, businessId },
      relations: { items: true },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    return this.withDue(invoice);
  }

  /**
   * Applies a payment (e.g. from a khata payment with an invoice
   * `referenceId`, see KhataService) to this invoice's amountPaid, and
   * recomputes status: ISSUED/PARTIALLY_PAID -> PARTIALLY_PAID or PAID.
   * Must run inside the caller's transaction so the invoice update and the
   * khata ledger entry it came from commit atomically.
   */
  async applyPayment(
    invoiceId: string,
    businessId: string,
    amount: number,
    manager: EntityManager,
  ): Promise<Invoice> {
    const invoice = await manager.findOne(Invoice, {
      where: { id: invoiceId, businessId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    if (invoice.status === InvoiceStatus.CANCELLED) {
      throw new BadRequestException(
        'Cannot record a payment against a cancelled invoice',
      );
    }
    if (invoice.status === InvoiceStatus.DRAFT) {
      throw new BadRequestException(
        'Cannot record a payment against a draft invoice',
      );
    }
    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Invoice is already paid in full');
    }

    const due = Number(invoice.total) - Number(invoice.amountPaid);
    if (amount > due) {
      throw new BadRequestException(
        `Payment of ${amount} exceeds amount due (${due})`,
      );
    }

    invoice.amountPaid = Number(invoice.amountPaid) + amount;
    invoice.status =
      invoice.amountPaid >= Number(invoice.total)
        ? InvoiceStatus.PAID
        : InvoiceStatus.PARTIALLY_PAID;

    return manager.save(Invoice, invoice);
  }

  private withDue(invoice: Invoice): Invoice {
    invoice.due = Number(invoice.total) - Number(invoice.amountPaid);
    return invoice;
  }

  async updateStatus(
    id: string,
    businessId: string,
    status: InvoiceStatus,
  ): Promise<Invoice> {
    return this.dataSource.transaction(async (manager) => {
      // Lock the invoice row (not joined to items — pessimistic locks
      // don't mix well with to-many joins in Postgres) so two concurrent
      // status changes on the same invoice queue up instead of racing.
      const invoice = await manager.findOne(Invoice, {
        where: { id, businessId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!invoice) {
        throw new NotFoundException('Invoice not found');
      }

      const allowedNext = ALLOWED_INVOICE_TRANSITIONS[invoice.status] ?? [];
      if (!allowedNext.includes(status)) {
        throw new BadRequestException(
          `Cannot change invoice status from ${invoice.status} to ${status}`,
        );
      }

      const items = await manager.find(InvoiceItem, {
        where: { invoiceId: invoice.id },
      });

      if (status === InvoiceStatus.CANCELLED) {
        // Compensating actions, same transaction as the status change:
        // return every line's stock, and reverse the credit-sale khata
        // entry if this was a credit invoice — otherwise a cancelled
        // invoice silently leaves stock short and the customer's
        // outstanding balance wrong.
        //
        // Lock ordering: invoice (already locked above), then product
        // rows sorted by id, then the customer/khata row. `items` comes
        // back in whatever order invoice_items happens to store them —
        // NOT necessarily product id order — and recordReturn() below
        // takes a pessimistic_write lock on each product row it touches.
        // Two concurrent cancellations of different invoices that share
        // the same two products, added in opposite order on each
        // invoice, would otherwise lock them in opposite order and
        // deadlock (txn A holds product X, waits on Y; txn B holds Y,
        // waits on X). Sorting by productId first makes every
        // transaction acquire shared product locks in the same order, so
        // they queue up instead of deadlocking.
        const sortedItems = [...items].sort((a, b) =>
          a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : 0,
        );
        for (const item of sortedItems) {
          await this.stockTransactionService.recordReturn(
            item.productId,
            businessId,
            item.quantity,
            `Invoice ${invoice.invoiceNumber} cancelled`,
            manager,
          );
        }

        if (
          invoice.paymentMethod === PaymentMethod.CREDIT &&
          invoice.customerId
        ) {
          await this.khataService.recordAdjustment(
            invoice.customerId,
            businessId,
            -Number(invoice.total),
            `Reversal: Invoice ${invoice.invoiceNumber} cancelled`,
            manager,
          );
        }
      }

      invoice.status = status;
      const saved = await manager.save(Invoice, invoice);
      saved.items = items;
      return this.withDue(saved);
    });
  }

  private async generateInvoiceNumber(
    businessId: string,
    manager: EntityManager,
  ): Promise<string> {
    const business = await manager.findOne(Business, {
      where: { id: businessId },
    });
    const prefix = business?.invoiceNumberPrefix || 'INV-';
    const count = await manager.count(Invoice, { where: { businessId } });
    return `${prefix}${String(count + 1).padStart(6, '0')}`;
  }

  // Postgres unique_violation is SQLSTATE 23505. TypeORM wraps the driver
  // error in a QueryFailedError but keeps the original `.code` on it.
  private isUniqueViolation(err: unknown): boolean {
    return (
      typeof err === 'object' &&
      err !== null &&
      (err as { code?: string }).code === '23505'
    );
  }
}
