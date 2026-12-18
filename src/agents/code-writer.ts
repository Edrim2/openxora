/**
 * Agente worker — CodeWriter.
 * Responsável por escrever/alterar código para atender ao objetivo do usuário.
 * Só propõe edições; aplica apenas se ctx.apply && ctx.authorized.
 */
import { OpenXoraAgent, AgentContext, AgentResult, AgentKind, defaultEngine, DEFAULT_MODEL } from "./agent.js";
import type { Engine } from "../core/providers.js";
import { analyzeRepo } from "../core/analyzer.js";
import { diffText } from "../core/patch.js";
import { redact } from "../core/secrets.js";

export class CodeWriterAgent extends OpenXoraAgent {
  readonly id = "code-writer";
  readonly name = "CodeWriter";
  readonly kind: AgentKind = "worker";
  readonly description = "Escreve e altera código-fonte para alcançar o objetivo do usuário.";

  systemPrompt(): string {
    return [
      "Você é o CodeWriter, agente de programação do OPENXORA (família NEXORA).",
      "Escreva código limpo, funcional e em português de comentários quando adequado.",
      "Responda SOMENTE com JSON: {\"edits\": [{\"path\": string, \"before\": string[], \"after\": string[]}], \"explanation\": string}",
      "before/after são arrays de linhas. Inclua apenas arquivos de texto. Seja cirúrgico.",
      "Nunca inclua segredos reais; se houver, use [REDACTED].",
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

    this.log(result, `analisando projeto em ${ctx.root}`);
    const analysis = await analyzeRepo(ctx.root);
    this.log(result, `${analysis.totalFiles} arquivos, ${analysis.languages.length} linguagens`);

    const engine = await defaultEngine(ctx.model ?? DEFAULT_MODEL);
    const prompt = [
      `Objetivo: ${ctx.goal}`,
      `Projeto: ${analysis.totalFiles} arquivos; linguagens: ${analysis.languages.map((l) => l.language).join(", ")}`,
      "Proponha edições de código para atingir o objetivo.",
    ].join("\n");

    try {
      const resp = await this.chat(engine, [
        { role: "system", content: this.systemPrompt() },
        { role: "user", content: prompt },
      ], ctx.model ?? DEFAULT_MODEL);

      const parsed = JSON.parse(resp) as {
        edits?: Array<{ path: string; before: string[]; after: string[] }>;
        explanation?: string;
      };

      if (parsed.explanation) result.summary = parsed.explanation;
      if (Array.isArray(parsed.edits)) {
        result.proposedEdits = parsed.edits.filter(
          (e): e is { path: string; before: string[]; after: string[] } =>
            typeof e.path === "string" && Array.isArray(e.before) && Array.isArray(e.after),
        );
        this.log(result, `${result.proposedEdits.length} edição(ões) proposta(s)`);
        for (const e of result.proposedEdits) {
          this.log(result, `  → ${e.path} (${e.before.length} linhas antigas → ${e.after.length} novas)`);
        }
      }

      if (ctx.apply && ctx.authorized && result.proposedEdits?.length) {
        const fs = await import("node:fs/promises");
        const path = await import("node:path");
        let applied = 0;
        for (const edit of result.proposedEdits) {
          const full = edit.path.startsWith("/") ? edit.path : path.join(ctx.root, edit.path);
          let content = "";
          try {
            content = await fs.readFile(full, "utf8");
          } catch {
            this.log(result, `arquivo não encontrado, pulando: ${edit.path}`);
            continue;
          }
          const before = edit.before.join("\n");
          const after = edit.after.join("\n");
          const diff = diffText(before, after);
          const { applyDiff } = await import("../core/patch.js");
          const out = applyDiff(content, diff);
          if (out.ok) {
            await fs.writeFile(full, out.result, "utf8");
            applied++;
            this.log(result, `aplicado em ${edit.path}`);
          } else {
            this.log(result, `falha ao aplicar em ${edit.path}: ${out.reason}`);
          }
        }
        result.summary += ` | ${applied} edição(ões) aplicada(s) em disco.`;
      } else if (ctx.apply && !ctx.authorized) {
        this.log(result, "--apply ignorado: sem --authorize (nenhuma edição gravada em disco)");
      }

      result.status = "done";
    } catch (e) {
      result.status = "blocked";
      result.summary = `erro no CodeWriter: ${(e as Error).message}`;
    }

    return result;
  }
}
