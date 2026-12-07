// Bloquea ediciones en rutas que solo se regeneran por script o que nunca deben tocarse a mano.
// Recibe por stdin el JSON del hook PreToolUse; exit 2 bloquea y el mensaje llega a Claude.
let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  let path = "";
  try { path = (JSON.parse(raw).tool_input?.file_path ?? "").replace(/\\/g, "/"); } catch { process.exit(0); }
  const rules = [
    [/\/data\/legacy\//, "data/legacy/ es de solo lectura: se regenera con `node scripts/extract-legacy.mjs`."],
    [/\/\.env(\.|$)/, "Los .env no se editan desde Claude Code."],
    [/\/packages\/schema\/generated\//, "Código generado: ejecuta `pnpm schema:gen`."],
  ];
  for (const [re, msg] of rules) {
    if (re.test(path)) { console.error(`Bloqueado: ${msg}`); process.exit(2); }
  }
  process.exit(0);
});
