import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";

if (process.env.NODE_ENV === "production" || process.env.VERCEL === "1") {
  process.exit(0);
}

const root = process.cwd();
const srcDir = path.join(root, "node_modules", "@rive-app", "webgl2");
const outDir = path.join(root, "public", "rive");
const files = ["rive.wasm", "rive_fallback.wasm"];

if (!existsSync(srcDir)) {
  console.warn("[sync-rive-wasm] @rive-app/webgl2 not installed yet; skipping.");
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });

for (const file of files) {
  const src = path.join(srcDir, file);
  const dst = path.join(outDir, file);
  if (!existsSync(src)) {
    continue;
  }
  const srcStat = statSync(src);
  const needsCopy =
    !existsSync(dst) ||
    statSync(dst).size !== srcStat.size ||
    statSync(dst).mtimeMs < srcStat.mtimeMs;
  if (needsCopy) {
    copyFileSync(src, dst);
    console.log(`[sync-rive-wasm] synced public/rive/${file}`);
  }
}
