import { Request } from 'express';
import * as requestIp from 'request-ip';
import { UAParser } from 'ua-parser-js';

export interface RequestMeta {
  ipAddress: string | null;
  deviceInfo: string | null;
}

export function extractRequestMeta(req: Request): RequestMeta {
  const ipAddress = requestIp.getClientIp(req);

  const userAgent = req.headers['user-agent'];
  let deviceInfo: string | null = null;

  if (userAgent) {
    const result = new UAParser(userAgent).getResult();
    const browser = result.browser.name ?? 'Unknown browser';
    const os = result.os.name ?? 'Unknown OS';
    const device = result.device.type ?? 'desktop';
    deviceInfo = `${browser} on ${os} (${device})`;
  }

  return { ipAddress, deviceInfo };
}
