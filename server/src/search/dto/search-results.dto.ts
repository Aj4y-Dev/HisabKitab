import { ApiProperty } from '@nestjs/swagger';

export class SearchResultItemDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  type!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ nullable: true, type: String })
  subtitle!: string | null;

  @ApiProperty()
  href!: string;
}

export class SearchResultGroupDto {
  @ApiProperty()
  type!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty({ type: [SearchResultItemDto] })
  items!: SearchResultItemDto[];
}

export class SearchResultsDto {
  @ApiProperty({ type: [SearchResultGroupDto] })
  groups!: SearchResultGroupDto[];
}
