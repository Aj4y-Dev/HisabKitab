import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Notification } from './entities/notification.entity';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

interface CreateNotificationParams {
  recipientId: string;
  eventType: string;
  title: string;
  body: string;
  workspaceType?: string | null;
  workspaceId?: string | null;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
  ) {}

  /**
   * The only write path — called directly by
   * TenantSecurityEventsService for now (Addition C). No public
   * endpoint creates notifications; they're always system-generated.
   */
  async create(params: CreateNotificationParams): Promise<void> {
    const entry = this.notificationRepo.create({
      recipientId: params.recipientId,
      eventType: params.eventType,
      title: params.title,
      body: params.body,
      workspaceType: params.workspaceType ?? null,
      workspaceId: params.workspaceId ?? null,
    });
    await this.notificationRepo.save(entry);
  }

  async listForUser(
    userId: string,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<Notification>> {
    const [data, total] = await this.notificationRepo.findAndCount({
      where: { recipientId: userId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return paginate(data, total, page, limit);
  }

  async unreadCount(userId: string): Promise<number> {
    return this.notificationRepo.count({
      where: { recipientId: userId, readAt: IsNull() },
    });
  }

  async markRead(userId: string, id: string): Promise<void> {
    await this.notificationRepo.update(
      { id, recipientId: userId },
      { readAt: new Date() },
    );
  }

  async markAllRead(userId: string): Promise<void> {
    await this.notificationRepo.update(
      { recipientId: userId, readAt: IsNull() },
      { readAt: new Date() },
    );
  }
}
