/**
 * Analyzer de repositório — lê o projeto do usuário e monta o mapa inicial.
 * Nada sai daqui sem redação de segredos.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Finding, LanguageStat, RepoAnalysis } from "./types.js";
import { findSecretLabels } from "./secrets.js";

const SKIP_DIRS = new Set([
  "node_modules", ".git", "dist", "build", "out", "release", "coverage",
  ".next", ".nuxt", ".cache", "__pycache__", ".venv", "venv", ".gradle",
  "target", ".idea", ".vscode", "vendor",
]);

const EXT_LANG: Record<string, string> = {
  ".ts": "TypeScript", ".tsx": "TypeScript (React)", ".js": "JavaScript",
  ".jsx": "JavaScript (React)", ".mjs": "JavaScript", ".cjs": "JavaScript",
  ".py": "Python", ".rb": "Ruby", ".go": "Go", ".rs": "Rust",
  ".java": "Java", ".kt": "Kotlin", ".swift": "Swift", ".c": "C",
  ".h": "C/C++ header", ".cpp": "C++", ".cc": "C++", ".hpp": "C++",
  ".cs": "C#", ".php": "PHP", ".lua": "Lua", ".sh": "Shell",
  ".html": "HTML", ".css": "CSS", ".scss": "SCSS", ".json": "JSON",
  ".md": "Markdown", ".yml": "YAML", ".yaml": "YAML", ".toml": "TOML",
  ".sql": "SQL", ".dart": "Dart", ".ex": "Elixir", ".hs": "Haskell",
};

const TEST_RE = /(\.test\.|\.spec\.|_test\.|Test\.)/;
const TODO_RE = /\b(TODO|FIXME|HACK|XXX)\b/;
const MAX_FILES = 20_000;
const MAX_LINE = 4_000;

async function walk(root: string): Promise<string[]> {
  const out: string[] = [];
  const stack = [root];
  while (stack.length > 0 && out.length < MAX_FILES) {
    const dir = stack.pop()!;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (out.length >= MAX_FILES) break;
      if (e.name.startsWith(".") && e.name !== ".github" && e.name !== ".env.example") continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) stack.push(full);
      } else if (e.isFile()) {
        out.push(path.relative(root, full));
      }
    }
  }
  return out;
}

async function readPackageScripts(root: string): Promise<Record<string, string>> {
  try {
    const raw = await fs.readFile(path.join(root, "package.json"), "utf8");
    const pkg = JSON.parse(raw) as { scripts?: Record<string, string> };
    return pkg.scripts ?? {};
  } catch {
    return {};
  }
}

export async function analyzeRepo(root: string): Promise<RepoAnalysis> {
  const abs = path.resolve(root);
  const files = await walk(abs);
  const langMap = new Map<string, LanguageStat>();
  const findings: Finding[] = [];
  const testFiles: string[] = [];
  let totalBytes = 0;

  for (const rel of files) {
    const ext = path.extname(rel).toLowerCase();
    const lang = EXT_LANG[ext] ?? (ext ? ext.slice(1) : "sem extensão");
    const full = path.join(abs, rel);
    let size = 0;
    try {
      const st = await fs.stat(full);
      size = st.size;
    } catch {
      continue;
    }
    totalBytes += size;
    const stat = langMap.get(lang) ?? { language: lang, files: 0, bytes: 0 };
    stat.files += 1;
    stat.bytes += size;
    langMap.set(lang, stat);

    if (TEST_RE.test(rel)) testFiles.push(rel);

    // Só inspeciona arquivos de texto pequenos o bastante
    if (size > 0 && size < 512_000 && isTextExt(ext)) {
      try {
        const content = await fs.readFile(full, "utf8");
        const lines = content.split("\n");
        for (let i = 0; i < Math.min(lines.length, 5_000); i++) {
          const line = lines[i] ?? "";
          if (line.length > MAX_LINE) continue;
          const secrets = findSecretLabels(line);
          if (secrets.length > 0) {
            findings.push({
              kind: "secret", path: rel, line: i + 1,
              detail: `possível segredo (${secrets.join(", ")}) — valor redigido`,
              severity: "warn",
            });
          } else if (TODO_RE.test(line)) {
            const m = TODO_RE.exec(line);
            findings.push({
              kind: "todo", path: rel, line: i + 1,
              detail: line.trim().slice(0, 160), severity: "info",
            });
          }
        }
      } catch {
        // binário ou ilegível: ignora
      }
    }
  }

  const scripts = await readPackageScripts(abs);
  let hasGit = false;
  try {
    hasGit = (await fs.stat(path.join(abs, ".git"))).isDirectory();
  } catch {
    hasGit = false;
  }

  const languages = [...langMap.values()].sort((a, b) => b.bytes - a.bytes);
  findings.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "warn" ? -1 : 1));

  return {
    root: abs,
    totalFiles: files.length,
    totalBytes,
    languages: languages.slice(0, 30),
    findings: findings.slice(0, 200),
    testFiles: testFiles.slice(0, 100),
    packageScripts: scripts,
    hasGit,
    analyzedAt: new Date().toISOString(),
  };
}

function isTextExt(ext: string): boolean {
  const text = new Set([
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".rb", ".go", ".rs",
    ".java", ".kt", ".swift", ".c", ".h", ".cpp", ".cc", ".hpp", ".cs", ".php",
    ".lua", ".sh", ".html", ".css", ".scss", ".json", ".md", ".yml", ".yaml",
    ".toml", ".sql", ".env", ".txt", ".xml", ".gradle", ".prisma",
  ]);
  return text.has(ext) || ext === "";
}
