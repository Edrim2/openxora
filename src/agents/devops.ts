/**
 * Agente adicional — DevOps.
 * Focado em CI/CD, deploy, Docker, Kubernetes e infraestrutura.
 */
import { OpenXoraAgent, AgentContext, AgentResult, AgentKind, defaultEngine, DEFAULT_MODEL } from "./agent.js";
import { analyzeRepo } from "../core/analyzer.js";
import { diffText } from "../core/patch.js";

export class DevOpsAgent extends OpenXoraAgent {
  readonly id = "devops";
  readonly name = "DevOps";
  readonly kind: AgentKind = "worker";
  readonly description = "CI/CD, deploy, Docker, Kubernetes e infraestrutura.";

  systemPrompt(): string {
    return [
      "Você é o agente DevOps do OPENXORA (família NEXORA).",
      "Foco em pipelines CI/CD, Docker, Kubernetes, GitHub Actions e infraestrutura como código.",
      "Responda SOMENTE com JSON: {\"edits\": [{\"path\": string, \"before\": string[], \"after\": string[]}], \"summary\": string}",
      "Inclua apenas Dockerfile, docker-compose, .yml, .yaml, Makefile, scripts de deploy.",
      "Nunca exponha tokens, chaves de deploy ou senhas; use [REDACTED].",
    ].join(" ");
  }

  async execute(ctx: AgentContext): Promise<AgentResult> {
    const result: AgentResult = { agent: this.id, kind: this.kind, status: "working", summary: "", details: [] };
    const analysis = await analyzeRepo(ctx.root);
    this.log(result, `${analysis.totalFiles} arquivos analisados (foco DevOps)`);
    const engine = await defaultEngine(ctx.model ?? DEFAULT_MODEL);
    try {
      const resp = await this.chat(engine, [
        { role: "system", content: this.systemPrompt() },
        { role: "user", content: `Objetivo: ${ctx.goal}\nProjeto: ${analysis.languages.map((l) => l.language).join(", ")}` },
      ], ctx.model ?? DEFAULT_MODEL);
      const parsed = JSON.parse(resp) as { edits?: unknown; summary?: string };
      if (parsed.summary) result.summary = parsed.summary;
      if (Array.isArray(parsed.edits)) {
        result.proposedEdits = parsed.edits.filter(
          (e): e is { path: string; before: string[]; after: string[] } =>
            typeof (e as any)?.path === "string" && Array.isArray((e as any).before) && Array.isArray((e as any).after),
        );
        this.log(result, `${result.proposedEdits.length} edição(ões) DevOps proposta(s)`);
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
      result.summary = `erro no DevOps: ${(e as Error).message}`;
    }
    return result;
  }
}
