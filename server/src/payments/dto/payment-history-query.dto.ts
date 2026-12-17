import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';

// Just page/limit from the shared base for now — search/from/to are
// inherited but unused here; no filter beyond "my own payments" was
// asked for (backend-gaps.md #33).
export class PaymentHistoryQueryDto extends PaginationQueryDto {}
