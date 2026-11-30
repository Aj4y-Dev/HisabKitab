import { SetMetadata } from '@nestjs/common';
import { FeatureKey } from 'src/plans/enums';

export const REQUIRES_FEATURE_KEY = 'requiresFeature';

/**
 * Marks a route (or a whole controller) as gated behind one or more
 * on/off plan features. Must be paired with @UseGuards(FeatureGuard).
 * Stacks with a class-level @RequiresFeature(...) — FeatureGuard merges
 * class- and method-level requirements (via Reflector.getAllAndMerge)
 * rather than the method overriding the class, so e.g. a report
 * endpoint under a @RequiresFeature(FAMILY_MODULE) controller can add
 * @RequiresFeature(REPORTS) and both get checked.
 */
export const RequiresFeature = (...features: FeatureKey[]) =>
  SetMetadata(REQUIRES_FEATURE_KEY, features);
