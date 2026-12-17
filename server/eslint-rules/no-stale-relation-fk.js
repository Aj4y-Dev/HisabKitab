'use strict';

/**
 * Flags the TypeORM footgun documented in docs/backend-overview.md's
 * "Changing a relation" convention: somewhere in a class, a
 * `findOne`/`find` call loads an entity with a given relation
 * (`relations: { x: true }`) — typically a shared `findOne()` helper —
 * and somewhere else in that SAME class, a scalar FK property is
 * reassigned (`entity.xId = ...`) without the matching relation object
 * also being reassigned (`entity.x = ...`) anywhere in the class.
 * TypeORM resolves a ManyToOne's FK column from the loaded relation at
 * save time, not the scalar — so the lone scalar reassignment silently
 * never persists. Found twice independently in real code
 * (AdminManagementService.changeRole, BillService.markAsPaid), then by
 * audit in four more services — see
 * test/typeorm-relation-fk-regression.e2e-spec.ts.
 *
 * Deliberately simple and syntactic — no type information, no
 * knowledge of which repository/entity a `find`/`findOne` call
 * actually targets. It checks at the CLASS level (not per-method)
 * because that's the shape the real bugs took: the relation is loaded
 * in one method (`findOne`) and the scalar reassigned in another
 * (`update`). The tradeoff is precision: a class with two genuinely
 * unrelated entities that happen to share a relation/FK name (e.g.
 * both load something called `member`) can false-positive. In
 * practice every service in this codebase owns one primary entity, so
 * that's rare — but treat a finding as "go look," not as proof. Kept
 * at 'warn', not 'error', for the same reason.
 */

// Property names whose relation counterpart isn't just "strip the
// trailing Id" (paidBy -> payer, not paidBy-without-By). Extend this
// map if a new non-"*Id"-named FK/relation pair is added anywhere.
const SPECIAL_CASE_RELATION_NAMES = {
  paidBy: 'payer',
  performedBy: 'performer',
  createdBy: 'creator',
};

function candidateRelationName(propertyName) {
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

// Manual recursive walk, not ESLint's own traversal — this rule needs
// one self-contained pass over an entire class body to answer "what
// relations were loaded anywhere in this class" and "what got
// reassigned anywhere in this class," independent of which method
// either happens to live in.
function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item && typeof item.type === 'string') walk(item, visit);
      }
    } else if (value && typeof value.type === 'string') {
      walk(value, visit);
    }
  }
}

function collectRelationsLoaded(classNode) {
  const loaded = new Set();
  walk(classNode, (node) => {
    if (
      node.type === 'Property' &&
      !node.computed &&
      node.key &&
      ((node.key.type === 'Identifier' && node.key.name === 'relations') ||
        (node.key.type === 'Literal' && node.key.value === 'relations')) &&
      node.value &&
      node.value.type === 'ObjectExpression'
    ) {
      for (const prop of node.value.properties) {
        if (prop.type === 'Property' && !prop.computed && prop.key) {
          if (prop.key.type === 'Identifier') loaded.add(prop.key.name);
          else if (prop.key.type === 'Literal')
            loaded.add(String(prop.key.value));
        }
      }
    }
  });
  return loaded;
}

function collectAssignedRelationNames(classNode) {
  const assigned = new Set();
  walk(classNode, (node) => {
    if (
      node.type === 'AssignmentExpression' &&
      node.operator === '=' &&
      node.left.type === 'MemberExpression' &&
      !node.left.computed &&
      node.left.property.type === 'Identifier'
    ) {
      assigned.add(node.left.property.name);
      return;
    }
    // setRelation(entity, 'relationKey', 'scalarKey', related) —
    // src/common/utils/relation.util.ts — counts as reassigning the
    // relation (its 2nd argument) the same as a literal
    // `entity.relationKey = ...` would. Recognized by callee name
    // alone (no import-binding resolution) — a different local
    // function literally named `setRelation` taking the same shape
    // is the only way this could misfire, which isn't a pattern used
    // anywhere in this codebase.
    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'Identifier' &&
      node.callee.name === 'setRelation' &&
      node.arguments.length >= 2 &&
      node.arguments[1].type === 'Literal' &&
      typeof node.arguments[1].value === 'string'
    ) {
      assigned.add(node.arguments[1].value);
    }
  });
  return assigned;
}

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow reassigning a scalar *Id FK without also updating its loaded relation object anywhere in the class (see docs/backend-overview.md "Changing a relation").',
    },
    schema: [],
    messages: {
      staleRelation:
        "'{{ fkProp }}' is reassigned here, and this class loads the '{{ relationProp }}' relation (relations: { {{ relationProp }}: true }) somewhere, but never reassigns '{{ relationProp }}' itself anywhere in the class. If the entity here was fetched with that relation included, TypeORM resolves the FK column from the stale relation at save time, so this reassignment may silently not persist — see docs/backend-overview.md's \"Changing a relation\" convention.",
    },
  },
  create(context) {
    return {
      'ClassDeclaration, ClassExpression'(classNode) {
        const relationsLoaded = collectRelationsLoaded(classNode);
        if (relationsLoaded.size === 0) return;
        const assignedRelationNames = collectAssignedRelationNames(classNode);

        walk(classNode, (node) => {
          if (
            node.type !== 'AssignmentExpression' ||
            node.operator !== '=' ||
            node.left.type !== 'MemberExpression' ||
            node.left.computed ||
            node.left.property.type !== 'Identifier'
          ) {
            return;
          }
          const fkProp = node.left.property.name;
          const relationProp = candidateRelationName(fkProp);
          if (!relationProp) return;
          if (!relationsLoaded.has(relationProp)) return;
          if (assignedRelationNames.has(relationProp)) return;

          context.report({
            node,
            messageId: 'staleRelation',
            data: { fkProp, relationProp },
          });
        });
      },
    };
  },
};
