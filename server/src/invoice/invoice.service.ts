import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import {
  Invoice,
  InvoiceStatus,
  PaymentMethod,
} from './entities/invoice.entity';
import { InvoiceItem } from 'src/invoice-item/entities/invoice-item.entity';
import { Product } from 'src/product/entities/product.entity';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { KhataService } from 'src/khata-entry/khata-entry.service';
import { StockTransactionService } from 'src/stock-transaction/stock-transaction.service';

@Injectable()
export class InvoiceService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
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

    return this.dataSource.transaction(async (manager) => {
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

      const invoice = manager.create(Invoice, {
        businessId,
        customerId: dto.customerId ?? null,
        invoiceNumber,
        subtotal,
        taxAmount,
        discount,
        total,
        paymentMethod: dto.paymentMethod,
        status: InvoiceStatus.ISSUED,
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

      return manager.findOneOrFail(Invoice, {
        where: { id: savedInvoice.id },
        relations: { items: true },
      });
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

  async findAll(businessId: string): Promise<Invoice[]> {
    return this.invoiceRepo.find({
      where: { businessId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string, businessId: string): Promise<Invoice> {
    const invoice = await this.invoiceRepo.findOne({
      where: { id, businessId },
      relations: { items: true },
    });

    if (!invoice) {
      throw new NotFoundException('Invoice not found');
    }

    return invoice;
  }

  async updateStatus(
    id: string,
    businessId: string,
    status: InvoiceStatus,
  ): Promise<Invoice> {
    const invoice = await this.findOne(id, businessId);

    if (invoice.status === InvoiceStatus.CANCELLED) {
      throw new BadRequestException('Cancelled invoices cannot be modified');
    }

    invoice.status = status;
    return this.invoiceRepo.save(invoice);
  }

  private async generateInvoiceNumber(
    businessId: string,
    manager: EntityManager,
  ): Promise<string> {
    const count = await manager.count(Invoice, { where: { businessId } });
    return `INV-${String(count + 1).padStart(6, '0')}`;
  }
}
