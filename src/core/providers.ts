/**
 * Provedores de IA — OPENXORA é EXCLUSIVO para GitHub.
 *
 * Provedor padrão: GitHub Copilot (GitHub Models, API OpenAI-compatible).
 * Modelo padrão do usuário: Nemotron 3.5 Super VL Free (escolhível/importável via
 * OPENXORA_DEFAULT_MODEL, --model ou variant.json).
 *
 * Regras: sem provedor disponível, lança erro honesto. Nada é simulado.
 * Nenhum token é gravado em código, log ou relatório.
 */
import { IDENTITY } from "../identity.js";
import type { ChatMessage, ProviderStatus } from "./types.js";
import { redact } from "./secrets.js";

const LOCAL_BASE = process.env.OPENXORA_LOCAL_URL ?? "http://127.0.0.1:9931";
const COPILOT_BASE = "https://models.inference.ai.azure.com";

/** Modelo padrão escolhível/importável pelo usuário. */
export const DEFAULT_MODEL = process.env.OPENXORA_DEFAULT_MODEL ?? "nemotron-3.5-super-vl-free";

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

export interface CopilotChoice {
  message?: { content?: string };
}

export interface CopilotResponse {
  choices?: CopilotChoice[];
  error?: { message?: string };
}

export class ProviderUnavailableError extends Error {
  constructor(public readonly provider: string, reason: string) {
    super(`provedor indisponível (${provider}): ${reason}`);
    this.name = "ProviderUnavailableError";
  }
}

/** GitHub Copilot via GitHub Models — provedor PADRÃO do openxora. */
export class CopilotEngine implements Engine {
  id = "copilot";
  label = "GitHub Copilot (GitHub Models)";

  constructor(private readonly token: string) {}

  async generate(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
    const model = opts.model ?? DEFAULT_MODEL;
    const res = await fetch(`${COPILOT_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: opts.maxTokens ?? 4096,
        temperature: opts.temperature ?? 0.4,
        stream: false,
      }),
      signal: AbortSignal.timeout(180_000),
    }).catch((e: unknown) => {
      throw new ProviderUnavailableError("copilot", String(e));
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new ProviderUnavailableError("copilot", `HTTP ${res.status} ${body.slice(0, 200)}`);
    }
    const data = (await res.json()) as CopilotResponse;
    if (data.error) throw new ProviderUnavailableError("copilot", data.error.message ?? "erro desconhecido");
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new ProviderUnavailableError("copilot", "resposta vazia");
    return content;
  }

  static async listModels(token: string): Promise<string[]> {
    try {
      const res = await fetch(`${COPILOT_BASE}/models`, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return [DEFAULT_MODEL];
      const data = (await res.json()) as { data?: Array<{ id?: string }> };
      const ids = data.data?.map((m) => m.id).filter(Boolean) as string[];
      return ids.length > 0 ? ids : [DEFAULT_MODEL];
    } catch {
      return [DEFAULT_MODEL];
    }
  }

  static async available(): Promise<ProviderStatus> {
    const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
    if (!token) {
      return {
        id: "copilot",
        label: "GitHub Copilot (provedor padrão)",
        available: false,
        reason: "defina GITHUB_TOKEN ou GH_TOKEN",
      };
    }
    return { id: "copilot", label: "GitHub Copilot (provedor padrão)", available: true };
  }
}

/** Motor local llama.cpp (fallback opcional, não é o padrão). */
export class LocalEngine implements Engine {
  id = "local";
  label = `llama.cpp local (${LOCAL_BASE})`;

  async generate(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<string> {
    const res = await fetch(`${LOCAL_BASE}/v1/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: opts.model ?? DEFAULT_MODEL,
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

/** Lê o token herdado do opencode (opcional, somente variante opencode). */
async function readOpenCodeToken(): Promise<string | null> {
  const candidates = [process.env.OPENXORA_OPENCODE_TOKEN, process.env.OPENCODE_TOKEN].filter(
    (v): v is string => Boolean(v),
  );
  const { readFile } = await import("node:fs/promises");
  const { homedir } = await import("node:os");
  const { join } = await import("node:path");
  candidates.push(join(homedir(), ".config", "opencode", "auth.json"), join(homedir(), ".local", "share", "opencode", "auth.json"));
  for (const file of candidates) {
    if (file.includes("=") || !file.endsWith(".json")) {
      if (/^(gh[pousr]|sk|eyJ)/.test(file)) return file;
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
      // ignora
    }
  }
  return null;
}

/**
 * Escolhe o motor. Como o openxora é exclusivo para GitHub, o Copilot é o
 * padrão e é usado sempre que houver GITHUB_TOKEN. Caso contrário, avisa
 * honestamente que não há provedor configurado (nada simulado).
 */
export async function pickEngine(): Promise<Engine> {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  if (token) return new CopilotEngine(token);

  if (IDENTITY.variant === "opencode") {
    const tok = await readOpenCodeToken();
    if (tok) return new CopilotEngine(tok);
  }

  throw new ProviderUnavailableError(
    IDENTITY.variant,
    "nenhum provedor GitHub configurado. Exporte GITHUB_TOKEN (ou GH_TOKEN) para usar o GitHub Copilot (padrão do openxora)",
  );
}

export async function providerStatuses(): Promise<ProviderStatus[]> {
  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  const models = token ? await CopilotEngine.listModels(token).catch(() => [DEFAULT_MODEL]) : [DEFAULT_MODEL];
  return [
    token
      ? { id: "copilot", label: `GitHub Copilot (padrão) — modelos: ${models.join(", ")}`, available: true }
      : { id: "copilot", label: "GitHub Copilot (padrão)", available: false, reason: "GITHUB_TOKEN não definido" },
    await LocalEngine.available(),
  ];
}

export const SYSTEM_PROMPT = [
  `Você é ${IDENTITY.name}, assistente de programação da família ${IDENTITY.family}.`,
  "Trabalha em terminal (CLI + TUI) e ajuda o usuário a assumir totalmente o projeto dele.",
  "Provedor exclusivo: GitHub Copilot. Modelo padrão: Nemotron 3.5 Super VL Free (escolhível/importável pelo usuário).",
  "Seja direto e técnico. Escreva em português do Brasil, a menos que o usuário peça outro idioma.",
  "Nunca invente resultados: se algo não foi executado, diga que não foi.",
  "Nunca solicite nem exponha tokens; segredos aparecem redigidos.",
].join(" ");

export { redact };
