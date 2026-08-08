import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
} from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';

@Controller('subscriptions')
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @Get(':accountId')
  findByAccount(@Param('accountId') accountId: string) {
    return this.subscriptionService.findByAccount(accountId);
  }

  @Post()
  create(@Body() createSubscriptionDto: CreateSubscriptionDto) {
    return this.subscriptionService.create(createSubscriptionDto);
  }

  @Patch(':accountId/upgrade')
  upgrade(
    @Param('accountId') accountId: string,
    @Body() updateSubscriptionDto: UpdateSubscriptionDto,
  ) {
    return this.subscriptionService.upgrade(accountId, updateSubscriptionDto);
  }

  @Delete(':accountId')
  cancel(@Param('accountId') accountId: string) {
    return this.subscriptionService.cancel(accountId);
  }
}
