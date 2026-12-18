/**
 * Agente supervisor — SecurityAuditSupervisor.
 * Audita comandos, edições e acesso a segredos; garante que nada saia do controle.
 * Não grava em disco; só autoriza ou bloqueia a execução proposta.
 */
import { OpenXoraAgent, AgentContext, AgentResult, AgentKind, defaultEngine, DEFAULT_MODEL } from "./agent.js";
import { isAllowed } from "../core/runner.js";
import { findSecretLabels } from "../core/secrets.js";
import { redact } from "../core/secrets.js";

export class SecurityAuditSupervisor extends OpenXoraAgent {
  readonly id = "supervisor-security";
  readonly name = "Supervisor de Segurança";
  readonly kind: AgentKind = "supervisor";
  readonly description = "Audita comandos e edições; bloqueia anything fora da allowlist ou com vazamento de segredos.";

  systemPrompt(): string {
    return [
      "Você é o Supervisor de Segurança do OPENXORA (família NEXORA).",
      "Audite comandos e edições propostas pelos workers.",
      "Regras: nada fora da allowlist (npm test, node --test, tsc, make test, etc.); sem shell; sem segredos no ambiente do filho; nenhum valor real de token/chave em logs.",
      "Responda SOMENTE com JSON: {\"authorized\": boolean, \"justificativa\": string, \"bloqueios\": string[]}",
      "Se houver qualquer tentativa de exfiltrar dados, usar shell não permitido ou expor segredos, autorize=false.",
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

    const bloqueios: string[] = [];
    let authorized = true;

    // Audita comandos sugeridos
    if (ctx.suggestedCommands) {
      for (const cmd of ctx.suggestedCommands) {
        const argv = cmd.split(" ");
        if (!isAllowed(argv)) {
          authorized = false;
          bloqueios.push(`comando fora da allowlist: ${redact(cmd)}`);
        }
      }
    }

    // Audita edições propostas por presença de segredos antes/após
    if (ctx.suggestedCommands && ctx.suggestedCommands.some((c) => /curl|wget|nc |netcat|ssh|scp/i.test(c))) {
      authorized = false;
      bloqueios.push("comando de rede/shell remoto detectado (bloqueado por política)");
    }

    this.log(result, `auditando ${ctx.suggestedCommands?.length ?? 0} comando(s) sugerido(s)`);
    if (bloqueios.length > 0) {
      for (const b of bloqueios) this.log(result, `BLOQUEIO: ${b}`);
    }

    const engine = await defaultEngine(ctx.model ?? DEFAULT_MODEL);
    try {
      const resp = await this.chat(engine, [
        { role: "system", content: this.systemPrompt() },
        {
          role: "user",
          content: `Objetivo: ${ctx.goal}\nAutorizado pelo usuário: ${ctx.authorized}\nComandos sugeridos: ${JSON.stringify(ctx.suggestedCommands ?? [])}\nBloqueios locais: ${JSON.stringify(bloqueios)}\nDecida se autoriza a execução.`,
        },
      ], ctx.model ?? DEFAULT_MODEL);

      const parsed = JSON.parse(resp) as { authorized?: boolean; justificativa?: string; bloqueios?: string[] };
      if (parsed.authorized === false) authorized = false;
      if (parsed.bloqueios) bloqueios.push(...parsed.bloqueios.map(redact));
      result.summary = parsed.justificativa ?? (authorized ? "seguro" : "bloqueado");
    } catch {
      result.summary = `auditoria local: ${bloqueios.length > 0 ? bloqueios.join("; ") : "sem problemas detectados"}`;
    }

    if (!authorized || bloqueios.length > 0) {
      result.status = "blocked";
      this.log(result, `EXECUÇÃO BLOQUEADA. ${result.summary}`);
    } else {
      result.status = "done";
      this.log(result, `EXECUÇÃO AUTORIZADA. ${result.summary}`);
    }

    return result;
  }
}
