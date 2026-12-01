import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkSpec } from './check-spec.mjs';
import { clientSpec } from './codegen.mjs';

const upstream = JSON.parse(readFileSync(new URL('../api/v1/docs/openapi.json', import.meta.url), 'utf8'));
test('upstream duplicates are warnings reported once', () => {
  const result = checkSpec(upstream);
  assert.deepEqual(result.errors, []);
  assert.equal(result.warnings.length, 4);
});
test('new duplicate enums, dangling refs, and missing metadata fail validation', () => {
  const result = checkSpec({ components: { schemas: { New: { enum: ['A', 'A'], $ref: '#/components/schemas/Missing' } } }, paths: { '/x': { get: {} } } });
  assert.equal(result.errors.length, 4);
  assert.equal(result.warnings.length, 0);
});
test('client generation excludes admin APIs without mutating the source', () => {
  const original = structuredClone(upstream);
  const client = clientSpec(upstream);
  assert.ok(client.paths['/auth/login']);
  assert.ok(Object.keys(client.paths).every(p => !/^\/(auth\/)?admin(\/|$)/.test(p)));
  assert.deepEqual(upstream, original);
  assert.deepEqual(client.components.schemas.ReactRequest.properties.reaction_type.enum, ['LIKE', 'LOVE', 'WOW']);
});