import { Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { QueryNotificationDto } from './dto/query-notification.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';

// No @Public() anywhere here — protected by the global tenant
// JwtAuthGuard like every other non-admin route.
@ApiBearerAuth()
@ApiTags('Notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @ApiOperation({ summary: "List the current user's own notifications" })
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: QueryNotificationDto) {
    return this.notificationsService.listForUser(
      user.id,
      query.page ?? 1,
      query.limit ?? 20,
    );
  }

  @ApiOperation({ summary: 'Unread notification count' })
  @Get('unread-count')
  async unreadCount(@CurrentUser() user: AuthUser) {
    return { count: await this.notificationsService.unreadCount(user.id) };
  }

  @ApiOperation({ summary: 'Mark one notification as read' })
  @Patch(':id/read')
  async markRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.notificationsService.markRead(user.id, id);
    return { message: 'Marked as read.' };
  }

  @ApiOperation({ summary: 'Mark every notification as read' })
  @Post('read-all')
  async markAllRead(@CurrentUser() user: AuthUser) {
    await this.notificationsService.markAllRead(user.id);
    return { message: 'All notifications marked as read.' };
  }
}
