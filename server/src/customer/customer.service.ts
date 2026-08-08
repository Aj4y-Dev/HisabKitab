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
    private readonly customerRepository: Repository<Customer>,
  ) {}
  async create(businessId: string, dto: CreateCustomerDto): Promise<Customer> {
    const customer = this.customerRepository.create({ businessId, ...dto });
    return this.customerRepository.save(customer);
  }

  async findAll(businessId: string): Promise<Customer[]> {
    return this.customerRepository.find({ where: { businessId } });
  }

  async findOne(businessId: string, id: string): Promise<Customer> {
    const customer = await this.customerRepository.findOne({
      where: { id, businessId },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    return customer;
  }

  async update(
    businessId: string,
    id: string,
    dto: UpdateCustomerDto,
  ): Promise<Customer> {
    const customer = await this.findOne(businessId, id);

    Object.assign(customer, dto);

    return this.customerRepository.save(customer);
  }

  async remove(businessId: string, id: string): Promise<void> {
    const customer = await this.findOne(businessId, id);
    await this.customerRepository.remove(customer);
  }
}
