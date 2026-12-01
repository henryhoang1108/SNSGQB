#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const methods = ['get', 'post', 'put', 'delete', 'patch', 'head', 'options', 'trace'];
export const isAdminPath = (path) => /^\/(?:auth\/)?admin(?:\/|$)/.test(path);
const knownDuplicateEnums = new Set([
  '#/components/schemas/UpdateProfileRequest/properties/gender',
  '#/components/schemas/UpdateMemberRoleRequestDto/properties/role',
  '#/components/schemas/ReactRequest/properties/reaction_type',
  '#/components/schemas/SingleUserImportDto/properties/gender',
  '#/components/schemas/DeleteMessageRequestDto/properties/scope',
  '#/components/schemas/LeaderboardRankCriteria/allOf/1/properties/period',
]);

export function checkSpec(spec) {
  const errors = [], warnings = [], operations = [], ids = new Set();
  function walk(node, path) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.enum) && new Set(node.enum.map(JSON.stringify)).size !== node.enum.length) {
      (knownDuplicateEnums.has(path) ? warnings : errors).push('Duplicate enum: ' + path);
    }
    if (typeof node.$ref === 'string' && node.$ref.startsWith('#/')) {
      const target = node.$ref.slice(2).split('/').map(p => p.replace(/~1/g, '/').replace(/~0/g, '~'))
        .reduce((value, key) => value?.[key], spec);
      if (target === undefined) errors.push('Missing reference: ' + node.$ref);
    }
    for (const [key, value] of Object.entries(node)) walk(value, path + '/' + key.replace(/~/g, '~0').replace(/\//g, '~1'));
  }
  walk(spec, '#');
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    for (const method of methods) {
      const op = item[method];
      if (!op) continue;
      operations.push({ path, method });
      if (!op.operationId) errors.push(method + ' ' + path + ': missing operationId');
      else if (ids.has(op.operationId)) errors.push('Duplicate operationId: ' + op.operationId);
      else ids.add(op.operationId);
      if (!op.tags?.length) errors.push(method + ' ' + path + ': missing tags');
    }
  }
  return { errors, warnings, paths: Object.keys(spec.paths ?? {}).length, operations: operations.length,
    schemas: Object.keys(spec.components?.schemas ?? {}).length,
    adminOperations: operations.filter(op => isAdminPath(op.path)).length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const spec = JSON.parse(readFileSync(new URL('../api/v1/docs/openapi.json', import.meta.url), 'utf8'));
  const result = checkSpec(spec);
  for (const warning of result.warnings) console.warn('WARNING (known upstream): ' + warning);
  for (const error of result.errors) console.error('ERROR: ' + error);
  console.log(result.paths + ' paths, ' + result.operations + ' operations, ' + result.schemas + ' schemas; ' + result.adminOperations + ' prohibited admin operations.');
  console.log(result.errors.length + ' errors, ' + result.warnings.length + ' warnings.');
  process.exitCode = result.errors.length ? 1 : 0;
}