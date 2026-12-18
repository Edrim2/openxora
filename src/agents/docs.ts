/**
 * Agente adicional — Documentação.
 * Focado em README, docs, comentários de código e guias.
 */
import { OpenXoraAgent, AgentContext, AgentResult, AgentKind, defaultEngine, DEFAULT_MODEL } from "./agent.js";
import { analyzeRepo } from "../core/analyzer.js";
import { diffText } from "../core/patch.js";

export class DocsAgent extends OpenXoraAgent {
  readonly id = "docs";
  readonly name = "Documentação";
  readonly kind: AgentKind = "worker";
  readonly description = "README, docs, comentários de código e guias.";

  systemPrompt(): string {
    return [
      "Você é o agente de Documentação do OPENXORA (família NEXORA).",
      "Foco em README, arquivos .md, comentários de código, guias de uso e API docs.",
      "Responda SOMENTE com JSON: {\"edits\": [{\"path\": string, \"before\": string[], \"after\": string[]}], \"summary\": string}",
      "Inclua apenas .md, .txt e arquivos de comentário em código.",
      "Nunca exponha segredos; use [REDACTED].",
    ].join(" ");
  }

  async execute(ctx: AgentContext): Promise<AgentResult> {
    const result: AgentResult = { agent: this.id, kind: this.kind, status: "working", summary: "", details: [] };
    const analysis = await analyzeRepo(ctx.root);
    this.log(result, `${analysis.totalFiles} arquivos analisados (foco documentação)`);
    const engine = await defaultEngine(ctx.model ?? DEFAULT_MODEL);
    try {
      const resp = await this.chat(engine, [
        { role: "system", content: this.systemPrompt() },
        { role: "user", content: `Objetivo: ${ctx.goal}\nProjeto: ${analysis.totalFiles} arquivos` },
      ], ctx.model ?? DEFAULT_MODEL);
      const parsed = JSON.parse(resp) as { edits?: unknown; summary?: string };
      if (parsed.summary) result.summary = parsed.summary;
      if (Array.isArray(parsed.edits)) {
        result.proposedEdits = parsed.edits.filter(
          (e): e is { path: string; before: string[]; after: string[] } =>
            typeof (e as any)?.path === "string" && Array.isArray((e as any).before) && Array.isArray((e as any).after),
        );
        this.log(result, `${result.proposedEdits.length} edição(ões) de docs proposta(s)`);
      }
      if (ctx.apply && ctx.authorized && result.proposedEdits?.length) {
        const fs = await import("node:fs/promises");
        const path = await import("node:path");
        let applied = 0;
        for (const edit of result.proposedEdits) {
          const full = edit.path.startsWith("/") ? edit.path : path.join(ctx.root, edit.path);
          let content = "";
          try { content = await fs.readFile(full, "utf8"); } catch { continue; }
          const { applyDiff } = await import("../core/patch.js");
          const out = applyDiff(content, diffText(edit.before.join("\n"), edit.after.join("\n")));
          if (out.ok) { await fs.writeFile(full, out.result, "utf8"); applied++; this.log(result, `aplicado em ${edit.path}`); }
        }
        result.summary += ` | ${applied} aplicado(s) em disco.`;
      }
      result.status = "done";
    } catch (e) {
      result.status = "blocked";
      result.summary = `erro na Documentação: ${(e as Error).message}`;
    }
    return result;
  }
}
