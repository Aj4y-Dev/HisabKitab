import * as path from 'path';
import * as ts from 'typescript';

/**
 * Structural enforcement of docs/backend-overview.md's "Changing a
 * relation" convention, for the one shape the ESLint rule
 * (eslint-rules/no-stale-relation-fk.js) can't see: `Object.assign
 * (entity, dto)`, which doesn't name the field it's about to
 * reassign anywhere in the source text — the field names only exist
 * on `dto`'s TYPE. This test uses the real TypeScript compiler/checker
 * (not a regex) to resolve that type, so it survives a DTO's fields
 * being inherited through `PartialType(CreateXDto)`/`OmitType(...)`
 * rather than declared directly.
 *
 * For every `Object.assign(entityVar, dtoVar)` call anywhere under
 * src/**: if `dtoVar`'s resolved type has a field shaped like a
 * foreign key (ends in `Id`, or is one of the known non-`Id`-suffixed
 * names like `paidBy`) AND `entityVar`'s resolved type has a same-named
 * relation property (derived the same way `setRelation`'s callers
 * name it), the corresponding `src/common/utils/relation.util.ts`
 * `setRelation(entityVar, 'relationName', ...)` call must also appear
 * in the same function. If it doesn't, this fails with the exact
 * file/line/field — go add it (or, if the field genuinely should
 * never be reassignable via this route, remove it from the Update DTO
 * instead, the way UpdateAllowanceDto/UpdateFamilyIncomeDto already do
 * for `childId`/`parentId`/`memberId`).
 */

const SPECIAL_CASE_RELATION_NAMES: Record<string, string> = {
  paidBy: 'payer',
  performedBy: 'performer',
  createdBy: 'creator',
};

function candidateRelationName(propertyName: string): string | null {
  if (
    Object.prototype.hasOwnProperty.call(
      SPECIAL_CASE_RELATION_NAMES,
      propertyName,
    )
  ) {
    return SPECIAL_CASE_RELATION_NAMES[propertyName];
  }
  if (propertyName.length > 2 && propertyName.endsWith('Id')) {
    return propertyName.slice(0, -2);
  }
  return null;
}

interface Violation {
  file: string;
  line: number;
  entityVar: string;
  fkField: string;
  relationProp: string;
}

function findEnclosingFunction(node: ts.Node): ts.Node | undefined {
  let current: ts.Node | undefined = node;
  while (current) {
    if (
      ts.isFunctionDeclaration(current) ||
      ts.isMethodDeclaration(current) ||
      ts.isArrowFunction(current) ||
      ts.isFunctionExpression(current)
    ) {
      return current;
    }
    current = current.parent;
  }
  return undefined;
}

/** Does `fnNode`'s body contain `setRelation(<entityVarName>, '<relationName>', ...)`? */
function hasMatchingSetRelationCall(
  fnNode: ts.Node,
  entityVarName: string,
  relationName: string,
): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found) return;
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'setRelation' &&
      node.arguments.length >= 2 &&
      ts.isIdentifier(node.arguments[0]) &&
      node.arguments[0].getText() === entityVarName &&
      ts.isStringLiteralLike(node.arguments[1]) &&
      node.arguments[1].text === relationName
    ) {
      found = true;
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(fnNode);
  return found;
}

describe('static check: Object.assign + Update DTO relation safety', () => {
  it('every Object.assign(entity, dto) whose dto has an *Id-shaped field matching a real relation on entity also calls setRelation() for it', () => {
    const serverRoot = path.resolve(__dirname, '..', '..', '..');
    const fileExists = (f: string) => ts.sys.fileExists(f);
    const readFile = (f: string) => ts.sys.readFile(f);
    const configPath = ts.findConfigFile(
      serverRoot,
      fileExists,
      'tsconfig.json',
    );
    if (!configPath) {
      throw new Error('Could not find tsconfig.json');
    }
    const configFile = ts.readConfigFile(configPath, readFile);
    const parsed = ts.parseJsonConfigFileContent(
      configFile.config as Record<string, unknown>,
      ts.sys,
      path.dirname(configPath),
    );

    // ts.sys/parseJsonConfigFileContent always return forward-slash
    // paths, even on Windows — matching against `/` literally here,
    // not `path.sep`, is deliberate.
    const serviceFiles = parsed.fileNames.filter(
      (f) => f.includes('/src/') && f.endsWith('.service.ts'),
    );
    const program = ts.createProgram(serviceFiles, parsed.options);
    const checker = program.getTypeChecker();

    const violations: Violation[] = [];

    for (const fileName of serviceFiles) {
      const sourceFile = program.getSourceFile(fileName);
      if (!sourceFile) continue;

      const visit = (node: ts.Node): void => {
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.expression.getText() === 'Object' &&
          node.expression.name.text === 'assign' &&
          node.arguments.length >= 2 &&
          ts.isIdentifier(node.arguments[0])
        ) {
          const entityArg = node.arguments[0];
          const dtoArg = node.arguments[1];
          const entityVarName = entityArg.getText();

          const dtoType = checker.getTypeAtLocation(dtoArg);
          const dtoProps = checker.getPropertiesOfType(dtoType);
          const entityType = checker.getTypeAtLocation(entityArg);

          for (const dtoProp of dtoProps) {
            const relationProp = candidateRelationName(dtoProp.getName());
            if (!relationProp) continue;

            // Confirm the entity actually has a same-named property at
            // all — without this, an unrelated DTO field that happens
            // to end in "Id" (no relation by that derived name exists
            // on this entity) would false-positive.
            const entityRelationSymbol = checker.getPropertyOfType(
              entityType,
              relationProp,
            );
            if (!entityRelationSymbol) continue;

            const enclosingFn = findEnclosingFunction(node);
            const covered =
              !!enclosingFn &&
              hasMatchingSetRelationCall(
                enclosingFn,
                entityVarName,
                relationProp,
              );

            if (!covered) {
              const { line } = sourceFile.getLineAndCharacterOfPosition(
                node.getStart(),
              );
              violations.push({
                file: path.relative(serverRoot, fileName),
                line: line + 1,
                entityVar: entityVarName,
                fkField: dtoProp.getName(),
                relationProp,
              });
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sourceFile);
    }

    if (violations.length > 0) {
      const report = violations
        .map(
          (v) =>
            `${v.file}:${v.line} — Object.assign(${v.entityVar}, ...) sets '${v.fkField}', which looks like a FK for the '${v.relationProp}' relation on ${v.entityVar}'s type, but no setRelation(${v.entityVar}, '${v.relationProp}', ...) call covers it in the same function. Either add that call, or remove '${v.fkField}' from the Update DTO if it should never be reassignable via PATCH.`,
        )
        .join('\n');
      throw new Error(
        `${violations.length} Object.assign() call(s) may silently drop a relation FK reassignment:\n${report}`,
      );
    }

    expect(violations).toEqual([]);
  }, 60_000);
});
