import { applyDecorators, Type } from '@nestjs/common';
import { ApiExtraModels, ApiOkResponse, getSchemaPath } from '@nestjs/swagger';

/**
 * Documents the { data, meta: { page, limit, total } } shape every
 * paginated list endpoint returns (see src/common/pagination). Usage:
 *
 *   @ApiPaginatedResponse(ProductDto)
 *   @Get()
 *   findAll(...) { ... }
 */

export const ApiPaginatedResponse = <TModel extends Type<any>>(model: TModel) =>
  applyDecorators(
    ApiExtraModels(model),
    ApiOkResponse({
      description: 'Paginated list',
      schema: {
        allOf: [
          {
            properties: {
              data: {
                type: 'array',
                items: { $ref: getSchemaPath(model) },
              },
              meta: {
                type: 'object',
                properties: {
                  page: { type: 'number', example: 1 },
                  limit: { type: 'number', example: 20 },
                  total: { type: 'number', example: 0 },
                },
              },
            },
          },
        ],
      },
    }),
  );
