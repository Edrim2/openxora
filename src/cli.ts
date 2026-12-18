/**
 * OPENXORA CLI — ponto de entrada.
 *
 * Comandos:
 *   openxora status [dir]            saúde dos provedores
 *   openxora analyze [dir]           mapa do projeto (com redação de segredos)
 *   openxora plan "meta" [dir] [--ai] plano heurístico (refinado com IA se --ai)
 *   openxora test [dir] [--authorize] roda testes da allowlist
 *   openxora run "meta" [dir] [--authorize] [--apply] [--ai]
 *                                    assume o projeto: análise → plano → testes →
 *                                    (opcional IA) propõe e aplica edições → relatório
 *   openxora chat                    TUI interativa de programação
 *   openxora agents                  lista os 5 agentes da família NEXORA
 *   openxora run-agents "meta" [dir] [--authorize] [--apply] [--model X]
 *                                    fluxo completo dos 5 agentes (3 workers + 2 supervisores)
 *   openxora variant                 mostra a variante atual
 *   openxora --version | -v
 */
import { IDENTITY, type Variant } from "./identity.js";
import { analyzeRepo } from "./core/analyzer.js";
import { buildPlan } from "./core/planner.js";
import { runCommand, isAllowed } from "./core/runner.js";
import { pickEngine, providerStatuses, SYSTEM_PROMPT, DEFAULT_MODEL } from "./core/providers.js";
import { ProjectMemory } from "./core/memory.js";
import { diffText, applyDiff } from "./core/patch.js";
import { redact } from "./core/secrets.js";
import { chatTui } from "./tui/tui.js";
import {
  agentById,
  ALL_AGENTS,
  workersForScale,
  allWorkerIds,
  describeScale,
  type OpenXoraAgent,
  type AgentContext,
} from "./agents/index.js";
import path from "node:path";
import { promises as fs } from "node:fs";

const REDACT = (s: string) => redact(s);

async function status(argv: string[]): Promise<void> {
  const root = argv[0] ?? process.cwd();
  const engines = await providerStatuses();
  console.log(`=== ${IDENTITY.name} · status ===`);
  console.log(`variante: ${IDENTITY.variant}`);
  console.log(`diretório: ${root}`);
  console.log("");
  console.log("provedores de IA:");
  for (const e of engines) {
    console.log(`  ${e.available ? "✓" : "✗"} ${e.label}${e.reason ? ` — ${e.reason}` : ""}`);
  }
  console.log("");
  console.log("regras de execução: nada roda sem --authorize; allowlist somente.");
}

async function analyze(argv: string[]): Promise<void> {
  const root = argv[0] ?? process.cwd();
  const a = await analyzeRepo(root);
  console.log(`=== ${IDENTITY.name} · analisar ===`);
  console.log(`diretório: ${a.root}`);
  console.log(`arquivos: ${a.totalFiles} | bytes: ${a.totalBytes.toLocaleString()} | linguagens: ${a.languages.length}`);
  console.log(`git: ${a.hasGit ? "sim" : "não"} | testes detectados: ${a.testFiles.length}`);
  console.log("");
  console.log("linguagens:");
  for (const l of a.languages) {
    console.log(`  ${l.files.toString().padStart(4)}  ${(l.bytes / 1024).toFixed(1).padStart(8)} KB  ${l.language}`);
  }
  if (a.findings.length > 0) {
    console.log("");
    console.log("achados (segredos são exibidos apenas como localização, valor redigido):");
    for (const f of a.findings) {
      console.log(`  [${f.kind}] ${f.path}${f.line ? `:${f.line}` : ""} — ${REDACT(f.detail)}`);
    }
  }
  if (Object.keys(a.packageScripts).length > 0) {
    console.log("");
    console.log("scripts do package.json:");
    for (const [k, v] of Object.entries(a.packageScripts)) {
      console.log(`  ${k}: ${REDACT(v)}`);
    }
  }
}

