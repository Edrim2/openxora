/**
 * Agente adicional — Segurança.
 * Focado em auditoria, vulnerabilidades, secrets e hardening.
 */
import { OpenXoraAgent, AgentContext, AgentResult, AgentKind, defaultEngine, DEFAULT_MODEL } from "./agent.js";
import { analyzeRepo } from "../core/analyzer.js";
import { findSecretLabels, redact } from "../core/secrets.js";

export class SecurityAgent extends OpenXoraAgent {
  readonly id = "security";
  readonly name = "Segurança";
  readonly kind: AgentKind = "worker";
  readonly description = "Auditoria, vulnerabilidades, secrets e hardening.";

  systemPrompt(): string {
    return [
      "Você é o agente de Segurança do OPENXORA (família NEXORA).",
      "Audite o projeto em busca de vulnerabilidades, secrets expostos e práticas inseguras.",
      "Responda SOMENTE com JSON: {\"findings\": string[], \"recommendedFixes\": string[], \"summary\": string}",
      "Nunca exponha valores reais de tokens/chaves; use [REDACTED].",
    ].join(" ");
  }

  async execute(ctx: AgentContext): Promise<AgentResult> {
    const result: AgentResult = { agent: this.id, kind: this.kind, status: "working", summary: "", details: [] };
    const analysis = await analyzeRepo(ctx.root);
    const secrets = analysis.findings.filter((f) => f.kind === "secret");
    this.log(result, `${secrets.length} possível(is) segredo(s) localizado(s) (valores redigidos)`);
    const engine = await defaultEngine(ctx.model ?? DEFAULT_MODEL);
    try {
      const resp = await this.chat(engine, [
        { role: "system", content: this.systemPrompt() },
        {
          role: "user",
          content: `Objetivo: ${ctx.goal}\nSegredos locais detectados: ${secrets.length}\nLinguagens: ${analysis.languages.map((l) => l.language).join(", ")}`,
        },
      ], ctx.model ?? DEFAULT_MODEL);
      const parsed = JSON.parse(resp) as { findings?: string[]; recommendedFixes?: string[]; summary?: string };
      if (parsed.summary) result.summary = parsed.summary;
      if (parsed.findings) for (const f of parsed.findings) this.log(result, `achado: ${redact(f)}`);
      if (parsed.recommendedFixes) for (const f of parsed.recommendedFixes) this.log(result, `correção: ${redact(f)}`);
      result.status = "done";
    } catch (e) {
      result.status = "blocked";
      result.summary = `erro na Segurança: ${(e as Error).message}`;
    }
    return result;
  }
}
