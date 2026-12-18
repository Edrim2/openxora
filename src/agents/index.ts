/**
 * OPENXORA — Registro de agentes da família NEXORA.
 *
 * Agentes base (5):
 *   - code-writer, debugger, test-runner            → workers
 *   - supervisor-code, supervisor-security          → supervisão
 *
 * Agentes adicionais (10) — só entram em ação conforme a escala escolhida:
 *   - frontend, backend, database, devops, security, performance, docs, refactor, api, mobile
 *
 * Escala de trabalho (quanto mais agentes, mais trabalho e mais resultados):
 *   escala 1 = 3 workers  (code-writer, debugger, test-runner)
 *   escala 2 = 5 workers  (+ frontend, backend)
 *   escala 3 = 7 workers  (+ database, devops)
 *   escala 4 = 9 workers  (+ security, performance)
 *   escala 5 = 11 workers (+ docs, refactor, api)
 *   escala 6 = 13 workers (+ mobile + todos os acima)
 *
 * Os 2 supervisores (supervisor-code, supervisor-security) SEMPRE rodam
 * quando --authorize --apply é usado, independente da escala.
 */
import type { OpenXoraAgent, AgentContext, AgentResult, AgentKind } from "./agent.js";
import type { Engine } from "../core/providers.js";

export {
  OpenXoraAgent,
  AgentContext,
  AgentResult,
  AgentKind,
  defaultEngine,
  DEFAULT_MODEL,
} from "./agent.js";
export type { Engine } from "../core/providers.js";

import { CodeWriterAgent } from "./code-writer.js";
import { DebuggerAgent } from "./debugger.js";
import { TestRunnerAgent } from "./test-runner.js";
import { CodeReviewSupervisor } from "./supervisor-code.js";
import { SecurityAuditSupervisor } from "./supervisor-security.js";
import { FrontendAgent } from "./frontend.js";
import { BackendAgent } from "./backend.js";
import { DatabaseAgent } from "./database.js";
import { DevOpsAgent } from "./devops.js";
import { SecurityAgent } from "./security.js";
import { PerformanceAgent } from "./performance.js";
import { DocsAgent } from "./docs.js";
import { RefactorAgent } from "./refactor.js";
import { ApiAgent } from "./api.js";
import { MobileAgent } from "./mobile.js";

export {
  CodeWriterAgent,
  DebuggerAgent,
  TestRunnerAgent,
  CodeReviewSupervisor,
  SecurityAuditSupervisor,
  FrontendAgent,
  BackendAgent,
  DatabaseAgent,
  DevOpsAgent,
  SecurityAgent,
  PerformanceAgent,
  DocsAgent,
  RefactorAgent,
  ApiAgent,
  MobileAgent,
};

export const ALL_AGENTS: Array<{ id: string; name: string; kind: AgentKind; description: string; scale?: number }> = [
  // Workers base (sempre disponíveis na escala 1)
  { id: "code-writer", name: "CodeWriter", kind: "worker", description: "Escreve e altera código-fonte para atingir o objetivo.", scale: 1 },
  { id: "debugger", name: "Debugger", kind: "worker", description: "Diagnostica falhas e propõe correções.", scale: 1 },
  { id: "test-runner", name: "TestRunner", kind: "worker", description: "Detecta e executa a suíte de testes.", scale: 1 },
  // Escala 2
  { id: "frontend", name: "Frontend", kind: "worker", description: "Interface, componentes, estilo e experiência do usuário.", scale: 2 },
  { id: "backend", name: "Backend", kind: "worker", description: "APIs, servidores, rotas e lógica de negócio server-side.", scale: 2 },
  // Escala 3
  { id: "database", name: "Banco de Dados", kind: "worker", description: "Schema, migrações, queries e otimização de dados.", scale: 3 },
  { id: "devops", name: "DevOps", kind: "worker", description: "CI/CD, deploy, Docker, Kubernetes e infraestrutura.", scale: 3 },
  // Escala 4
  { id: "security", name: "Segurança", kind: "worker", description: "Auditoria, vulnerabilidades, secrets e hardening.", scale: 4 },
  { id: "performance", name: "Performance", kind: "worker", description: "Otimização, velocidade, bundle size e uso de recursos.", scale: 4 },
  // Escala 5
  { id: "docs", name: "Documentação", kind: "worker", description: "README, docs, comentários de código e guias.", scale: 5 },
  { id: "refactor", name: "Refatoração", kind: "worker", description: "Limpar código, remover duplicação e melhorar manutenibilidade.", scale: 5 },
  { id: "api", name: "API", kind: "worker", description: "Integração com APIs externas, clientes HTTP e webhooks.", scale: 5 },
  // Escala 6 (máximo)
  { id: "mobile", name: "Mobile", kind: "worker", description: "Aplicativos móveis, React Native, Flutter, Android/iOS.", scale: 6 },
  // Supervisores (sempre ativos quando --apply --authorize)
  { id: "supervisor-code", name: "Supervisor de Código", kind: "supervisor", description: "Revisa planos e edições antes de aplicar no disco." },
  { id: "supervisor-security", name: "Supervisor de Segurança", kind: "supervisor", description: "Audita comandos e segredos; autoriza ou bloqueia." },
];

const WORKER_BY_ID: Record<string, { new (): OpenXoraAgent }> = {
  "code-writer": CodeWriterAgent,
  debugger: DebuggerAgent,
  "test-runner": TestRunnerAgent,
  frontend: FrontendAgent,
  backend: BackendAgent,
  database: DatabaseAgent,
  devops: DevOpsAgent,
  security: SecurityAgent,
  performance: PerformanceAgent,
  docs: DocsAgent,
  refactor: RefactorAgent,
  api: ApiAgent,
  mobile: MobileAgent,
};
const SUPERVISOR_BY_ID: Record<string, { new (): OpenXoraAgent }> = {
  "supervisor-code": CodeReviewSupervisor,
  "supervisor-security": SecurityAuditSupervisor,
};

export function agentById(id: string): { new (): OpenXoraAgent } | undefined {
  return WORKER_BY_ID[id] ?? SUPERVISOR_BY_ID[id];
}

/**
 * Retorna os worker agents ativos para uma dada escala (1-6).
 * Quanto maior a escala, mais agentes entram em campo.
 */
export function workersForScale(scale: number): string[] {
  const s = Math.min(Math.max(scale, 1), 6);
  return ALL_AGENTS.filter((a) => a.kind === "worker" && (a.scale ?? 99) <= s).map((a) => a.id);
}

/** Retorna todos os IDs de worker disponíveis. */
export function allWorkerIds(): string[] {
  return ALL_AGENTS.filter((a) => a.kind === "worker").map((a) => a.id);
}

/** Retorna os IDs dos supervisores. */
export function supervisorIds(): string[] {
  return ALL_AGENTS.filter((a) => a.kind === "supervisor").map((a) => a.id);
}

export function describeScale(scale: number): string {
  const ids = workersForScale(scale);
  return `escala ${scale}: ${ids.length} agente(s) de execução ativo(s) — ${ids.join(", ")}`;
}