async function planCmd(argv: string[]): Promise<void> {
  const goalI = argv.findIndex((a) => a === "--ai");
  const ai = goalI >= 0;
  const modelI = argv.indexOf("--model");
  const model = modelI >= 0 ? argv[modelI + 1] : undefined;
  const args = argv.filter((a, i) => a !== "--ai" && a !== "--model" && i !== modelI + 1);
  if (args.length === 0) {
    console.error("uso: openxora plan \"objetivo\" [dir] [--ai] [--model <modelo>]");
    process.exit(1);
  }
  const goal = args[0]!;
  const root = args[1] ?? process.cwd();

  const analysis = await analyzeRepo(root);
  const plan = buildPlan(goal, analysis);

  let engine;
  if (ai) {
    try {
      engine = await pickEngine();
    } catch (e) {
      console.warn(`IA indisponível, plano heurístico mantido: ${(e as Error).message}`);
    }
  }

  if (engine) {
    const refined = await refinePlanWithAI(plan, engine, analysis, model);
    Object.assign(plan, refined);
  }

  console.log(`=== ${IDENTITY.name} · plano ===`);
  console.log(`objetivo: ${REDACT(goal)}`);
  console.log(`estratégia: ${plan.strategy}`);
  console.log(`refinado por IA: ${plan.refinedByAI ? "sim" : "não (heurístico)"}`);
  console.log("");
  for (const s of plan.steps) {
    const mark = s.kind === "test" ? "🧪" : s.kind === "edit" ? "✏️" : s.kind === "report" ? "📋" : "🔍";
    console.log(`  ${mark} ${s.title}`);
    console.log(`      ${REDACT(s.detail)}`);
    if (s.commands?.length) console.log(`      comando(s): ${s.commands.map(REDACT).join(" | ")}`);
  }
  console.log("");
  console.log("Para executar: openxora run \"" + REDACT(goal) + "\" " + root + " [--authorize] [--apply]");
}

