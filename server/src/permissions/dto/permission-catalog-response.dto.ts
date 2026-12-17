import { ApiProperty } from '@nestjs/swagger';

// Swagger-only mirror of PermissionCatalogAction/Resource
// (../permission-catalog.ts) — kept separate so that plain data module
// doesn't need to depend on @nestjs/swagger just for documentation.
export class PermissionCatalogActionDto {
  @ApiProperty()
  key!: string;

  @ApiProperty()
  label!: string;
}

export class PermissionCatalogResourceDto {
  @ApiProperty()
  key!: string;

  @ApiProperty()
  label!: string;

  @ApiProperty({ type: [PermissionCatalogActionDto] })
  actions!: PermissionCatalogActionDto[];
}

export class PermissionCatalogResponseDto {
  @ApiProperty({ type: [PermissionCatalogResourceDto] })
  resources!: PermissionCatalogResourceDto[];
}
