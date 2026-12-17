import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { Category } from './entities/category.entity';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { setRelation } from 'src/common/utils/relation.util';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

@Injectable()
export class CategoryService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
  ) {}

  async create(businessId: string, dto: CreateCategoryDto): Promise<Category> {
    if (dto.parentId) {
      await this.assertBelongsToBusiness(dto.parentId, businessId);
    }

    const category = this.categoryRepo.create({ ...dto, businessId });
    return this.categoryRepo.save(category);
  }

  async findAll(
    businessId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResult<Category>> {
    const { page, limit, search } = query;
    const qb = this.categoryRepo
      .createQueryBuilder('category')
      .where('category.business_id = :businessId', { businessId });

    if (search) {
      qb.andWhere('category.name ILIKE :search', { search: `%${search}%` });
    }

    qb.orderBy('category.name', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return paginate(data, total, page, limit);
  }

  /**
   * Returns only top-level categories with their direct children attached —
   * handy for rendering a nested picker in one query instead of N+1.
   */
  async findTree(businessId: string): Promise<Category[]> {
    return this.categoryRepo.find({
      where: { businessId, parentId: IsNull() },
      relations: { children: true },
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string, businessId: string): Promise<Category> {
    const category = await this.categoryRepo.findOne({
      where: { id, businessId },
    });

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    return category;
  }

  async update(
    id: string,
    businessId: string,
    dto: UpdateCategoryDto,
  ): Promise<Category> {
    const category = await this.findOne(id, businessId);

    if (dto.parentId) {
      if (dto.parentId === id) {
        throw new BadRequestException('A category cannot be its own parent');
      }
      await this.assertBelongsToBusiness(dto.parentId, businessId);
      await this.assertNoCycle(id, dto.parentId, businessId);
    }

    Object.assign(category, dto);
    // See docs/backend-overview.md's "Changing a relation" convention.
    // findOne() above doesn't currently load the `parent` relation, so
    // this is defensive rather than fixing a live bug today — but
    // `parentId` is a real FK (Category.parent), and Object.assign
    // alone would go stale silently the moment anything ever adds
    // `relations: { parent: true }` to this entity's lookup.
    if (dto.parentId !== undefined) {
      setRelation(
        category,
        'parent',
        'parentId',
        dto.parentId ? { id: dto.parentId } : null,
      );
    }
    return this.categoryRepo.save(category);
  }

  async remove(id: string, businessId: string): Promise<void> {
    const category = await this.findOne(id, businessId);
    // onDelete: 'SET NULL' on children means removing a parent just
    // orphans its children to top-level rather than cascading deletes —
    // confirm that's the behavior you want before this ships.
    await this.categoryRepo.remove(category);
  }

  private async assertBelongsToBusiness(
    id: string,
    businessId: string,
  ): Promise<void> {
    const exists = await this.categoryRepo.exists({
      where: { id, businessId },
    });
    if (!exists) {
      throw new NotFoundException('Parent category not found');
    }
  }

  /**
   * Walks up the ancestor chain of the proposed new parent to make sure
   * you're not about to create a cycle (e.g. A → B → C → A), which would
   * make findTree() and any recursive lookup infinite-loop.
   */
  private async assertNoCycle(
    categoryId: string,
    newParentId: string,
    businessId: string,
  ): Promise<void> {
    let currentId: string | null = newParentId;

    while (currentId) {
      if (currentId === categoryId) {
        throw new BadRequestException(
          'This change would create a circular category hierarchy',
        );
      }
      const current = await this.categoryRepo.findOne({
        where: { id: currentId, businessId },
      });
      currentId = current?.parentId ?? null;
    }
  }
}