async function refinePlanWithAI(
  plan: any,
  engine: any,
  analysis: any,
  model?: string,
): Promise<Partial<typeof plan>> {
  const prompt = [
    "Você é o planner do OPENXORA. Reescreva este plano em no máximo 6 passos objetivos.",
    "Responda SOMENTE com JSON: {\"strategy\": string, \"steps\": [{\"title\": string, \"detail\": string}]}",
    `Objetivo: ${plan.goal}`,
    `Projeto: ${analysis.totalFiles} arquivos, ${analysis.languages.map((l: any) => l.language).join(", ")}`,
    `Passos atuais: ${JSON.stringify(plan.steps.map((s: any) => ({ title: s.title, detail: s.detail })))}`,
  ].join("\n");
  try {
    const raw = await engine.generate(
      [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
      { maxTokens: 1500, temperature: 0.2, model },
    );
    const parsed = JSON.parse(raw) as { strategy?: string; steps?: Array<{ title?: string; detail?: string }> };
    const steps = parsed.steps;
    if (!Array.isArray(steps) || steps.length === 0) throw new Error("steps vazio");
    return {
      strategy: String(parsed.strategy ?? plan.strategy).slice(0, 600),
      steps: steps.slice(0, 8).map((s, i) => ({
        id: `AI${i + 1}`,
        kind: i === 0 ? "analyze" : i === steps.length - 1 ? "report" : "edit",
        title: String(s.title ?? `Passo ${i + 1}`).slice(0, 200),
        detail: String(s.detail ?? "").slice(0, 600),
      })),
      refinedByAI: true,
    };
  } catch {
    return { refinedByAI: false };
  }
}

async function testCmd(argv: string[]): Promise<void> {
  const root = argv[0] ?? process.cwd();
  const authorized = argv.includes("--authorize");
  const analysis = await analyzeRepo(root);
  const cmd = analysis.testFiles.length > 0 ? "node --test" : null;
  if (!cmd) {
    console.log("Nenhum teste ou comando de teste detectado para este projeto.");
    return;
  }
  const argvCmd = ["node", "--test"];
  const res = await runCommand(argvCmd, { cwd: root, authorized });
  console.log(`comando: ${REDACT(res.command.join(" "))}`);
  console.log(`exit: ${res.exitCode} | ${res.durationMs} ms${res.skipped ? ` | pulado: ${res.skipReason}` : ""}`);
  if (res.stdout.trim()) console.log(`\nstdout:\n${res.stdout.slice(0, 4000)}`);
  if (res.stderr.trim()) console.log(`\nstderr:\n${res.stderr.slice(0, 4000)}`);
  if (res.skipped) console.log("Dica: use --authorize para realmente executar.");
}

export async function runCmd(argv: string[]): Promise<void> {
  const authorized = argv.includes("--authorize");
  const apply = argv.includes("--apply");
  const ai = argv.includes("--ai");
  const modelI = argv.indexOf("--model");
  const model = modelI >= 0 ? argv[modelI + 1] : undefined;
  const clean = argv.filter((a, i) => a !== "--authorize" && a !== "--apply" && a !== "--ai" && a !== "--model" && i !== modelI + 1);
  if (clean.length === 0) {
    console.error('uso: openxora run "objetivo" [dir] [--authorize] [--apply] [--ai] [--model <modelo>]');
    process.exit(1);
  }
  const goal = clean[0]!;
  const root = clean[1] ?? process.cwd();

  const memory = await ProjectMemory.open(root);
  const notes: string[] = [];
  const log = (m: string) => notes.push(m);

  log(`início: objetivo "${REDACT(goal)}" em ${root}`);
  const analysis = await analyzeRepo(root);
  log(`análise: ${analysis.totalFiles} arquivos, ${analysis.findings.filter((f) => f.kind === "secret").length} segredos localizados (redigidos)`);

  const plan = buildPlan(goal, analysis);
  let engine;
  if (ai) {
    try {
      engine = await pickEngine();
      log("motor de IA selecionado para refinar plano");
    } catch (e) {
      log(`IA indisponível, plano heurístico: ${(e as Error).message}`);
    }
  }
  if (engine) {
    const refined = await refinePlanWithAI(plan, engine, analysis, model);
    plan.strategy = refined.strategy ?? plan.strategy;
    plan.steps = refined.steps ?? plan.steps;
    plan.refinedByAI = refined.refinedByAI ?? false;
    log(`plano refinado: ${plan.refinedByAI ? "por IA" : "heurístico mantido"} | modelo: ${model ?? DEFAULT_MODEL}`);
  }

  // 1) testes de baseline (autorizados)
  let testsRan = false;
  if (analysis.testFiles.length > 0) {
    const testRes = await runCommand(["node", "--test"], { cwd: root, authorized });
    testsRan = testRes.skipped !== true;
    log(`testes baseline: ${testRes.skipped ? "pulado (" + testRes.skipReason + ")" : `exit ${testRes.exitCode}`}`);
  }

  // 2) edições propostas pela IA (apenas com --authorize --apply)
  let applied = 0;
  if (authorized && apply && engine) {
    try {
      const edits = await proposeEdits(engine, analysis, goal, root);
      log(`edições propostas pela IA: ${edits.length}`);
      for (const edit of edits) {
        const full = edit.path.startsWith("/") ? edit.path : path.join(root, edit.path);
        let content = "";
        try {
          content = await fs.readFile(full, "utf8");
        } catch {
          log(`edição ignorada (arquivo não existe): ${edit.path}`);
          continue;
        }
        const before = edit.before.join("\n");
        const diff = diffText(before, edit.after.join("\n"));
        const appliedRes = applyDiff(content, diff);
        if (!appliedRes.ok) {
          log(`edição não aplicada em ${edit.path}: ${appliedRes.reason}`);
          continue;
        }
        await fs.writeFile(full, appliedRes.result, "utf8");
        applied++;
        log(`aplicado em ${edit.path}`);
      }
    } catch (e) {
      log(`falha nas edições da IA: ${(e as Error).message}`);
    }
  } else if (apply && !authorized) {
    log("--apply exige --authorize; nenhuma edição aplicada.");
  } else if (apply && !engine) {
    log("--apply exige --ai (motor de IA) para propor edições.");
  }

  // 3) testes pós-edição (autorizados)
  if (analysis.testFiles.length > 0 && authorized) {
    const post = await runCommand(["node", "--test"], { cwd: root, authorized });
    log(`testes pós-edição: exit ${post.exitCode}`);
  }

  const report = {
    goal: REDACT(goal),
    root,
    variant: IDENTITY.variant,
    startedAt: new Date().toISOString(),
    plan,
    testsRan,
    appliedPatches: applied,
    githubPushed: false,
    notes,
  };
  await memory.append("run", JSON.stringify(report));

  console.log(`\n=== ${IDENTITY.name} · relatório ===`);
  console.log(`objetivo: ${report.goal}`);
  console.log(`variante: ${report.variant}`);
  console.log(`plano: ${plan.strategy}`);
  console.log(`testes executados: ${testsRan ? "sim" : "não (ou nenhum detectado)"}`);
  console.log(`edições aplicadas: ${applied}`);
  console.log(`enviado ao GitHub: não (githubPushed: false)`);
  console.log("");
  for (const n of notes) console.log(`• ${n}`);
  console.log("\nrelatório gravado em .openxora/memory.json (nunca com segredos).");
}

async function proposeEdits(
  engine: any,
  analysis: any,
  goal: string,
  root: string,
): Promise<Array<{ path: string; before: string[]; after: string[] }>> {
  const prompt = [
    "Você é um engenheiro de software do OPENXORA.",
    `Objetivo: ${goal}`,
    `Projeto: ${analysis.totalFiles} arquivos; linguagens: ${analysis.languages.map((l: any) => l.language).join(", ")}`,
    "Propõe edições concretas para alcançar o objetivo.",
    "Responda SOMENTE com JSON: {\"edits\": [{\"path\": string, \"before\": string[], \"after\": string[]}]}",
    "before/after são arrays de linhas do arquivo. Inclua apenas arquivos de texto. Seja pequeno e cirúrgico.",
  ].join("\n");
  const raw = await engine.generate(
    [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }],
    { maxTokens: 3000, temperature: 0.2 },
  );
  const parsed = JSON.parse(raw) as { edits?: unknown };
  if (!Array.isArray(parsed.edits)) throw new Error("edits ausente");
  return parsed.edits.filter(
    (e): e is { path: string; before: string[]; after: string[] } =>
      typeof (e as any)?.path === "string" && Array.isArray((e as any).before) && Array.isArray((e as any).after),
  );
}

