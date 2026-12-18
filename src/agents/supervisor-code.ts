/**
 * Agente supervisor — CodeReviewSupervisor.
 * Revisa planos e edições propostas pelos workers antes de qualquer aplicação.
 * Não grava em disco; só aprova/rejeita e justifica.
 */
import { OpenXoraAgent, AgentContext, AgentResult, AgentKind, defaultEngine, DEFAULT_MODEL } from "./agent.js";
import { analyzeRepo } from "../core/analyzer.js";
import { redact } from "../core/secrets.js";

export class CodeReviewSupervisor extends OpenXoraAgent {
  readonly id = "supervisor-code";
  readonly name = "Supervisor de Código";
  readonly kind: AgentKind = "supervisor";
  readonly description = "Revisa planos e edições dos workers; aprova ou rejeita com justificativa.";

  systemPrompt(): string {
    return [
      "Você é o Supervisor de Código do OPENXORA (família NEXORA).",
      "Revise o plano e as edições propostas pelos agentes workers.",
      "Responda SOMENTE com JSON: {\"approved\": boolean, \"justificativa\": string, \"alteracoesSugeridas\": string[], \"risco\": \"baixo\"|\"medio\"|\"alto\"}",
      "Se houver segredos, dados sensíveis ou alterações perigosas (ex: excluir pastas, expor chaves), rejeite com risco alto.",
      "Seja rigoroso: o usuário assume total responsabilidade, mas você é o último filtro antes do disco.",
    ].join(" ");
  }

  async execute(ctx: AgentContext): Promise<AgentResult> {
    const result: AgentResult = {
      agent: this.id,
      kind: this.kind,
      status: "working",
      summary: "",
      details: [],
    };

    this.log(result, `revisando contexto: objetivo "${ctx.goal}" em ${ctx.root}`);
    const analysis = await analyzeRepo(ctx.root);
    const secrets = analysis.findings.filter((f) => f.kind === "secret");
    if (secrets.length > 0) {
      this.log(result, `ATENÇÃO: ${secrets.length} possível(is) segredo(s) localizado(s) no projeto (valores redigidos)`);
    }

    const engine = await defaultEngine(ctx.model ?? DEFAULT_MODEL);
    const prompt = [
      `Objetivo: ${ctx.goal}`,
      `Projeto: ${analysis.totalFiles} arquivos; ${secrets.length} possível(is) segredo(s) localizado(s)`,
      "Avalie se é seguro prosseguir com as edições propostas pelos workers.",
      "Responda com aprovação ou rejeição fundamentada.",
    ].join("\n");

    try {
      const resp = await this.chat(engine, [
        { role: "system", content: this.systemPrompt() },
        { role: "user", content: prompt },
      ], ctx.model ?? DEFAULT_MODEL);

      const parsed = JSON.parse(resp) as {
        approved?: boolean;
        justificativa?: string;
        alteracoesSugeridas?: string[];
        risco?: string;
      };

      result.summary = parsed.justificativa ?? "sem justificativa";
      if (parsed.alteracoesSugeridas) result.suggestedCommands = parsed.alteracoesSugeridas.map(redact);
      const risco = parsed.risco ?? "medio";

      if (!parsed.approved || risco === "alto") {
        result.status = "blocked";
        this.log(result, `REJEITADO (risco: ${risco}). ${result.summary}`);
      } else {
        result.status = "done";
        this.log(result, `APROVADO (risco: ${risco}). ${result.summary}`);
      }
    } catch (e) {
      result.status = "blocked";
      result.summary = `erro na supervisão de código: ${(e as Error).message}`;
      this.log(result, result.summary);
    }

    return result;
  }
}
