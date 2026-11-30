import { Injectable } from '@nestjs/common';
import { BillService } from 'src/bill/bill.service';

@Injectable()
export class BillOverdueSweepJob {
  constructor(private readonly billService: BillService) {}

  async execute(): Promise<number> {
    return this.billService.markOverdueBills();
  }
}