async function variantCmd(): Promise<void> {
  console.log(`variante: ${IDENTITY.variant}`);
  console.log(`app: ${IDENTITY.name} (${IDENTITY.appId})`);
  console.log(`tagline: ${IDENTITY.tagline}`);
}

async function agentsCmd(): Promise<void> {
  console.log(`=== ${IDENTITY.name} · agentes (família ${IDENTITY.family}) ===`);
  console.log(`provedor padrão: GitHub Copilot | modelo padrão: ${DEFAULT_MODEL}\n`);
  console.log("Agentes de execução (workers):");
  for (const a of ALL_AGENTS.filter((x) => x.kind === "worker")) {
    const scale = a.scale ? ` (escala ${a.scale}+)` : " (base)";
    console.log(`  ${a.id.padEnd(20)} ${a.name.padEnd(20)}${scale}`);
    console.log(`                      ${a.description}`);
  }
  console.log("\nAgentes de supervisão (sempre ativos com --apply --authorize):");
  for (const a of ALL_AGENTS.filter((x) => x.kind === "supervisor")) {
    console.log(`  ${a.id.padEnd(20)} ${a.name.padEnd(20)} 👁️  supervisão`);
    console.log(`                      ${a.description}`);
  }
  console.log("\nEscala de trabalho (quanto mais agentes, mais trabalho e mais resultados):");
  for (let s = 1; s <= 6; s++) {
    console.log(`  ${describeScale(s)}`);
  }
  console.log("\nfluxo recomendado: supervisor-code → code-writer → supervisor-security → debugger → test-runner");
  console.log("use: openxora run-agents \"objetivo\" [dir] [--scale 1-6] [--agents id1,id2] [--authorize] [--apply] [--model <modelo>]\n");
}

