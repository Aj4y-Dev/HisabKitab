import { mockRequest } from "./mockRequest";
import type { Business } from "../types";

/**
 * TODO(api): PATCH /api/shop/business
 * Request body: Business (shopName, logoUrl, businessType, panVatNumber,
 *   address, phone, email, currency, taxEnabled, taxRate, invoicePrefix).
 * Response: 200 with the updated Business object.
 * Errors: 400 validation (e.g. invalid PAN/VAT format), 401 unauthenticated,
 *   403 if the caller isn't the shop owner.
 */
export function updateBusiness(business: Business): Promise<Business> {
  return mockRequest(business, { failRate: 0.1 });
}
