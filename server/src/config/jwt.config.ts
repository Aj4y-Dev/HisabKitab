import { registerAs } from '@nestjs/config';
import type { StringValue } from 'ms';

export default registerAs('jwt', () => {
  const accessSecret = process.env.JWT_ACCESS_SECRET;
  const refreshSecret = process.env.JWT_REFRESH_SECRET;

  const accessExpiresIn = process.env.JWT_ACCESS_EXPIRES_IN as StringValue;

  const refreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN as StringValue;

  if (
    !accessSecret ||
    !refreshSecret ||
    !accessExpiresIn ||
    !refreshExpiresIn
  ) {
    throw new Error('JWT environment variables are missing.');
  }

  return {
    accessSecret,
    refreshSecret,
    accessExpiresIn,
    refreshExpiresIn,
  };
});
