/**
 * Planner — monta um plano de execução para "assumir" o projeto.
 * Heurístico por padrão; com IA disponível, refina (e marca refinedByAI).
 */
import type { Plan, PlanStep, RepoAnalysis } from "./types.js";
import { redact } from "./secrets.js";

export function buildPlan(goal: string, analysis: RepoAnalysis): Plan {
  const steps: PlanStep[] = [];
  let n = 0;
  const id = () => `S${++n}`;

  steps.push({
    id: id(),
    kind: "analyze",
    title: "Mapear o projeto",
    detail: `${analysis.totalFiles} arquivos, ${analysis.languages.length} linguagens, ${analysis.testFiles.length} arquivos de teste detectados.`,
  });

  const todos = analysis.findings.filter((f) => f.kind === "todo");
  const secrets = analysis.findings.filter((f) => f.kind === "secret");
  if (secrets.length > 0) {
    steps.push({
      id: id(),
      kind: "review",
      title: "Revisar possíveis segredos expostos",
      detail: `${secrets.length} ocorrência(s). Nenhum valor será exibido ou enviado — apenas localização.`,
      commands: [],
    });
  }

  const testCmd = detectTestCommand(analysis);
  if (testCmd) {
    steps.push({
      id: id(),
      kind: "test",
      title: "Rodar suíte de testes (baseline)",
      detail: "Executa somente com --authorize; sem isso o passo é registrado como pulado.",
      commands: [testCmd],
    });
  } else {
    steps.push({
      id: id(),
      kind: "test",
      title: "Sem comando de teste detectado",
      detail: "Nenhum script de teste conhecido no projeto; nenhum comando será inventado.",
      commands: [],
    });
  }

  steps.push({
    id: id(),
    kind: "edit",
    title: `Aplicar mudanças para: ${redact(goal).slice(0, 120)}`,
    detail: "Edições ficam em buffer de diff; aplicadas apenas com autorização explícita (--apply + --authorize).",
  });

  if (todos.length > 0) {
    steps.push({
      id: id(),
      kind: "review",
      title: "Oportunidades existentes (TODO/FIXME)",
      detail: `${todos.length} marcador(es) no código — podem ser endereçados dentro do mesmo objetivo.`,
      commands: [],
    });
  }

  steps.push({
    id: id(),
    kind: "report",
    title: "Relatório final",
    detail: "Resumo do que foi analisado, executado, aplicado e do que ficou pendente. Nada é simulado.",
  });

  return {
    goal,
    steps,
    strategy: `Heurística local: mapear → baseline de testes → edição com diff → revisão → relatório (${steps.length} passos).`,
    refinedByAI: false,
  };
}

function detectTestCommand(a: RepoAnalysis): string | null {
  const s = a.packageScripts;
  if (s["test"] && !s["test"].includes("no test specified")) return "npm test";
  if (s["check"]) return "npm run check";
  if (a.testFiles.some((f) => f.endsWith(".test.ts") || f.endsWith(".test.js"))) return "node --test";
  return null;
}

/** Refina o plano com a IA local (ou falha honestamente, sem simular). */
export async function refinePlanWithAI(
  plan: Plan,
  ask: (prompt: string) => Promise<string>,
): Promise<Plan> {
  const prompt = [
    "Você é o planner do OPENXORA. Reescreva os passos do plano em no máximo 6 passos objetivos.",
    "Responda apenas com JSON no formato: {\"strategy\": string, \"steps\": [{\"title\": string, \"detail\": string}]}",
    `Objetivo: ${plan.goal}`,
    `Plano atual: ${JSON.stringify(plan.steps.map((s) => ({ title: s.title, detail: s.detail })))}`,
  ].join("\n");

  const raw = await ask(prompt);
  try {
    const parsed = JSON.parse(raw) as { strategy?: string; steps?: Array<{ title?: string; detail?: string }> };
    if (!Array.isArray(parsed.steps) || parsed.steps.length === 0) throw new Error("steps vazio");
    const steps: PlanStep[] = parsed.steps.slice(0, 8).map((s, i) => ({
      id: `AI${i + 1}`,
      kind: i === 0 ? "analyze" : i === parsed.steps!.length - 1 ? "report" : "edit",
      title: String(s.title ?? `Passo ${i + 1}`).slice(0, 200),
      detail: String(s.detail ?? "").slice(0, 600),
    }));
    return {
      ...plan,
      steps,
      strategy: String(parsed.strategy ?? plan.strategy).slice(0, 600),
      refinedByAI: true,
    };
  } catch {
    // Resposta inválida: mantém o plano heurístico. Nada é simulado.
    return plan;
  }
}
