import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from 'src/product/entities/product.entity';
import { Customer } from 'src/customer/entities/customer.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { Supplier } from 'src/supplier/entities/supplier.entity';
import { Purchase } from 'src/purchase/entities/purchase.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { Bill } from 'src/bill/entities/bill.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { Loan } from 'src/loan/entities/loan.entity';
import { PrivacyMode } from 'src/families/entities/family.entity';
import { FamilyViewer } from 'src/common/access-control/family-access.service';
import {
  visibleBills,
  visibleIncomes,
  visibleLoans,
  visibleSavingsGoals,
} from 'src/common/access-control/family-privacy.util';
import {
  SearchResultGroupDto,
  SearchResultItemDto,
  SearchResultsDto,
} from './dto/search-results.dto';

const LIMIT_PER_GROUP = 6;

function nonEmpty(groups: SearchResultGroupDto[]): SearchResultGroupDto[] {
  return groups.filter((g) => g.items.length > 0);
}

/**
 * backend-gaps.md #35. The frontend mock's "page"/"action" groups (nav
 * labels + quick-action shortcuts, e.g. `client/src/mocks/
 * handlers-search.ts`'s BUSINESS_PAGES/BUSINESS_ACTIONS) are deliberately
 * NOT built here — they're static UI navigation config, never stored
 * anywhere a backend query could reach, and belong entirely client-side
 * (merged into the same command-palette result alongside what this
 * endpoint returns). This only returns the real, data-backed groups.
 *
 * `href` uses the same `/dashboard/b/:businessId/...` /
 * `/dashboard/f/:familyId/...` shell convention the mock already
 * encodes, so results are directly clickable without the frontend
 * needing to rebuild a path per result type.
 */