function parseScale(argv: string[]): { scale: number; clean: string[] } {
  const scaleI = argv.indexOf("--scale");
  const scale = scaleI >= 0 ? parseInt(argv[scaleI + 1] ?? "1", 10) : 1;
  const clean = argv.filter((a, i) => a !== "--scale" && i !== scaleI + 1);
  return { scale: Math.min(Math.max(scale, 1), 6), clean };
}

function parseAgents(argv: string[]): { ids: string[]; clean: string[] } {
  const agentsI = argv.indexOf("--agents");
  if (agentsI < 0) return { ids: [], clean: argv };
  const raw = argv[agentsI + 1] ?? "";
  const ids = raw.split(",").map((s) => s.trim()).filter(Boolean);
  const clean = argv.filter((a, i) => a !== "--agents" && i !== agentsI + 1);
  return { ids, clean };
}

async function runAgentsCmd(argv: string[]): Promise<void> {
  const authorized = argv.includes("--authorize");
  const apply = argv.includes("--apply");
  const modelI = argv.indexOf("--model");
  const model = modelI >= 0 ? argv[modelI + 1] : undefined;
  let rest = argv.filter((a, i) => a !== "--model" && i !== modelI + 1);

  const { scale, clean: afterScale } = parseScale(rest);
  rest = afterScale;
  const { ids: chosenIds, clean: afterAgents } = parseAgents(rest);
  rest = afterAgents;

  // Define os workers ativos: escala ou lista explícita
  let activeWorkerIds: string[];
  if (chosenIds.length > 0) {
    // Valida IDs
    const valid = new Set(allWorkerIds());
    const invalid = chosenIds.filter((id) => !valid.has(id));
    if (invalid.length > 0) {
      console.error(`agente(s) inválido(s): ${invalid.join(", ")}`);
      console.error(`válidos: ${allWorkerIds().join(", ")}`);
      process.exit(1);
    }
    activeWorkerIds = chosenIds;
  } else {
    activeWorkerIds = workersForScale(scale);
  }

  if (rest.length === 0) {
    console.error(`uso: openxora run-agents "objetivo" [dir] [--scale 1-6] [--agents id1,id2] [--authorize] [--apply] [--model <modelo>]`);
    console.error(`escala atual: ${describeScale(scale)}`);
    process.exit(1);
  }
  const goal = rest[0]!;
  const root = rest[1] ?? process.cwd();

  const memory = await ProjectMemory.open(root);
  const analysis = await analyzeRepo(root);
  const notes: string[] = [];
  const log = (m: string) => notes.push(m);

  log(`início: "${redact(goal)}" em ${root}`);
  log(`modelo: ${model ?? DEFAULT_MODEL} | provedor: GitHub Copilot | escala: ${scale} (${activeWorkerIds.length} worker(s))`);
  log(`análise: ${analysis.totalFiles} arquivos, ${analysis.languages.length} linguagens`);
  log(`workers ativos: ${activeWorkerIds.join(", ")}`);

  // Ordem de execução: supervisores primeiro (revisam plano), depois workers,
  // depois supervisores novamente (auditoria final). Supervisores só gravam
  // quando --authorize --apply.
  const supervisorOrder = ["supervisor-code", "supervisor-security"];
  const order: string[] = [...supervisorOrder, ...activeWorkerIds, ...supervisorOrder];

  let ctx: AgentContext = {
    root,
    goal,
    authorized,
    apply,
    runTests: authorized,
    model,
  };

  for (const id of order) {
    const AgentCls = agentById(id);
    if (!AgentCls) {
      log(`agente não encontrado: ${id}`);
      continue;
    }
    const agent = new AgentCls();
    log(`executando ${agent.name} (${agent.kind})...`);
    try {
      const res = await agent.execute(ctx);
      log(`${agent.name}: ${res.status} — ${res.summary}`);
      for (const d of res.details) log(`  ${d}`);
      if (res.proposedEdits) {
        log(`  edições propostas: ${res.proposedEdits.length}`);
      }
      if (res.suggestedCommands) {
        log(`  comandos sugeridos: ${res.suggestedCommands.join(", ")}`);
      }
      if (res.suggestedCommands) ctx.suggestedCommands = res.suggestedCommands;
      if (res.status === "blocked" && agent.kind === "supervisor") {
        log(`supervisor ${agent.id} bloqueou o fluxo; interrompendo.`);
        break;
      }
    } catch (e) {
      log(`${agent.name}: erro — ${(e as Error).message}`);
    }
  }

  await memory.append("run-agents", JSON.stringify({ goal: redact(goal), root, model: model ?? DEFAULT_MODEL, scale, workers: activeWorkerIds, notes }));

  console.log(`\n=== ${IDENTITY.name} · run-agents concluído ===`);
  for (const n of notes) console.log(`• ${n}`);
  console.log(`\nresultado: ${activeWorkerIds.length} worker(s) de execução, ${supervisorOrder.length} supervisor(es).`);
  console.log("relatório em .openxora/memory.json (nunca com segredos).");
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }
  if (args.includes("--version") || args.includes("-v")) {
    console.log(`${IDENTITY.name} ${IDENTITY.version} (família ${IDENTITY.family})`);
    return;
  }
  const [cmd, ...rest] = args;
  try {
    switch (cmd) {
      case "status":
        await status(rest);
        break;
      case "analyze":
        await analyze(rest);
        break;
      case "plan":
        await planCmd(rest);
        break;
      case "test":
        await testCmd(rest);
        break;
      case "run":
        await runCmd(rest);
        break;
      case "chat":
        await chatTui();
        break;
      case "variant":
        await variantCmd();
        break;
      case "agents":
        await agentsCmd();
        break;
      case "run-agents":
        await runAgentsCmd(rest);
        break;
      default:
        console.error(`comando desconhecido: ${cmd}`);
        printHelp();
        process.exit(1);
    }
  } catch (e) {
    console.error(`erro: ${(e as Error).message}`);
    process.exit(1);
  }
}

