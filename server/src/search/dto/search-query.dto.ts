import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class SearchQueryDto {
  @ApiPropertyOptional({
    description: 'Search text — empty/missing returns no groups at all',
  })
  @IsOptional()
  @IsString()
  q?: string;
}
