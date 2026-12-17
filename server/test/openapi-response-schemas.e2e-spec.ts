import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, OpenAPIObject } from '@nestjs/swagger';

interface SchemaObject {
  $ref?: string;
  type?: string;
  items?: SchemaObject;
  allOf?: unknown[];
  oneOf?: unknown[];
  anyOf?: unknown[];
  properties?: Record<string, unknown>;
  additionalProperties?: unknown;
}

interface ResponseObject {
  content?: { 'application/json'?: { schema?: SchemaObject } };
}

interface OperationObject {
  responses?: Record<string, ResponseObject>;
}

/**
 * backend-gaps.md #10/#11: the goal is that every tenant operation's
 * generated OpenAPI response has a real schema, so
 * client/src/api/manual-types.ts (today's hand-maintained workaround
 * for the routes that didn't) can be deleted once the client
 * regenerates against this spec. Fails loudly, listing every
 * offending operation, rather than passing silently on a route added
 * later without a typed response.
 *
 * Scoped to the TENANT API only (excludes `/api/admin/v1/**`) — the
 * admin surface is a separate, not-yet-audited gap tracked in
 * admin-backend-gaps.md, not this one.
 *
 * This one spec needs a real `nest build` — many entity/DTO classes
 * here have no explicit `@ApiProperty()` at all and rely entirely on
 * the Nest CLI's `@nestjs/swagger` plugin (`nest-cli.json`) to infer
 * them at build time; ts-jest's own per-file transform, even wired up
 * with the same plugin as a custom AST transformer, hit false
 * "circular dependency" errors on multiple unrelated DTOs that a real
 * `nest build` never reproduces (a known rough edge of that plugin's
 * model visitor under ts-jest's isolated-file compilation model).
 *
 * That build is deliberately isolated to its own throwaway directory
 * (a fresh `fs.mkdtempSync` sibling of this project, cleaned up in
 * `afterAll`) rather than the project's shared `dist/` — so this spec
 * can never collide with, or be broken by, a concurrent `nest build`/
 * `nest start` elsewhere (another terminal, another test run, a dev
 * server), and never leaves build output behind for later runs to
 * accidentally depend on. The override tsconfig still extends the
 * project's real `tsconfig.build.json`, so compiler options (and the
 * CLI plugin, configured in `nest-cli.json` and applied regardless of
 * which tsconfig `-p` points at) stay identical to a real build.
 */
describe('OpenAPI response schema completeness (e2e)', () => {
  let app: INestApplication;
  let document: OpenAPIObject;
  let buildDir: string;

  beforeAll(async () => {
    const serverRoot = path.resolve(__dirname, '..');
    buildDir = fs.mkdtempSync(path.join(serverRoot, '.e2e-swagger-build-'));
    const outDir = path.join(buildDir, 'out');
    const tsconfigPath = path.join(buildDir, 'tsconfig.e2e-build.json');
    fs.writeFileSync(
      tsconfigPath,
      JSON.stringify({
        extends: '../tsconfig.build.json',
        compilerOptions: { outDir: './out', rootDir: '..' },
        include: ['../src/**/*.ts'],
      }),
    );

    // nest build's `-p` resolves relative to its own CWD rather than
    // accepting an absolute path as-is — pass it relative to serverRoot
    // (where this build always runs) to avoid that.
    const relativeTsconfigPath = path.relative(serverRoot, tsconfigPath);
    execSync(`npx nest build -p "${relativeTsconfigPath}"`, {
      cwd: serverRoot,
      stdio: 'inherit',
    });

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AppModule } = require(path.join(outDir, 'src/app.module')) as {
      AppModule: unknown;
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule as never],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();

    const config = new DocumentBuilder()
      .setTitle('HisabKitab API')
      .setVersion('1.0')
      .build();
    document = SwaggerModule.createDocument(app, config);
  }, 300_000);

  afterAll(async () => {
    if (app) await app.close();
    fs.rmSync(buildDir, { recursive: true, force: true });
  });

  function resolveSchema(
    schema: SchemaObject | undefined,
  ): SchemaObject | undefined {
    if (!schema) return undefined;
    if (schema.$ref) {
      const name = schema.$ref.split('/').pop()!;
      const schemas = document.components?.schemas as
        Record<string, SchemaObject> | undefined;
      return schemas?.[name];
    }
    if (schema.type === 'array' && schema.items) {
      return resolveSchema(schema.items);
    }
    return schema;
  }

  /**
   * A schema "counts" if it's a non-object primitive, an object with
   * at least one declared property, a composite (allOf/oneOf/anyOf —
   * e.g. the shared paginated-envelope shape, or the family
   * dashboard's admin-vs-child response union), or a deliberate
   * dictionary/map (`additionalProperties`, e.g. GET /me/permissions'
   * resourceKey -> action[] map, which has no fixed property set by
   * design).
   */
  function hasRealContent(schema: SchemaObject | undefined): boolean {
    if (!schema) return false;
    if (schema.allOf || schema.oneOf || schema.anyOf) return true;
    if (schema.additionalProperties) return true;
    if (schema.type && schema.type !== 'object') return true;
    return Object.keys(schema.properties ?? {}).length > 0;
  }

  it('every tenant operation has a non-empty schema on at least one 2xx response (204s exempt)', () => {
    const offenders: string[] = [];

    for (const [path, methods] of Object.entries(document.paths)) {
      if (path.startsWith('/api/admin/v1')) continue;

      for (const [method, operation] of Object.entries(
        methods as Record<string, OperationObject>,
      )) {
        if (typeof operation !== 'object' || !operation) continue;

        const responses = operation.responses ?? {};
        let ok = false;

        for (const [status, response] of Object.entries(responses)) {
          if (status === '204') {
            ok = true;
            break;
          }
          if (!status.startsWith('2')) continue;

          const schema = resolveSchema(
            response.content?.['application/json']?.schema,
          );
          if (hasRealContent(schema)) {
            ok = true;
            break;
          }
        }

        if (!ok) {
          offenders.push(`${method.toUpperCase()} ${path}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });
});
