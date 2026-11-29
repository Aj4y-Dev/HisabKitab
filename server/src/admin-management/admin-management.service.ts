import { Injectable } from '@nestjs/common';
import { AdminAuthService } from 'src/admin-auth/admin-auth.service';

/**
 * Deliberately thin for now — the full "admins" CRUD surface (invite a
 * new admin, list/deactivate admins, change role) lands in the phase
 * that builds admin account management. This exists today only to host
 * the one action that couldn't wait: SUPER_ADMIN resetting another
 * admin's MFA enrollment (the only way mfaEnabled can go back to false
 * once set — see PlatformAdmin entity comment).
 */
@Injectable()
export class AdminManagementService {
  constructor(private readonly adminAuthService: AdminAuthService) {}

  async resetMfa(targetAdminId: string): Promise<void> {
    await this.adminAuthService.resetMfa(targetAdminId);
  }
}
