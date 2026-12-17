import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { Business } from '../src/businesses/entities/business.entity';
import { Staff } from '../src/staff/entities/staff.entity';
import { Family } from '../src/families/entities/family.entity';
import {
  FamilyMember,
  FamilyMemberRole,
} from '../src/family-members/entities/family-member.entity';
import { Bill, BillFrequency } from '../src/bill/entities/bill.entity';
import {
  FamilyExpense,
  FamilyExpensePaymentMethod,
} from '../src/family-expense/entities/family-expense.entity';
import { Plan } from '../src/plans/entities/plan.entity';
import { PlanEntitlement } from '../src/plans/entities/plan-entitlement.entity';
import { PlanFeature } from '../src/plans/entities/plan-feature.entity';
import {
  PlanType,
  BillingCycle,
  SubscriptionStatus,
} from '../src/subscription/enums';
import { Subscription } from '../src/subscription/entities/subscription.entity';
import { ResourceType, FeatureKey } from '../src/plans/enums';
import { MailService } from '../src/common/mail/mail.service';
import jwtConfiguration from '../src/config/jwt.config';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Covers the remaining backend-gaps.md items implemented in this pass:
 * #1 (GET /plans), #2 (staff invite flow), #4 (supplier ledger), #5 (flat
 * stock-transactions), #6 (FamilyMember.account_id optional), #7 (business
 * settings: invoiceNumberPrefix/defaultTaxRate), and the Customer half of
 * #20 (lastActivityAt).
 */
