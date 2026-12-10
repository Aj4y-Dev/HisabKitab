import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import { StockTransactionType } from '../entities/stock-transaction.entity';

export class StockTransactionQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  productId?: string;

  @IsOptional()
  @IsEnum(StockTransactionType)
  type?: StockTransactionType;

  @IsOptional()
  @IsUUID()
  performedBy?: string;
}
