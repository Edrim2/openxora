/**
 * Memória do projeto — histórico persistente em .openxora/ (gitignored).
 * Nunca grava segredos: tudo passa por redact() antes de persistir.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { redact } from "./secrets.js";

export interface MemoryEntry {
  at: string;
  kind: "plan" | "run" | "run-agents" | "note" | "chat";
  text: string;
}

const MAX_ENTRIES = 500;

export class ProjectMemory {
  constructor(private readonly file: string) {}

  static async open(root: string): Promise<ProjectMemory> {
    const dir = path.join(root, ".openxora");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, ".gitignore"), "*.log\nmemory.json\n", "utf8").catch(() => {});
    return new ProjectMemory(path.join(dir, "memory.json"));
  }

  async load(): Promise<MemoryEntry[]> {
    try {
      const raw = JSON.parse(await fs.readFile(this.file, "utf8")) as MemoryEntry[];
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  async append(kind: MemoryEntry["kind"], text: string): Promise<void> {
    const entries = await this.load();
    entries.push({ at: new Date().toISOString(), kind, text: redact(text).slice(0, 4_000) });
    await fs.writeFile(this.file, JSON.stringify(entries.slice(-MAX_ENTRIES), null, 2), "utf8");
  }
}
