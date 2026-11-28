import { SetMetadata } from '@nestjs/common';

// Marks a route (or an entire controller) as reachable without a valid
// access token. JwtAuthGuard checks for this before enforcing auth —
// everything else in the app requires a token by default.
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
