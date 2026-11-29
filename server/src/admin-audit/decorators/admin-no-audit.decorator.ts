import { SetMetadata } from '@nestjs/common';

// Opt a specific non-GET admin route OUT of automatic audit logging —
// use sparingly. Intended for routes that are themselves read-only in
// effect despite using a non-GET verb (there are none in this phase;
// kept available for a future case rather than designed in blind).
export const ADMIN_NO_AUDIT_KEY = 'adminNoAudit';
export const AdminNoAudit = () => SetMetadata(ADMIN_NO_AUDIT_KEY, true);
