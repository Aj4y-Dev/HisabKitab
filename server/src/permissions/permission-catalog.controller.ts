import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/auth/decorators/public.decorator';
import { PERMISSION_CATALOG } from './permission-catalog';
import { PermissionCatalogResponseDto } from './dto/permission-catalog-response.dto';

@ApiTags('Permissions')
@Public()
@Controller('permissions')
export class PermissionCatalogController {
  @ApiOperation({
    summary:
      'The full set of resources and actions the UI can gate on ' +
      '(backend-gaps.md #3) — public, no auth required.',
  })
  @ApiResponse({ status: 200, type: PermissionCatalogResponseDto })
  @Get('catalog')
  getCatalog() {
    return { resources: PERMISSION_CATALOG };
  }
}
