import { Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { QueryNotificationDto } from './dto/query-notification.dto';
import { UnreadCountResponseDto } from './dto/unread-count-response.dto';
import { Notification } from './entities/notification.entity';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';
import { MessageResponseDto } from 'src/common/dto/message-response.dto';

// No @Public() anywhere here — protected by the global tenant
// JwtAuthGuard like every other non-admin route.
@ApiBearerAuth()
@ApiTags('Notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @ApiOperation({ summary: "List the current user's own notifications" })
  @ApiPaginatedResponse(Notification)
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: QueryNotificationDto) {
    return this.notificationsService.listForUser(
      user.id,
      query.page ?? 1,
      query.limit ?? 20,
    );
  }

  @ApiOperation({ summary: 'Unread notification count' })
  @ApiResponse({ status: 200, type: UnreadCountResponseDto })
  @Get('unread-count')
  async unreadCount(@CurrentUser() user: AuthUser) {
    return { count: await this.notificationsService.unreadCount(user.id) };
  }

  @ApiOperation({ summary: 'Mark one notification as read' })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  @Patch(':id/read')
  async markRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.notificationsService.markRead(user.id, id);
    return { message: 'Marked as read.' };
  }

  @ApiOperation({ summary: 'Mark every notification as read' })
  @ApiResponse({ status: 201, type: MessageResponseDto })
  @Post('read-all')
  async markAllRead(@CurrentUser() user: AuthUser) {
    await this.notificationsService.markAllRead(user.id);
    return { message: 'All notifications marked as read.' };
  }
}
