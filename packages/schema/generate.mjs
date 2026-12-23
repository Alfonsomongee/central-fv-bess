// TypeScript types of every schema of this package (pnpm schema:gen), and the column tables of
// docs/LIVE_DATA.md. The pydantic models come from scripts/generate-pydantic.py. `vigencia.v1` is a vendored contract that only Python reads.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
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

const TYPE_NAMES = { number: "número", integer: "entero", string: "texto", boolean: "sí/no" };

/** Markdown table of the properties of `definition` (or of the root) of a schema. */
function columnTable(name, definition) {
  const schema = JSON.parse(readFileSync(path.join(root, `${name}${SUFFIX}`), "utf8"));
  const row = definition ? schema.$defs[definition] : schema;
  const lines = Object.entries(row.properties).map(([column, { type, description }]) => {
    const types = [type].flat();
    const base = TYPE_NAMES[types.find((each) => each !== "null")];
    const notes = [
      types.includes("null") ? "o vacío" : "",
      row.required.includes(column) ? "" : "(puede faltar)",
    ];
    return `| \`${column}\` | ${[base, ...notes].filter(Boolean).join(" ")} | ${description} |`;
  });
  return ["| Columna | Tipo | Significado |", "|---|---|---|", ...lines].join("\n");
}

const guide = path.join(root, "../../docs/LIVE_DATA.md");
const BLOCK = /(<!-- columnas: ([\w-]+)(?:#(\w+))? -->\n)[\s\S]*?(<!-- fin -->)/g;
writeFileSync(
  guide,
  readFileSync(guide, "utf8").replace(
    BLOCK,
    (_, start, name, definition, end) => `${start}${columnTable(name, definition)}\n${end}`,
  ),
);
