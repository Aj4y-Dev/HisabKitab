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
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { KhataService } from 'src/khata-entry/khata-entry.service';

@Injectable()
export class InvoiceService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    private readonly khataService: KhataService,
  ) {}

  async create(
    businessId: string,
    createdBy: string,
    dto: CreateInvoiceDto,
  ): Promise<Invoice> {
    if (dto.paymentMethod === PaymentMethod.CREDIT && !dto.customerId) {
      throw new BadRequestException('Credit invoices require a customer');
    }

    const taxAmount = dto.taxAmount ?? 0;
    const discount = dto.discount ?? 0;
    // Total is always computed server-side from subtotal/tax/discount —
    // never trust a client-supplied total.
    const total = dto.subtotal + taxAmount - discount;

    if (total < 0) {
      throw new BadRequestException('Discount cannot exceed subtotal + tax');
    }

    return this.dataSource.transaction(async (manager) => {
      const invoiceNumber = await this.generateInvoiceNumber(
        businessId,
        manager,
      );

      const invoice = manager.create(Invoice, {
        businessId,
        customerId: dto.customerId ?? null,
        invoiceNumber,
        subtotal: dto.subtotal,
        taxAmount,
        discount,
        total,
        paymentMethod: dto.paymentMethod,
        status: InvoiceStatus.ISSUED,
        notes: dto.notes,
        createdBy,
      });

      const saved = await manager.save(Invoice, invoice);

      if (dto.paymentMethod === PaymentMethod.CREDIT) {
        // Same transaction as the invoice insert above — if this throws,
        // the invoice insert rolls back too. referenceId links the khata
        // entry back to this invoice for statement/audit purposes.
        await this.khataService.recordCreditSale(
          dto.customerId!,
          businessId,
          total,
          saved.id,
          `Invoice ${invoiceNumber}`,
          manager,
        );
      }

      return saved;
    });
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

  /**
   * Sequential per-business numbering (INV-000001, INV-000002, ...) via
   * count-then-insert, guarded by the unique index on
   * (businessId, invoiceNumber) so no duplicate ever commits. Fine for
   * low/moderate concurrent invoice creation. If multiple staff will be
   * creating invoices simultaneously at real volume, swap this for a
   * dedicated locked sequence — say so if you want that version.
   */
  private async generateInvoiceNumber(
    businessId: string,
    manager: EntityManager,
  ): Promise<string> {
    const count = await manager.count(Invoice, { where: { businessId } });
    return `INV-${String(count + 1).padStart(6, '0')}`;
  }
}
