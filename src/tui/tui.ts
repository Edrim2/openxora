/**
 * OPENXORA TUI — terminal UI interativa de programação.
 * Chat REPL no terminal; usa o provedor de IA disponível (local ou Copilot/opencode).
 * Nada é simulado: se não houver provedor, avisa honestamente.
 */
import * as readline from "node:readline";
import { pickEngine, SYSTEM_PROMPT, type Engine } from "../core/providers.js";
import type { ChatMessage } from "../core/types.js";
import { IDENTITY } from "../identity.js";
import { redact } from "../core/secrets.js";

const BANNER = `
╔═════════════════════════════════════════════════════════════╗
║  ${IDENTITY.name.padEnd(62)}║
║  ${IDENTITY.tagline.padEnd(62)}║
║  variante: ${IDENTITY.variant}${" ".repeat(54 - IDENTITY.variant.length)}║
║  regras: nada simulação. Segredos são redigidos.               ║
║  comandos: /help  /quit  /engines  /clear  /run "meta"        ║
╚═════════════════════════════════════════════════════════════╝
`;

export async function chatTui(): Promise<void> {
  console.log(BANNER);
  let engine: Engine | undefined;
  try {
    engine = await pickEngine();
    console.log(`motor conectado.\n`);
  } catch (e) {
    console.log(`sem motor de IA disponível: ${(e as Error).message}`);
    console.log("suba o llama.cpp em 127.0.0.1:9931 ou exporte GITHUB_TOKEN.\n");
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: `${IDENTITY.short}> `,
  });

  const history: ChatMessage[] = [
    { role: "system", content: SYSTEM_PROMPT },
  ];

  rl.prompt();
  rl.on("line", async (line) => {
    const input = line.trim();
    if (!input) { rl.prompt(); return; }

    if (input === "/quit" || input === "/exit") {
      rl.close();
      return;
    }
    if (input === "/help") {
      console.log("/help — esta ajuda\n/quit — sair\n/engines — status dos provedores\n/variant — variante atual\n/clear — limpa histórico\n/run \"meta\" — assume o projeto com esta meta\n");
      rl.prompt();
      return;
    }
    if (input === "/engines") {
      const { providerStatuses } = await import("../core/providers.js");
      for (const s of await providerStatuses()) {
        console.log(`  ${s.available ? "✓" : "✗"} ${s.label}${s.reason ? ` — ${s.reason}` : ""}`);
      }
      rl.prompt();
      return;
    }
    if (input === "/variant") {
      console.log(`  variante: ${IDENTITY.variant} (${IDENTITY.appId})`);
      rl.prompt();
      return;
    }
    if (input === "/clear") {
      history.length = 1;
      console.log("histórico limpo.");
      rl.prompt();
      return;
    }

    const runMatch = input.match(/^\/run\s+"([^"]+)"(?:\s+(.+))?$/);
    if (runMatch) {
      const goal = runMatch[1]!;
      const root = runMatch[2] ?? process.cwd();
      console.log(`\n→ assumindo projeto: ${redact(goal)} em ${root}\n`);
      if (!engine) {
        console.log("sem motor de IA para executar.\n");
      } else {
        try {
          const cli = await import("../cli.js");
          // executa o fluxo run com autorização implícita no modo interativo
          await cli.runCmd([goal, root, "--authorize", "--apply", "--ai"]);
        } catch (e) {
          console.log(`erro ao executar /run: ${(e as Error).message}`);
        }
      }
      console.log("");
      rl.prompt();
      return;
    }

    if (!engine) {
      console.log("sem motor de IA. configure GITHUB_TOKEN ou suba o llama.cpp.\n");
      rl.prompt();
      return;
    }

    history.push({ role: "user", content: input });
    process.stdout.write(`${IDENTITY.short} `);
    try {
      const response = await engine.generate(history, { maxTokens: 4000, temperature: 0.5 });
      console.log(redact(response));
      history.push({ role: "assistant", content: response });
    } catch (e) {
      console.log(`erro do motor: ${(e as Error).message}`);
    }
    console.log("");
    rl.prompt();
  });

  rl.on("close", () => {
    console.log(`\naté mais! (${IDENTITY.name})\n`);
    process.exit(0);
  });
}