function printHelp(): void {
  console.log(`\n${IDENTITY.name} ${IDENTITY.version} — ${IDENTITY.tagline}\n`);
  console.log("uso: openxora <comando> [argumentos]\n");
  console.log("comandos:");
  console.log("  status [dir]              saúde dos provedores de IA");
  console.log("  analyze [dir]             mapa do projeto (segredos redigidos)");
  console.log('  plan "meta" [dir] [--ai]  plano de execução (heurístico ou refinado por IA)');
  console.log("  test [dir] [--authorize]  roda testes da allowlist");
  console.log('  run "meta" [dir] [--authorize] [--apply] [--ai] [--model <modelo>]');
  console.log("                            assume o projeto: análise → plano → testes → edições → relatório");
  console.log("  agents                    lista todos os agentes da família NEXORA e escalas");
  console.log('  run-agents "meta" [dir] [--scale 1-6] [--agents id1,id2] [--authorize] [--apply] [--model <modelo>]');
  console.log("                            fluxo completo: escala de workers + 2 supervisores (GitHub Copilot + Nemotron 3.5 Super VL Free)");
  console.log("                            quanto maior a escala, mais trabalho e mais resultados");
  console.log("  chat                      TUI interativa de programação");
  console.log("  variant                   mostra a variante (normal | opencode)");
  console.log(`\nprovedor: GitHub Copilot (exclusivo). Modelo padrão: ${DEFAULT_MODEL} (escolha/importar com --model ou OPENXORA_DEFAULT_MODEL).`);
  console.log("\nregras: nada executa sem --authorize; allowlist somente; nada é simulado;\nsegredos nunca são gravados nem enviados.\n");
}

main();
