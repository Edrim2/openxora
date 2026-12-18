/**
 * Empacota uma variante do openxora.
 *
 * Uso: node scripts/build-variant.mjs normal
 *      node scripts/build-variant.mjs opencode
 *
 * Gera: release/openxora-1.0.0-<variante>.tar.gz
 * Conteúdo do tarball: dist/, variant.json, README.md, LICENSE, package.json
 */
import { writeFileSync, rmSync, mkdirSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";

const variant = process.argv[2];
if (!["normal", "opencode"].includes(variant)) {
  console.error('uso: node scripts/build-variant.mjs normal|opencode');
  process.exit(1);
}

const root = process.cwd();
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;

// 1. grava variant.json (lido pelo dist/identity.ts em tempo de execução)
writeFileSync(
  path.join(root, "variant.json"),
  JSON.stringify({ variant }, null, 2) + "\n",
  "utf8",
);

// 2. compila TypeScript
console.log(`[build-variant] compilando (variante: ${variant}, versão: ${version})…`);
execSync("npx tsc -b", { stdio: "inherit", cwd: root });

// 3. monta o pacote da variante
const pkgDir = path.join(root, "release", variant);
rmSync(pkgDir, { recursive: true, force: true });
mkdirSync(pkgDir, { recursive: true });

for (const entry of ["dist", "variant.json", "README.md", "LICENSE", "package.json"]) {
  execSync(`cp -r ${entry} ${pkgDir}/`, { stdio: "inherit", cwd: root });
}

// 4. tarball
const tarball = path.join(root, `release/openxora-${version}-${variant}.tar.gz`);
rmSync(tarball, { force: true });
execSync(
  `tar czf ${tarball} -C ${pkgDir} dist variant.json README.md LICENSE package.json`,
  { stdio: "inherit", cwd: root },
);

console.log(`[build-variant] pronto: ${tarball}`);