describe('Group 3 gaps: plans, staff invite, supplier ledger, flat stock, family member, business settings, customer activity (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let jwtConfig: ConfigType<typeof jwtConfiguration>;
  let enterprisePlan: Plan;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);
    jwtService = moduleFixture.get(JwtService);
    jwtConfig = moduleFixture.get(jwtConfiguration.KEY);

    const planRepo = dataSource.getRepository(Plan);
    const entitlementRepo = dataSource.getRepository(PlanEntitlement);
    const featureRepo = dataSource.getRepository(PlanFeature);

    enterprisePlan =
      (await planRepo.findOne({ where: { type: PlanType.ENTERPRISE } })) ??
      (await planRepo.save(
        planRepo.create({
          type: PlanType.ENTERPRISE,
          name: PlanType.ENTERPRISE,
          priceMonthly: 999,
          priceYearly: 9999,
        }),
      ));
    for (const resource of Object.values(ResourceType)) {
      const exists = await entitlementRepo.findOne({
        where: { planId: enterprisePlan.id, resource },
      });
      if (!exists) {
        await entitlementRepo.save(
          entitlementRepo.create({
            planId: enterprisePlan.id,
            resource,
            limit: null,
          }),
        );
      }
    }
    for (const feature of Object.values(FeatureKey)) {
      const exists = await featureRepo.findOne({
        where: { planId: enterprisePlan.id, feature },
      });
      if (!exists) {
        await featureRepo.save(
          featureRepo.create({
            planId: enterprisePlan.id,
            feature,
            enabled: true,
          }),
        );
      }
    }
  });

  afterAll(async () => {
    await app.close();
    await truncateTestDataStandalone();
  });

  async function mintAccessToken(userId: string): Promise<string> {
    return jwtService.signAsync(
      { sub: userId, iss: 'hisabkitab-api', aud: 'hisabkitab-client' },
      {
        secret: jwtConfig.accessSecret,
        expiresIn: jwtConfig.accessExpiresIn,
        algorithm: 'HS256',
      },
    );
  }

  async function createUser(label: string): Promise<User> {
    return dataSource.getRepository(User).save(
      dataSource.getRepository(User).create({
        email: `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: label,
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
  }

  async function createOwner(): Promise<{ user: User; token: string }> {
    const user = await createUser('Owner');
    await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: user.id,
        planId: enterprisePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      }),
    );
    return { user, token: await mintAccessToken(user.id) };
  }

  it('GET /plans is public and shaped per backend-gaps.md #1 (sorted cheapest-first, -1 for unlimited)', async () => {
    const res = await request(app.getHttpServer()).get('/plans').expect(200);
    const plans = res.body as Array<{
      slug: string;
      priceMonthly: number;
      entitlements: { maxBusinesses: number; maxInvoicesPerMonth: number };
      features: string[];
    }>;

    expect(plans.length).toBeGreaterThan(0);
    for (let i = 1; i < plans.length; i++) {
      expect(plans[i].priceMonthly).toBeGreaterThanOrEqual(
        plans[i - 1].priceMonthly,
      );
    }
    const enterprise = plans.find((p) => p.slug === PlanType.ENTERPRISE);
    expect(enterprise).toBeDefined();
    expect(enterprise!.entitlements.maxBusinesses).toBe(-1);
    expect(enterprise!.entitlements.maxInvoicesPerMonth).toBe(-1);
    expect(enterprise!.features).toEqual(
      expect.arrayContaining(Object.values(FeatureKey)),
    );
  });

  it('business settings: invoiceNumberPrefix is used for invoice numbers, defaultTaxRate flows to a product that omits its own, vatRegistered persists and is togglable', async () => {
    const { token } = await createOwner();

    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Prefixed Biz',
        invoiceNumberPrefix: 'KTM-2026-',
        defaultTaxRate: 13,
        vatRegistered: true,
      })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;
    expect((businessRes.body as { vatRegistered: boolean }).vatRegistered).toBe(
      true,
    );

    const getRes = await request(app.getHttpServer())
      .get(`/businesses/${businessId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect((getRes.body as { vatRegistered: boolean }).vatRegistered).toBe(
      true,
    );

    const patchRes = await request(app.getHttpServer())
      .patch(`/businesses/${businessId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ vatRegistered: false })
      .expect(200);
    expect((patchRes.body as { vatRegistered: boolean }).vatRegistered).toBe(
      false,
    );

    const productRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'No explicit tax rate',
        sellingPrice: 100,
        currentStock: 10,
      })
      .expect(201);
    expect((productRes.body as { taxRate: number }).taxRate).toBe(13);

    const invoiceRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        paymentMethod: 'CASH',
        items: [
          { productId: (productRes.body as { id: string }).id, quantity: 1 },
        ],
      })
      .expect(201);
    expect((invoiceRes.body as { invoiceNumber: string }).invoiceNumber).toBe(
      'KTM-2026-000001',
    );
  });

  it('supplier ledger: GET .../suppliers/:id/ledger reflects a purchase and a payment with running balance', async () => {
    const { token } = await createOwner();
    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Ledger Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const productRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Widget', purchasePrice: 10, currentStock: 0 })
      .expect(201);

    const supplierRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/suppliers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Acme Supplies' })
      .expect(201);
    const supplierId = (supplierRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/purchases`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        supplierId,
        purchaseDate: new Date().toISOString().slice(0, 10),
        items: [
          {
            productId: (productRes.body as { id: string }).id,
            quantity: 10,
            unitCost: 10,
          },
        ],
        initialPaymentAmount: 40,
      })
      .expect(201);

    const ledgerRes = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/suppliers/${supplierId}/ledger`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const entries = (
      ledgerRes.body as {
        data: {
          type: string;
          debit: number;
          credit: number;
          runningBalance: number;
        }[];
      }
    ).data;
    expect(entries).toHaveLength(2);
    // Both rows land in the same transaction (purchase create + its
    // initial payment), so created_at (DB now(), stable per transaction)
    // ties between them — assert by type rather than position.
    const purchaseEntry = entries.find((e) => e.type === 'purchase');
    const paymentEntry = entries.find((e) => e.type === 'payment');
    expect(purchaseEntry).toMatchObject({
      debit: 100,
      credit: 0,
      runningBalance: 100,
    });
    expect(paymentEntry).toMatchObject({
      debit: 0,
      credit: 40,
      runningBalance: 60,
    });
  });

  it('flat GET /businesses/:businessId/stock-transactions lists stock-in across products, filterable by type', async () => {
    const { token } = await createOwner();
    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Flat Stock Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const productRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Flat Stock Widget', currentStock: 5 })
      .expect(201);
    const productId = (productRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(
        `/businesses/${businessId}/products/${productId}/stock-transactions/stock-in`,
      )
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 20, reason: 'Restock' })
      .expect(201);

    const flatRes = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/stock-transactions`)
      .query({ type: 'STOCK_IN' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const data = (
      flatRes.body as {
        data: {
          productId: string;
          productName: string;
          quantity: number;
          prevStock: number;
          newStock: number;
        }[];
      }
    ).data;
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({
      productId,
      productName: 'Flat Stock Widget',
      quantity: 20, // signed: positive = stock increased
      prevStock: 5,
      newStock: 25,
    });
  });

  it('a family member can be created without account_id ("tracked only")', async () => {
    const { user } = await createOwner();
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: user.id,
        name: 'Tracked-only Family',
      }),
    );
    const token = await mintAccessToken(user.id);

    const res = await request(app.getHttpServer())
      .post(`/families/${family.id}/members`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Child Without Login', relationship: 'child' })
      .expect(201);

    expect((res.body as { account_id: string | null }).account_id).toBeNull();
  });

  it('mark-paid records amount/date/method, creates a matching FamilyExpense, and rolls a recurring bill to its next cycle (#32)', async () => {
    const { user } = await createOwner();
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: user.id,
        name: 'Mark-Paid Test Family',
      }),
    );
    const member = await dataSource.getRepository(FamilyMember).save(
      dataSource.getRepository(FamilyMember).create({
        family_id: family.id,
        account_id: user.id,
        name: 'Owner',
        role: FamilyMemberRole.ADULT,
      }),
    );
    const bill = await dataSource.getRepository(Bill).save(
      dataSource.getRepository(Bill).create({
        familyId: family.id,
        name: 'Electricity',
        amount: 1500,
        frequency: BillFrequency.MONTHLY,
        dueDate: new Date('2026-01-10'),
      }),
    );
    const token = await mintAccessToken(user.id);

    const res = await request(app.getHttpServer())
      .post(`/families/${family.id}/bills/${bill.id}/mark-paid`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        paidBy: member.id,
        amount: 1450,
        date: '2026-01-08',
        method: FamilyExpensePaymentMethod.ESEWA,
      })
      .expect(201);

    // Recurring (MONTHLY): rolled forward one cycle and reset to PENDING,
    // not left PAID the way a ONE_TIME bill would be.
    const body = res.body as {
      status: string;
      dueDate: string;
      nextDue: string;
      paidBy: string;
    };
    expect(body.status).toBe('PENDING');
    expect(new Date(body.dueDate).toISOString().slice(0, 10)).toBe(
      '2026-02-10',
    );
    expect(body.nextDue).not.toBeNull();
    expect(body.paidBy).toBe(member.id);

    const expense = await dataSource.getRepository(FamilyExpense).findOne({
      where: { familyId: family.id, memberId: member.id },
    });
    expect(expense).not.toBeNull();
    expect(expense).toMatchObject({
      category: 'Electricity',
      isShared: true,
      paymentMethod: FamilyExpensePaymentMethod.ESEWA,
    });
    expect(Number(expense!.amount)).toBe(1450);
    expect(new Date(expense!.date).toISOString().slice(0, 10)).toBe(
      '2026-01-08',
    );
  });

  it("mark-paid falls back to the bill's own amount and today's date when omitted", async () => {
    const { user } = await createOwner();
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: user.id,
        name: 'Mark-Paid Defaults Family',
      }),
    );
    const member = await dataSource.getRepository(FamilyMember).save(
      dataSource.getRepository(FamilyMember).create({
        family_id: family.id,
        account_id: user.id,
        name: 'Owner',
        role: FamilyMemberRole.ADULT,
      }),
    );
    const bill = await dataSource.getRepository(Bill).save(
      dataSource.getRepository(Bill).create({
        familyId: family.id,
        name: 'Internet',
        amount: 2500,
        frequency: BillFrequency.ONE_TIME,
        dueDate: new Date('2026-01-10'),
      }),
    );
    const token = await mintAccessToken(user.id);

    await request(app.getHttpServer())
      .post(`/families/${family.id}/bills/${bill.id}/mark-paid`)
      .set('Authorization', `Bearer ${token}`)
      .send({ paidBy: member.id })
      .expect(201);

    const expense = await dataSource.getRepository(FamilyExpense).findOne({
      where: { familyId: family.id, memberId: member.id },
    });
    expect(Number(expense!.amount)).toBe(2500);
    expect(expense!.paymentMethod).toBeNull();
    // Defaulted to today, not the bill's original due date.
    expect(new Date(expense!.date).toISOString().slice(0, 10)).toBe(
      new Date().toISOString().slice(0, 10),
    );
  });

  it("customer.lastActivityAt reflects the customer's most recent invoice", async () => {
    const { token } = await createOwner();
    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Activity Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const customerRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/customers`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Active Customer' })
      .expect(201);
    const customerId = (customerRes.body as { id: string }).id;

    const beforeRes = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/customers/${customerId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(
      (beforeRes.body as { lastActivityAt: string | null }).lastActivityAt,
    ).toBeNull();

    const productRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Activity Widget', sellingPrice: 10, currentStock: 5 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        paymentMethod: 'CASH',
        customerId,
        items: [
          { productId: (productRes.body as { id: string }).id, quantity: 1 },
        ],
      })
      .expect(201);

    const afterRes = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/customers/${customerId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(
      (afterRes.body as { lastActivityAt: string | null }).lastActivityAt,
    ).not.toBeNull();
  });

  it('staff invite flow end to end: invite -> resolve token -> accept links the account', async () => {
    const { token } = await createOwner();
    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Invite Flow Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const mailService = app.get(MailService);
    const sendSpy = jest
      .spyOn(mailService, 'sendStaffInvite')
      .mockResolvedValue(undefined);

    const inviteRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/staff/invite`)
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'invitee@example.com', role: 'CASHIER' })
      .expect(201);
    expect(inviteRes.body).toMatchObject({ status: 'pending' });
    const staffId = (inviteRes.body as { id: string }).id;

    expect(sendSpy).toHaveBeenCalledTimes(1);
    const acceptUrl = sendSpy.mock.calls[0][1];
    const rawToken = acceptUrl.split('/').pop()!;

    const resolveRes = await request(app.getHttpServer())
      .get(`/invite/${rawToken}`)
      .expect(200);
    expect(resolveRes.body).toMatchObject({
      type: 'staff',
      state: 'pending',
      workspaceName: 'Invite Flow Biz',
      role: 'CASHIER',
    });

    // This invitee's own account doesn't match the invite's recorded
    // email — backend-gaps.md #34's wrong-identity check should reject.
    const inviteeUser = await createUser('Invitee');
    const inviteeToken = await mintAccessToken(inviteeUser.id);
    const wrongIdentityRes = await request(app.getHttpServer())
      .post(`/invite/${rawToken}/accept`)
      .set('Authorization', `Bearer ${inviteeToken}`)
      .expect(403);
    expect((wrongIdentityRes.body as { code: string }).code).toBe(
      'WRONG_IDENTITY',
    );

    // The real invitee (matching email) accepts successfully.
    const realInvitee = await dataSource.getRepository(User).save(
      dataSource.getRepository(User).create({
        email: 'invitee@example.com',
        fullName: 'Real Invitee',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    const realInviteeToken = await mintAccessToken(realInvitee.id);

    const acceptRes = await request(app.getHttpServer())
      .post(`/invite/${rawToken}/accept`)
      .set('Authorization', `Bearer ${realInviteeToken}`)
      .expect(201);
    expect(acceptRes.body).toMatchObject({
      type: 'staff',
      workspaceId: businessId,
      role: 'CASHIER',
    });

    const staffRow = await dataSource
      .getRepository(Staff)
      .findOneOrFail({ where: { id: staffId } });
    expect(staffRow.accountId).toBe(realInvitee.id);
    expect(staffRow.status).toBe('ACTIVE');

    // The token stays resolvable (not single-use in the old 400 sense)
    // but now reports state: "accepted" instead of looking identical
    // to an unknown token.
    const afterAcceptRes = await request(app.getHttpServer())
      .get(`/invite/${rawToken}`)
      .expect(200);
    expect((afterAcceptRes.body as { state: string }).state).toBe('accepted');

    // And a second accept attempt is rejected outright.
    await request(app.getHttpServer())
      .post(`/invite/${rawToken}/accept`)
      .set('Authorization', `Bearer ${realInviteeToken}`)
      .expect(400);

    sendSpy.mockRestore();
  });

  it('resending an invite rejects once it has already been accepted', async () => {
    const { token } = await createOwner();
    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Resend Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const mailService = app.get(MailService);
    const sendSpy = jest
      .spyOn(mailService, 'sendStaffInvite')
      .mockResolvedValue(undefined);

    const inviteEmail = `resend-${Date.now()}@example.com`;
    const inviteRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/staff/invite`)
      .set('Authorization', `Bearer ${token}`)
      .send({ email: inviteEmail, role: 'CASHIER' })
      .expect(201);
    const staffId = (inviteRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/staff/${staffId}/invite/resend`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    expect(sendSpy).toHaveBeenCalledTimes(2);

    const rawToken = sendSpy.mock.calls[1][1].split('/').pop()!;
    // Must match inviteEmail — accept now checks identity (backend-gaps.md #34).
    const inviteeUser = await dataSource.getRepository(User).save(
      dataSource.getRepository(User).create({
        email: inviteEmail,
        fullName: 'Resend Invitee',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    const inviteeToken = await mintAccessToken(inviteeUser.id);
    await request(app.getHttpServer())
      .post(`/invite/${rawToken}/accept`)
      .set('Authorization', `Bearer ${inviteeToken}`)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/staff/${staffId}/invite/resend`)
      .set('Authorization', `Bearer ${token}`)
      .expect(400);

    sendSpy.mockRestore();
  });
});
