import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PlansService } from './plans.service';
import { Public } from 'src/auth/decorators/public.decorator';
import { PublicPlanDto } from './dto/public-plan.dto';

@ApiTags('Plans')
@Public()
@Controller('plans')
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @ApiOperation({
    summary: 'Public plan catalog (pricing page, upgrade dialogs)',
    description:
      'No auth required. Only active plans, cheapest first. ' +
      'entitlements.* is -1 for unlimited.',
  })
  @ApiResponse({ status: 200, type: PublicPlanDto, isArray: true })
  @Get()
  getPlans(): Promise<PublicPlanDto[]> {
    return this.plansService.getPublicPlans();
  }
}
