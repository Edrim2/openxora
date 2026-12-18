/**
 * OPENXORA — Registro dos 5 agentes da família NEXORA.
 *
 * 3 workers (execução):
 *   - code-writer      escreve/altera código
 *   - debugger         diagnostica e corrige falhas
 *   - test-runner      detecta e executa testes
 *
 * 2 supervisores (revisão e segurança):
 *   - supervisor-code  revisa planos e edições (aprova/rejeita)
 *   - supervisor-security audita comandos e segredos (autoriza/bloqueia)
 *
 * Fluxo recomendado para "assumir o projeto":
 *   supervisor-code → code-writer → supervisor-security → debugger → test-runner
 */
import type { OpenXoraAgent, AgentContext, AgentResult, AgentKind } from "./agent.js";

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

export { CodeWriterAgent, DebuggerAgent, TestRunnerAgent, CodeReviewSupervisor, SecurityAuditSupervisor };

export const ALL_AGENTS: Array<{ id: string; name: string; kind: AgentKind; description: string }> = [
  { id: "code-writer", name: "CodeWriter", kind: "worker", description: "Escreve e altera código-fonte para atingir o objetivo." },
  { id: "debugger", name: "Debugger", kind: "worker", description: "Diagnostica falhas e propõe correções." },
  { id: "test-runner", name: "TestRunner", kind: "worker", description: "Detecta e executa a suíte de testes." },
  { id: "supervisor-code", name: "Supervisor de Código", kind: "supervisor", description: "Revisa planos e edições antes de aplicar no disco." },
  { id: "supervisor-security", name: "Supervisor de Segurança", kind: "supervisor", description: "Audita comandos e segredos; autoriza ou bloqueia." },
];

export function agentById(id: string): { new (): OpenXoraAgent } | undefined {
  const map: Record<string, { new (): OpenXoraAgent }> = {
    "code-writer": CodeWriterAgent,
    debugger: DebuggerAgent,
    "test-runner": TestRunnerAgent,
    "supervisor-code": CodeReviewSupervisor,
    "supervisor-security": SecurityAuditSupervisor,
  };
  return map[id];
}
