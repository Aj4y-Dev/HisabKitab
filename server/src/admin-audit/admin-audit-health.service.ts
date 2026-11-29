import { Injectable } from '@nestjs/common';

/**
 * In-memory counter of admin audit writes that exhausted every retry
 * and had to be dropped (after being logged at error level — see
 * AdminAuditService.log). Not persisted, resets on restart — that's
 * fine for its purpose, which is "is this instance currently failing to
 * audit, right now," not a historical record (the structured error log
 * is the historical record).
 *
 * Not exposed over HTTP yet — the admin system health endpoint that
 * will read getFailedWriteCount() is a later phase. This exists now so
 * that endpoint has something to read without another refactor.
 */
@Injectable()
export class AdminAuditHealthService {
  private failedWriteCount = 0;

  incrementFailedWrite(): void {
    this.failedWriteCount += 1;
  }

  getFailedWriteCount(): number {
    return this.failedWriteCount;
  }
}
