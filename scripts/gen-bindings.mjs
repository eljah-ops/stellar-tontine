// Régénère packages/tontine-client/src/index.ts à partir du Wasm du contrat.
// Usage : npm run bindings   (Rust + CLI Stellar 30.x requis)
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const racine = resolve(fileURLToPath(import.meta.url), "..", "..");
const wasm = join(racine, "target", "wasm32v1-none", "release", "tontine.wasm");
const cible = join(racine, "packages", "tontine-client", "src", "index.ts");

function lancer(commande, args) {
  console.log(`$ ${commande} ${args.join(" ")}`);
  const r = spawnSync(commande, args, { cwd: racine, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) {
    console.error(`❌ Échec de « ${commande} » (code ${r.status}). La CLI Stellar 30.x et Rust sont-ils installés ?`);
    process.exit(1);
  }
}

lancer("stellar", ["contract", "build"]);
const tmp = mkdtempSync(join(tmpdir(), "tontine-bindings-"));
try {
  lancer("stellar", ["contract", "bindings", "typescript", "--wasm", wasm, "--output-dir", tmp, "--overwrite"]);
  copyFileSync(join(tmp, "src", "index.ts"), cible);
  console.log(`✅ ${cible} régénéré. Pensez à le committer.`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
