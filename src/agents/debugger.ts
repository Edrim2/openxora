/**
 * Agente worker — Debugger.
 * Analisa erros/falhas de testes e propõe correções no código.
 */
import { OpenXoraAgent, AgentContext, AgentResult, AgentKind, defaultEngine, DEFAULT_MODEL } from "./agent.js";
import { analyzeRepo } from "../core/analyzer.js";
import { runCommand } from "../core/runner.js";
import { diffText } from "../core/patch.js";
import { redact } from "../core/secrets.js";

export class DebuggerAgent extends OpenXoraAgent {
  readonly id = "debugger";
  readonly name = "Debugger";
  readonly kind: AgentKind = "worker";
  readonly description = "Diagnostica falhas de testes/erros e propõe correções.";

  systemPrompt(): string {
    return [
      "Você é o Debugger, agente do OPENXORA (família NEXORA).",
      "Receba saída de erro/teste e proponha correções cirúrgicas no código.",
      "Responda SOMENTE com JSON: {\"edits\": [{\"path\": string, \"before\": string[], \"after\": string[]}], \"diagnosis\": string, \"suggestedCommands\": string[]}",
      "before/after são arrays de linhas. Seja mínimo: altere só o necessário.",
      "Nunca exponha tokens ou segredos reais; use [REDACTED].",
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

    this.log(result, `coletando evidências em ${ctx.root}`);
    const analysis = await analyzeRepo(ctx.root);

    // Roda testes de baseline se autorizado (coleta erro real)
    let testOutput = "";
    if (ctx.runTests && ctx.authorized && analysis.testFiles.length > 0) {
      const res = await runCommand(["node", "--test"], { cwd: ctx.root, authorized: true });
      testOutput = `${res.stdout}\n${res.stderr}`.slice(0, 6000);
      this.log(result, `testes rodados: exit ${res.exitCode}`);
    } else {
      this.log(result, "testes não rodados (sem --authorize ou sem testes detectados)");
    }

    const engine = await defaultEngine(ctx.model ?? DEFAULT_MODEL);
    const prompt = [
      `Objetivo: ${ctx.goal}`,
      `Projeto: ${analysis.totalFiles} arquivos; linguagens: ${analysis.languages.map((l) => l.language).join(", ")}`,
      `Saída de erro/teste:\n${testOutput || "(sem saída — análise estática apenas)"}`,
      "Proponha correções de código.",
    ].join("\n");

    try {
      const resp = await this.chat(engine, [
        { role: "system", content: this.systemPrompt() },
        { role: "user", content: prompt },
      ], ctx.model ?? DEFAULT_MODEL);

      const parsed = JSON.parse(resp) as {
        edits?: Array<{ path: string; before: string[]; after: string[] }>;
        diagnosis?: string;
        suggestedCommands?: string[];
      };

      if (parsed.diagnosis) result.summary = parsed.diagnosis;
      if (parsed.suggestedCommands) result.suggestedCommands = parsed.suggestedCommands.map(redact);
      if (Array.isArray(parsed.edits)) {
        result.proposedEdits = parsed.edits.filter(
          (e): e is { path: string; before: string[]; after: string[] } =>
            typeof e.path === "string" && Array.isArray(e.before) && Array.isArray(e.after),
        );
        this.log(result, `${result.proposedEdits.length} correção(ões) proposta(s)`);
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
            continue;
          }
          const diff = diffText(edit.before.join("\n"), edit.after.join("\n"));
          const { applyDiff } = await import("../core/patch.js");
          const out = applyDiff(content, diff);
          if (out.ok) {
            await fs.writeFile(full, out.result, "utf8");
            applied++;
            this.log(result, `correção aplicada em ${edit.path}`);
          }
        }
        result.summary += ` | ${applied} correção(ões) aplicada(s).`;
      }

      result.status = "done";
    } catch (e) {
      result.status = "blocked";
      result.summary = `erro no Debugger: ${(e as Error).message}`;
    }

    return result;
  }
}