@Injectable()
export class SearchService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectRepository(Supplier)
    private readonly supplierRepo: Repository<Supplier>,
    @InjectRepository(Purchase)
    private readonly purchaseRepo: Repository<Purchase>,
    @InjectRepository(FamilyMember)
    private readonly familyMemberRepo: Repository<FamilyMember>,
    @InjectRepository(Bill)
    private readonly billRepo: Repository<Bill>,
    @InjectRepository(SavingsGoal)
    private readonly savingsGoalRepo: Repository<SavingsGoal>,
    @InjectRepository(FamilyIncome)
    private readonly familyIncomeRepo: Repository<FamilyIncome>,
    @InjectRepository(Loan)
    private readonly loanRepo: Repository<Loan>,
  ) {}

  async searchBusiness(
    businessId: string,
    q: string | undefined,
  ): Promise<SearchResultsDto> {
    const needle = q?.trim();
    if (!needle) {
      return { groups: [] };
    }
    const like = `%${needle}%`;
    const base = `/dashboard/b/${businessId}`;

    const [products, customers, invoices, suppliers, purchases] =
      await Promise.all([
        this.productRepo
          .createQueryBuilder('p')
          .where('p.business_id = :businessId', { businessId })
          .andWhere(
            '(p.name ILIKE :like OR p.sku ILIKE :like OR p.barcode ILIKE :like)',
            { like },
          )
          .orderBy('p.created_at', 'DESC')
          .take(LIMIT_PER_GROUP)
          .getMany(),
        this.customerRepo
          .createQueryBuilder('c')
          .where('c.business_id = :businessId', { businessId })
          .andWhere(
            '(c.name ILIKE :like OR c.phone ILIKE :like OR c.email ILIKE :like)',
            { like },
          )
          .orderBy('c.created_at', 'DESC')
          .take(LIMIT_PER_GROUP)
          .getMany(),
        this.invoiceRepo
          .createQueryBuilder('inv')
          .leftJoinAndSelect('inv.customer', 'customer')
          .where('inv.business_id = :businessId', { businessId })
          .andWhere(
            '(inv.invoice_number ILIKE :like OR customer.name ILIKE :like)',
            { like },
          )
          .orderBy('inv.created_at', 'DESC')
          .take(LIMIT_PER_GROUP)
          .getMany(),
        this.supplierRepo
          .createQueryBuilder('s')
          .where('s.business_id = :businessId', { businessId })
          .andWhere(
            '(s.name ILIKE :like OR s.company ILIKE :like OR s.phone ILIKE :like)',
            { like },
          )
          .orderBy('s.name', 'ASC')
          .take(LIMIT_PER_GROUP)
          .getMany(),
        this.purchaseRepo
          .createQueryBuilder('pur')
          .leftJoinAndSelect('pur.supplier', 'supplier')
          .where('pur.business_id = :businessId', { businessId })
          .andWhere('supplier.name ILIKE :like', { like })
          .orderBy('pur.created_at', 'DESC')
          .take(LIMIT_PER_GROUP)
          .getMany(),
      ]);

    const groups: SearchResultGroupDto[] = [
      {
        type: 'product',
        label: 'Products',
        items: products.map((p): SearchResultItemDto => ({
          id: p.id,
          type: 'product',
          title: p.name,
          subtitle: p.sku || null,
          href: `${base}/products/${p.id}`,
        })),
      },
      {
        type: 'customer',
        label: 'Customers',
        items: customers.map((c): SearchResultItemDto => ({
          id: c.id,
          type: 'customer',
          title: c.name,
          subtitle: c.phone || c.email || null,
          href: `${base}/customers/${c.id}`,
        })),
      },
      {
        type: 'invoice',
        label: 'Invoices',
        items: invoices.map((inv): SearchResultItemDto => ({
          id: inv.id,
          type: 'invoice',
          title: inv.invoiceNumber,
          subtitle: inv.customer?.name ?? null,
          href: `${base}/invoices/${inv.id}`,
        })),
      },
      {
        type: 'supplier',
        label: 'Suppliers',
        items: suppliers.map((s): SearchResultItemDto => ({
          id: s.id,
          type: 'supplier',
          title: s.name,
          subtitle: s.company || null,
          href: `${base}/suppliers/${s.id}`,
        })),
      },
      {
        type: 'purchase',
        label: 'Purchases',
        // The real Purchase entity has no purchase-number field (unlike
        // the original mock's `purchaseNumber`) — titled by supplier
        // instead, since that's the only text a purchase row carries.
        items: purchases.map((p): SearchResultItemDto => ({
          id: p.id,
          type: 'purchase',
          title: p.supplier.name,
          subtitle: new Date(p.purchaseDate).toISOString().slice(0, 10),
          href: `${base}/purchases/${p.id}`,
        })),
      },
    ];

    return { groups: nonEmpty(groups) };
  }

  async searchFamily(
    familyId: string,
    q: string | undefined,
    viewer: FamilyViewer,
    privacyMode: PrivacyMode,
  ): Promise<SearchResultsDto> {
    const needle = q?.trim();
    if (!needle) {
      return { groups: [] };
    }
    const like = `%${needle}%`;
    const base = `/dashboard/f/${familyId}`;

    const [members, bills, goals, incomes, loans] = await Promise.all([
      this.familyMemberRepo
        .createQueryBuilder('m')
        .where('m.family_id = :familyId', { familyId })
        .andWhere('(m.name ILIKE :like OR m.relationship ILIKE :like)', {
          like,
        })
        .take(LIMIT_PER_GROUP)
        .getMany(),
      this.billRepo
        .createQueryBuilder('b')
        .where('b.family_id = :familyId', { familyId })
        .andWhere('b.name ILIKE :like', { like })
        .take(LIMIT_PER_GROUP)
        .getMany(),
      this.savingsGoalRepo
        .createQueryBuilder('g')
        .where('g.family_id = :familyId', { familyId })
        .andWhere('(g.name ILIKE :like OR g.type ILIKE :like)', { like })
        .take(LIMIT_PER_GROUP)
        .getMany(),
      this.familyIncomeRepo
        .createQueryBuilder('i')
        .where('i.family_id = :familyId', { familyId })
        .andWhere('i.source ILIKE :like', { like })
        .take(LIMIT_PER_GROUP)
        .getMany(),
      this.loanRepo
        .createQueryBuilder('l')
        .where('l.family_id = :familyId', { familyId })
        .andWhere('(l.type ILIKE :like OR l.lender ILIKE :like)', { like })
        .take(LIMIT_PER_GROUP)
        .getMany(),
    ]);

    const groups: SearchResultGroupDto[] = [
      {
        type: 'member',
        label: 'Members',
        // Never role-filtered by row (everyone can see who's in the
        // family — see visibleMembers) and search results carry no
        // income figure, so there's nothing left here to redact.
        items: members.map((m): SearchResultItemDto => ({
          id: m.id,
          type: 'member',
          title: m.name,
          subtitle: m.relationship || null,
          href: `${base}/members`,
        })),
      },
      {
        type: 'bill',
        label: 'Bills',
        items: visibleBills(bills, viewer).map((b): SearchResultItemDto => ({
          id: b.id,
          type: 'bill',
          title: b.name,
          subtitle: null,
          href: `${base}/bills`,
        })),
      },
      {
        type: 'goal',
        label: 'Savings Goals',
        items: visibleSavingsGoals(goals, viewer).map(
          (g): SearchResultItemDto => ({
            id: g.id,
            type: 'goal',
            title: g.name,
            subtitle: g.type || null,
            href: `${base}/savings-goals/${g.id}`,
          }),
        ),
      },
      // The following two groups go beyond the original mock (which
      // only has member/bill/goal) — income and loan rows are at least
      // as sensitive as bills, so leaving them searchable-but-
      // unfiltered would have been a real privacy gap, not just a
      // missing feature.
      {
        type: 'income',
        label: 'Income',
        items: visibleIncomes(incomes, viewer, privacyMode).map(
          (i): SearchResultItemDto => ({
            id: i.id,
            type: 'income',
            title: i.source || 'Income',
            subtitle: null,
            href: `${base}/income`,
          }),
        ),
      },
      {
        type: 'loan',
        label: 'Loans',
        items: visibleLoans(loans, viewer).map((l): SearchResultItemDto => ({
          id: l.id,
          type: 'loan',
          title: l.lender || l.type,
          subtitle: l.lender ? l.type : null,
          href: `${base}/loans`,
        })),
      },
    ];

    return { groups: nonEmpty(groups) };
  }
}
