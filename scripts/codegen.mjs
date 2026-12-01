#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';
import { checkSpec, isAdminPath } from './check-spec.mjs';

export function clientSpec(original) {
  const spec = structuredClone(original);
  spec.paths = Object.fromEntries(Object.entries(spec.paths).filter(([path]) => !isAdminPath(path)));
  // Break circular allOf -> oneOf references (e.g. BadgeCriteria subtypes referencing BadgeCriteria) so tsc does not emit TS2502.
  for (const [name, schema] of Object.entries(spec.components?.schemas ?? {})) {
    if (!schema || typeof schema !== 'object' || !Array.isArray(schema.allOf)) continue;
    const selfRef = `#/components/schemas/${name}`;
    schema.allOf = schema.allOf.filter((entry) => {
      if (!entry?.$ref?.startsWith('#/components/schemas/')) return true;
      const parentName = entry.$ref.slice('#/components/schemas/'.length);
      const parent = spec.components?.schemas?.[parentName];
      const variants = [...(parent?.oneOf ?? []), ...(parent?.anyOf ?? [])];
      return !variants.some((v) => v?.$ref === selfRef);
    });
  }
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.enum)) node.enum = [...new Set(node.enum)];
    Object.values(node).forEach(walk);
  }
  walk(spec);
  return spec;
}

export async function generate() {
  const spec = JSON.parse(readFileSync(new URL('../api/v1/docs/openapi.json', import.meta.url), 'utf8'));
  const result = checkSpec(spec);
  if (result.errors.length) throw new Error(result.errors.join('\n'));
  return '/** Generated from api/v1/docs/openapi.json. Do not edit. Admin paths excluded. */\n'
    + astToString(await openapiTS(clientSpec(spec), { alphabetize: true }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const output = new URL('../packages/api-types/src/schema.d.ts', import.meta.url);
  const generated = await generate();
  if (process.argv.includes('--check')) {
    if (readFileSync(output, 'utf8').replace(/\r\n/g, '\n') !== generated) {
      console.error('Generated types are stale. Run npm run codegen.');
      process.exitCode = 1;
    } else console.log('Generated types match the spec.');
  } else {
    writeFileSync(output, generated);
    console.log('Generated packages/api-types/src/schema.d.ts');
  }
}