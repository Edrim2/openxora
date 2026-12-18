/**
 * Allowlist de comandos — sem autorização nada roda; sem allowlist nada passa.
 *
 * Regras (mesma filosofia da NEXORA):
 *  - Nada é executado sem --authorize.
 *  - Só comandos de teste/build/check da allowlist passam.
 *  - Sem shell: o comando é tokenizado (array de argumentos).
 *  - O ambiente do filho não herda segredos.
 */
import { spawn } from "node:child_process";
import type { CommandResult } from "./types.js";

/** Prefixos permitidos (token 0 + token 1 quando aplicável). */
const ALLOWED: Array<{ cmd: string; sub?: RegExp }> = [
  { cmd: "npm", sub: /^(test|run test|run build|run check|run lint|run typecheck)/ },
  { cmd: "npx", sub: /^(tsc|vitest|jest|eslint|prettier --check)/ },
  { cmd: "node", sub: /^--test\b/ },
  { cmd: "pnpm", sub: /^(test|run test|run build|run check)/ },
  { cmd: "yarn", sub: /^(test|build|check|lint)/ },
  { cmd: "make", sub: /^(test|check|lint|build)/ },
  { cmd: "cargo", sub: /^(test|check|clippy|build)/ },
  { cmd: "go", sub: /^(test|vet|build)/ },
  { cmd: "pytest", sub: undefined },
  { cmd: "python", sub: /^-m (unittest|pytest)\b/ },
];

export function isAllowed(argv: string[]): boolean {
  if (argv.length === 0) return false;
  const head = argv[0]!;
  const entry = ALLOWED.find((a) => a.cmd === head);
  if (!entry) return false;
  if (!entry.sub) return true;
  const rest = argv.slice(1).join(" ");
  return entry.sub.test(rest);
}

/** Ambiente mínimo para o processo filho: sem tokens, senhas ou chaves. */
function cleanEnv(): NodeJS.ProcessEnv {
  const keep = ["PATH", "HOME", "LANG", "LC_ALL", "NODE_ENV", "TMPDIR", "ComSpec", "SystemRoot", "PATHEXT"];
  const env: NodeJS.ProcessEnv = {};
  for (const k of keep) {
    const v = process.env[k];
    if (v !== undefined) env[k] = v;
  }
  env.OPENXORA_CHILD = "1";
  return env;
}

export interface RunOptions {
  cwd: string;
  authorized: boolean;
  timeoutMs?: number;
  maxOutput?: number;
}

/**
 * Executa um comando já tokenizado. Sem autorização, registra o pulo e não
 * executa nada. Se não passar na allowlist, também não executa.
 */
export async function runCommand(argv: string[], opts: RunOptions): Promise<CommandResult> {
  const command = argv.join(" ");
  const started = Date.now();

  if (!opts.authorized) {
    return {
      command: argv,
      exitCode: 0,
      stdout: "",
      stderr: "",
      durationMs: 0,
      skipped: true,
      skipReason: "não autorizado (sem --authorize)",
    };
  }
  if (!isAllowed(argv)) {
    return {
      command: argv,
      exitCode: 0,
      stdout: "",
      stderr: "",
      durationMs: 0,
      skipped: true,
      skipReason: `fora da allowlist: ${command}`,
    };
  }

  const timeout = opts.timeoutMs ?? 120_000;
  const maxOut = opts.maxOutput ?? 64_000;

  return await new Promise<CommandResult>((resolve) => {
    const child = spawn(argv[0]!, argv.slice(1), {
      cwd: opts.cwd,
      env: cleanEnv(),
      shell: false,
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeout);

    child.stdout?.on("data", (d: Buffer) => {
      if (stdout.length < maxOut) stdout += d.toString("utf8");
    });
    child.stderr?.on("data", (d: Buffer) => {
      if (stderr.length < maxOut) stderr += d.toString("utf8");
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        command: argv,
        exitCode: 127,
        stdout,
        stderr: stderr + String(err.message),
        durationMs: Date.now() - started,
      });
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({
        command: argv,
        exitCode: timedOut ? 124 : (code ?? 1),
        stdout,
        stderr: timedOut ? stderr + "\n[timeout]" : stderr,
        durationMs: Date.now() - started,
      });
    });
  });
}
