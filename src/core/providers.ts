/**
 * Provedores de IA — local (llama.cpp) e GitHub Copilot (GitHub Models).
 * Regras: sem provedor disponível, lança erro honesto. Nada é simulado.
 * Nenhum token é gravado em código, log ou relatório.
 */
import { IDENTITY } from "../identity.js";
import type { ChatMessage, ProviderStatus } from "./types.js";
import { redact } from "./secrets.js";

const LOCAL_BASE = process.env.OPENXORA_LOCAL_URL ?? "http://127.0.0.1:9931";
const CONTRACT = "1.0.0";

export interface GenerateOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
}

export interface Engine {
  id: string;
  label: string;
  generate(messages: ChatMessage[], opts?: GenerateOptions): Promise<string>;
}

export class ProviderUnavailableError extends Error {
  constructor(public readonly provider: string, reason: string) {
    super(`provedor indisponível (${provider}): ${reason}`);
    this.name = "ProviderUnavailableError";
  }
}

/** Motor local llama.cpp compatível com OpenAI (contrato NEXORA 1.0.0). */
export class LocalEngine implements Engine {
  id = "local";
  label = `llama.cpp local (${LOCAL_BASE})`;

  async generate(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
    const res = await fetch(`${LOCAL_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: opts.model ?? "local",
        messages,
        max_tokens: opts.maxTokens ?? 2048,
        temperature: opts.temperature ?? 0.4,
        stream: false,
        chat_template_kwargs: { enable_thinking: false },
      }),
      signal: AbortSignal.timeout(120_000),
    }).catch((e: unknown) => {
      throw new ProviderUnavailableError("local", `sem conexão em ${LOCAL_BASE} (${String(e)})`);
    });
    if (!res.ok) throw new ProviderUnavailableError("local", `HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new ProviderUnavailableError("local", "resposta vazia");
    return content;
  }

  static async available(): Promise<ProviderStatus> {
    try {
      const res = await fetch(`${LOCAL_BASE}/health`, { signal: AbortSignal.timeout(2_000) });
      return res.ok
        ? { id: "local", label: `llama.cpp local (${LOCAL_BASE})`, available: true }
        : { id: "local", label: "llama.cpp local", available: false, reason: `health HTTP ${res.status}` };
    } catch {
      return { id: "local", label: "llama.cpp local", available: false, reason: `offline em ${LOCAL_BASE}` };
    }
  }
}

/** GitHub Copilot via GitHub Models (API OpenAI-compatible). */
export class CopilotEngine implements Engine {
  id = "copilot";
  label = "GitHub Copilot (GitHub Models)";

  constructor(private readonly token: string) {}

  async generate(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
    const res = await fetch("https://models.inference.ai.azure.com/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({
        model: opts.model ?? "gpt-4o-mini",
        messages,
        max_tokens: opts.maxTokens ?? 2048,
        temperature: opts.temperature ?? 0.4,
        stream: false,
      }),
      signal: AbortSignal.timeout(120_000),
    }).catch((e: unknown) => {
      throw new ProviderUnavailableError("copilot", String(e));
    });
    if (!res.ok) throw new ProviderUnavailableError("copilot", `HTTP ${res.status}`);
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new ProviderUnavailableError("copilot", "resposta vazia");
    return content;
  }
}

/**
 * Variante "opencode": tenta herdar o token do opencode instalado
 * (config do usuário), sem nunca gravar o valor.
 */
async function readOpenCodeToken(): Promise<string | null> {
  const candidates = [
    process.env.OPENXORA_OPENCODE_TOKEN,
    process.env.OPENCODE_TOKEN,
  ].filter((v): v is string => Boolean(v));
  const { readFile } = await import("node:fs/promises");
  const { homedir } = await import("node:os");
  const { join } = await import("node:path");
  candidates.push(
    join(homedir(), ".config", "opencode", "auth.json"),
    join(homedir(), ".local", "share", "opencode", "auth.json"),
  );
  for (const file of candidates) {
    if (file.includes("=") || !file.endsWith(".json")) {
      // variável de ambiente já é o token em si
      if (file.startsWith("ey") || file.startsWith("ghp") || file.startsWith("gho")) return file;
      if (file.includes("=")) continue;
    }
    try {
      const raw = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
      const providers = (raw["providers"] ?? raw) as Record<string, unknown>;
      for (const key of ["github", "copilot", "openai", "anthropic"]) {
        const entry = providers[key];
        if (entry && typeof entry === "object") {
          const tok = (entry as Record<string, unknown>)["token"];
          if (typeof tok === "string" && tok.length > 10) return tok;
        }
      }
    } catch {
      // sem esse arquivo: tenta o próximo
    }
  }
  return null;
}

/** Escolhe o melhor motor disponível. Sem nenhum, lança erro honesto. */
export async function pickEngine(): Promise<Engine> {
  const gh = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (gh) return new CopilotEngine(gh);

  if (IDENTITY.variant === "opencode") {
    const tok = await readOpenCodeToken();
    if (tok) return new CopilotEngine(tok);
  }

  const local = await LocalEngine.available();
  if (local.available) return new LocalEngine();

  throw new ProviderUnavailableError(
    IDENTITY.variant,
    "nenhum provedor disponível: suba o llama.cpp em 127.0.0.1:9931 ou exporte GITHUB_TOKEN",
  );
}

export async function providerStatuses(): Promise<ProviderStatus[]> {
  const out: ProviderStatus[] = [];
  const gh = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  out.push(
    gh
      ? { id: "copilot", label: "GitHub Copilot (GitHub Models)", available: true }
      : { id: "copilot", label: "GitHub Copilot", available: false, reason: "GITHUB_TOKEN não definido" },
  );
  out.push(await LocalEngine.available());
  if (IDENTITY.variant === "opencode") {
    const tok = await readOpenCodeToken();
    out.push(
      tok
        ? { id: "opencode", label: "token herdado do opencode", available: true }
        : { id: "opencode", label: "token herdado do opencode", available: false, reason: "não encontrado" },
    );
  }
  return out;
}

export const SYSTEM_PROMPT = [
  `Você é ${IDENTITY.name}, assistente de programação da família ${IDENTITY.family}.`,
  "Você trabalha em terminal (CLI + TUI) e ajuda o usuário a assumir totalmente o projeto dele.",
  "Seja direto e técnico. Escreva em português do Brasil, a menos que o usuário peça outro idioma.",
  "Nunca invente resultados: se algo não foi executado, diga que não foi.",
  "Nunca solicite nem exponha tokens; segredos aparecem redigidos.",
].join(" ");

export { redact };
