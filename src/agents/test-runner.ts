/**
 * Agente worker — TestRunner.
 * Detecta, organiza e executa a suíte de testes do projeto (apenas com --authorize).
 */
import { OpenXoraAgent, AgentContext, AgentResult, AgentKind, defaultEngine, DEFAULT_MODEL } from "./agent.js";
import { analyzeRepo } from "../core/analyzer.js";
import { runCommand, isAllowed } from "../core/runner.js";
import { redact } from "../core/secrets.js";

export class TestRunnerAgent extends OpenXoraAgent {
  readonly id = "test-runner";
  readonly name = "TestRunner";
  readonly kind: AgentKind = "worker";
  readonly description = "Detecta e executa testes do projeto, respeitando a allowlist e autorização.";

  systemPrompt(): string {
    return [
      "Você é o TestRunner, agente do OPENXORA (família NEXORA).",
      "Receba o resultado de testes e sugira próximos passos (mais testes, correções, ou concluir).",
      "Responda SOMENTE com JSON: {\"summary\": string, \"suggestedCommands\": string[], \"allPassed\": boolean}",
      "Nunca exponha segredos; use [REDACTED].",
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

    const analysis = await analyzeRepo(ctx.root);
    this.log(result, `${analysis.testFiles.length} arquivo(s) de teste detectado(s)`);

    const commands: string[] = [];
    const scripts = analysis.packageScripts;
    if (scripts["test"] && !scripts["test"].includes("no test specified")) commands.push("npm test");
    else if (analysis.testFiles.some((f) => f.endsWith(".test.ts") || f.endsWith(".test.js"))) commands.push("node --test");
    else if (scripts["check"]) commands.push("npm run check");

    let allPassed = true;
    const outputs: string[] = [];

    if (ctx.authorized && ctx.runTests && commands.length > 0) {
      for (const cmd of commands) {
        const argv = cmd.split(" ");
        if (!isAllowed(argv)) {
          this.log(result, `comando fora da allowlist, ignorado: ${cmd}`);
          continue;
        }
        const res = await runCommand(argv, { cwd: ctx.root, authorized: true });
        outputs.push(`$ ${cmd}\n${res.stdout}${res.stderr}`.slice(0, 4000));
        if (res.exitCode !== 0) allPassed = false;
        this.log(result, `${cmd} → exit ${res.exitCode}${res.skipped ? " (pulado)" : ""}`);
      }
    } else {
      this.log(result, "execução de testes exigiria --authorize e --run-tests");
    }

    const engine = await defaultEngine(ctx.model ?? DEFAULT_MODEL);
    try {
      const resp = await this.chat(engine, [
        { role: "system", content: this.systemPrompt() },
        {
          role: "user",
          content: `Objetivo: ${ctx.goal}\nTestes detectados: ${analysis.testFiles.join(", ") || "(nenhum)"}\nSaída:\n${outputs.join("\n---\n") || "(sem execução)"}`,
        },
      ], ctx.model ?? DEFAULT_MODEL);

      const parsed = JSON.parse(resp) as { summary?: string; suggestedCommands?: string[]; allPassed?: boolean };
      if (parsed.summary) result.summary = parsed.summary;
      if (parsed.suggestedCommands) result.suggestedCommands = parsed.suggestedCommands.map(redact);
      if (typeof parsed.allPassed === "boolean") allPassed = parsed.allPassed;
    } catch {
      result.summary = outputs.length > 0 ? outputs.join(" | ") : "testes não executados";
    }

    result.status = "done";
    return result;
  }
}
