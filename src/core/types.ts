/**
 * Tipos compartilhados do OPENXORA.
 */
import type { Dirent } from "node:fs";

export interface FileEntry {
  /** Caminho relativo ao workspace, com / */
  path: string;
  size: number;
  dirent: Dirent;
}

export interface LanguageStat {
  language: string;
  files: number;
  bytes: number;
}

export interface Finding {
  kind: "todo" | "secret" | "script" | "test" | "config";
  path: string;
  line?: number;
  /** Conteúdo redigido — nunca expõe o valor real de um segredo */
  detail: string;
  severity: "info" | "warn";
}

export interface RepoAnalysis {
  root: string;
  totalFiles: number;
  totalBytes: number;
  languages: LanguageStat[];
  findings: Finding[];
  testFiles: string[];
  packageScripts: Record<string, string>;
  hasGit: boolean;
  analyzedAt: string;
}

export type PlanStepKind = "analyze" | "edit" | "test" | "review" | "report";

export interface PlanStep {
  id: string;
  kind: PlanStepKind;
  title: string;
  detail: string;
  /** Comandos candidatos (passam pela allowlist antes de qualquer execução) */
  commands?: string[];
}

export interface Plan {
  goal: string;
  steps: PlanStep[];
  strategy: string;
  refinedByAI: boolean;
}

export interface CommandResult {
  command: string[];
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  skipped?: boolean;
  skipReason?: string;
}

export interface TestReport {
  ran: boolean;
  commands: CommandResult[];
  authorized: boolean;
}

export interface RunReport {
  goal: string;
  root: string;
  startedAt: string;
  finishedAt: string;
  analysis: RepoAnalysis;
  plan: Plan;
  tests: TestReport;
  appliedPatches: number;
  githubPushed: false;
  notes: string[];
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ProviderStatus {
  id: string;
  label: string;
  available: boolean;
  reason?: string;
}
