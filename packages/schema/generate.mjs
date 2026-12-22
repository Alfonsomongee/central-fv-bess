// TypeScript types of every schema of this package (pnpm schema:gen). The pydantic models come from
// scripts/generate-pydantic.py. `vigencia.v1` is a vendored contract that only Python reads.
import { readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { compileFromFile } from "json-schema-to-typescript";

const root = import.meta.dirname;
const SUFFIX = ".schema.json";
const VENDORED = new Set(["vigencia.v1"]);

const names = readdirSync(root)
  .filter((file) => file.endsWith(SUFFIX))
  .map((file) => file.slice(0, -SUFFIX.length))
  .filter((name) => !VENDORED.has(name));

for (const name of names) {
  const source = `${name}${SUFFIX}`;
  const types = await compileFromFile(path.join(root, source), {
    additionalProperties: false,
    bannerComment: `/* Generated from ${source} by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */`,
    cwd: root,
  });
  writeFileSync(path.join(root, "generated", `${name}.ts`), types);
}
