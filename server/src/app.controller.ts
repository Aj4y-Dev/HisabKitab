import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';

@ApiTags('Health')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // Was unintentionally left out of @Public() in Phase 1 of the audit
  // remediation — this root health-check route requires no auth and
  // should not have started 401ing once the global JwtAuthGuard landed.
  @Public()
  @ApiOperation({ summary: 'Health check' })
  @ApiResponse({ status: 200, description: 'Service is up', type: String })
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
