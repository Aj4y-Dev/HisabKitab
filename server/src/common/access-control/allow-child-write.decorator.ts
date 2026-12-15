import { SetMetadata } from '@nestjs/common';

export const ALLOW_CHILD_WRITE_KEY = 'allowChildWrite';

/**
 * backend-gaps.md #28: "child write access: none except where
 * explicitly allowed." FamilyAccessGuard blocks every mutating request
 * (POST/PUT/PATCH/DELETE) from a `child` viewer by default on any
 * controller it guards — mark a specific route with this decorator to
 * opt it back in, on the rare case a child genuinely should be able to
 * write something (e.g. contributing to their own savings goal, if
 * that's ever approved). Nothing uses this yet.
 */
export const AllowChildWrite = () => SetMetadata(ALLOW_CHILD_WRITE_KEY, true);
