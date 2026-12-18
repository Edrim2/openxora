/**
 * OPENXORA — Agente base da família NEXORA.
 *
 * Todo agente herda desta classe. Eles são puro terminal/CLI: não abrem
 * janelas, não exigem GUI, não usam serviço pago além do provedor configurado.
 *
 * Provedor padrão: GitHub Copilot (exclusivo para GitHub).
 * Modelo padrão: Nemotron 3.5 Super VL Free (escolhível/importável pelo usuário).
 */
import { pickEngine, type Engine, SYSTEM_PROMPT } from "../core/providers.js";
import type { ChatMessage } from "../core/types.js";
import { IDENTITY } from "../identity.js";
import { redact } from "../core/secrets.js";

export type AgentKind = "worker" | "supervisor";
export type AgentStatus = "idle" | "thinking" | "working" | "blocked" | "done";

export interface AgentContext {
  /** Diretório do projeto que o agente está assumindo */
  root: string;
  /** Objetivo da tarefa */
  goal: string;
  /** Autorização real para editar/executar */
  authorized: boolean;
  /** Pode aplicar edições no disco */
  apply: boolean;
  /** Pode rodar testes/comandos */
  runTests: boolean;
  /** Modelo escolhido pelo usuário (override do padrão) */
  model?: string;
  /** Comandos sugeridos pelos workers (auditados pelo supervisor de segurança) */
  suggestedCommands?: string[];
}

export interface AgentResult {
  agent: string;
  kind: AgentKind;
  status: AgentStatus;
  summary: string;
  details: string[];
  /* Qualquer edição proposta pelo agente (não aplicada automaticamente) */
  proposedEdits?: Array<{ path: string; before: string[]; after: string[] }>;
  /* Comandos que o agente sugere rodar (exigem autorização) */
  suggestedCommands?: string[];
}

/** Modelo padrão do usuário (pode ser escolhido/importado). */
export const DEFAULT_MODEL = process.env.OPENXORA_DEFAULT_MODEL ?? "nemotron-3.5-super-vl-free";

/** Provedor fixo: GitHub Copilot (openxora é exclusivo para GitHub). */
export async function defaultEngine(model?: string): Promise<Engine> {
  const { pickEngine } = await import("../core/providers.js");
  const engine = await pickEngine();
  return engine;
}

export abstract class OpenXoraAgent {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly kind: AgentKind;
  abstract readonly description: string;

  protected status: AgentStatus = "idle";

  /** Constrói o prompt do sistema específico deste agente. */
  abstract systemPrompt(): string;

  /** Executa a tarefa. Deve retornar um AgentResult. */
  abstract execute(ctx: AgentContext): Promise<AgentResult>;

  protected async chat(engine: Engine, messages: ChatMessage[], model?: string): Promise<string> {
    this.status = "thinking";
    const resp = await engine.generate(messages, { model, maxTokens: 4000, temperature: 0.3 });
    this.status = "working";
    return redact(resp);
  }

  protected log(result: AgentResult, message: string): void {
    result.details.push(`[${this.id}] ${message}`);
  }
}
