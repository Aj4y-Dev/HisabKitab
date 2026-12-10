import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from './entities/customer.entity';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomerService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
  ) {}

  async create(businessId: string, dto: CreateCustomerDto): Promise<Customer> {
    const customer = this.customerRepo.create({
      ...dto,
      businessId,
    });
    return this.customerRepo.save(customer);
  }

  async findAll(businessId: string): Promise<Customer[]> {
    const customers = await this.customerRepo.find({
      where: { businessId },
      order: { createdAt: 'DESC' },
    });
    return this.attachLastActivity(customers);
  }

  async findOne(id: string, businessId: string): Promise<Customer> {
    const customer = await this.customerRepo.findOne({
      where: { id, businessId },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const [withActivity] = await this.attachLastActivity([customer]);
    return withActivity;
  }

  /**
   * backend-gaps.md #20: lastActivityAt, computed as the most recent of
   * each customer's invoices/khata entries — one round trip regardless of
   * how many customers are passed in.
   */
  private async attachLastActivity(
    customers: Customer[],
  ): Promise<Customer[]> {
    if (customers.length === 0) {
      return customers;
    }

    const ids = customers.map((c) => c.id);
    const rows: { customer_id: string; last_activity: Date }[] =
      await this.customerRepo.manager.query(
        `SELECT customer_id, MAX(created_at) AS last_activity FROM (
           SELECT customer_id, created_at FROM invoices WHERE customer_id = ANY($1)
           UNION ALL
           SELECT customer_id, created_at FROM khata_entries WHERE customer_id = ANY($1)
         ) activity
         GROUP BY customer_id`,
        [ids],
      );

    const lastActivityByCustomer = new Map(
      rows.map((r) => [r.customer_id, r.last_activity]),
    );

    for (const customer of customers) {
      const lastActivity = lastActivityByCustomer.get(customer.id);
      customer.lastActivityAt = lastActivity
        ? new Date(lastActivity).toISOString()
        : null;
    }

    return customers;
  }

  async update(
    id: string,
    businessId: string,
    dto: UpdateCustomerDto,
  ): Promise<Customer> {
    const customer = await this.findOne(id, businessId);
    Object.assign(customer, dto);
    return this.customerRepo.save(customer);
  }

  async remove(id: string, businessId: string): Promise<void> {
    const customer = await this.findOne(id, businessId);
    await this.customerRepo.remove(customer);
  }

  /**
   * Records a cash/full-payment sale: adds to totalPurchases, does NOT
   * touch outstanding since it was paid in full at time of sale.
   */
  async recordPurchase(
    id: string,
    businessId: string,
    amount: number,
  ): Promise<void> {
    await this.assertBelongsToBusiness(id, businessId);
    await this.customerRepo.increment({ id }, 'totalPurchases', amount);
  }

  /**
   * Records a purchase made on credit (khata entry): adds to both
   * totalCredit and outstanding atomically.
   */
  async recordCreditPurchase(
    id: string,
    businessId: string,
    amount: number,
  ): Promise<void> {
    await this.assertBelongsToBusiness(id, businessId);
    await this.customerRepo.increment({ id }, 'totalCredit', amount);
    await this.customerRepo.increment({ id }, 'outstanding', amount);
  }

  /**
   * Records a payment against outstanding credit: adds to totalPayments,
   * subtracts from outstanding. Uses decrement (negative increment) so
   * both updates are atomic single-row UPDATE statements — no read/write race.
   */
  async recordPayment(
    id: string,
    businessId: string,
    amount: number,
  ): Promise<void> {
    await this.assertBelongsToBusiness(id, businessId);
    await this.customerRepo.increment({ id }, 'totalPayments', amount);
    await this.customerRepo.decrement({ id }, 'outstanding', amount);
  }

  private async assertBelongsToBusiness(
    id: string,
    businessId: string,
  ): Promise<void> {
    const exists = await this.customerRepo.exists({
      where: { id, businessId },
    });
    if (!exists) {
      throw new NotFoundException('Customer not found');
    }
  }
}
