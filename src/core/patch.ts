/**
 * Diff utilities — criar e aplicar patches minimalistas (unified diff subset).
 * A aplicação só acontece com --authorize + --apply, e cada edição é logada.
 */

/**
 * Dif Myers simples (LCS). Retorna sequência de operações por linha,
 * cada uma sendo { kind: "equal"|"del"|"ins", lines: string[] }.
 */
function diffLines(a: string[], b: string[]): Array<{ kind: "equal" | "del" | "ins"; lines: string[] }> {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    const row = dp[i]!;
    const rowUp = dp[i - 1]!;
    for (let j = 1; j <= n; j++) {
      if (a[i - 1]! === b[j - 1]!) row[j] = (rowUp[j - 1] ?? 0) + 1;
      else row[j] = Math.max(rowUp[j] ?? 0, row[j - 1] ?? 0);
    }
  }
  const out: Array<{ kind: "equal" | "del" | "ins"; lines: string[] }> = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1]! === b[j - 1]!) {
      out.push({ kind: "equal", lines: [a[i - 1]!] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i]![j - 1]! >= dp[i - 1]![j]!)) {
      out.push({ kind: "ins", lines: [b[j - 1]!] });
      j--;
    } else if (i > 0) {
      out.push({ kind: "del", lines: [a[i - 1]!] });
      i--;
    }
  }
  out.reverse();
  return out;
}

/** Cria um unified diff simples entre dois conteúdos de arquivo. */
export function diffText(before: string, after: string): string {
  const bLines = before === "" ? [] : before.split("\n");
  const aLines = after === "" ? [] : after.split("\n");
  const seq = diffLines(bLines, aLines);
  const CTX = 3;
  const out: string[] = [];
  let i = 0;
  let bPos = 1;
  let aPos = 1;

  while (i < seq.length) {
    const item = seq[i]!;
    if (item.kind === "equal") {
      for (const l of item.lines) {
        bPos++;
        aPos++;
      }
      i++;
      continue;
    }

    const groupStart = i;
    while (i < seq.length && seq[i]!.kind !== "equal") i++;

    // Contexto antes
    const ctxBefore: string[] = [];
    let bp = bPos - 1;
    let ap = aPos - 1;
    let taken = 0;
    let gi = groupStart - 1;
    while (taken < CTX && gi >= 0 && seq[gi]!.kind === "equal") {
      const equalLines = seq[gi]!.lines;
      for (let k = equalLines.length - 1; k >= 0 && taken < CTX; k--) {
        ctxBefore.push(` ${equalLines[k]!}`);
        bp--;
        ap--;
        taken++;
      }
      gi--;
    }
    ctxBefore.reverse();

    // Grupo de mudanças
    const group: string[] = [];
    for (let k = groupStart; k < i; k++) {
      const d = seq[k]!;
      if (d.kind === "del") {
        for (const l of d.lines) {
          group.push(`-${l}`);
          bp++;
        }
      } else {
        for (const l of d.lines) {
          group.push(`+${l}`);
          ap++;
        }
      }
    }

    // Contexto depois
    const ctxAfter: string[] = [];
    taken = 0;
    gi = i;
    while (taken < CTX && gi < seq.length && seq[gi]!.kind === "equal") {
      const equalLines = seq[gi]!.lines;
      for (const l of equalLines) {
        if (taken >= CTX) break;
        ctxAfter.push(` ${l}`);
        bp++;
        ap++;
        taken++;
      }
      gi++;
    }

    const oldCount =
      ctxBefore.length +
      group.filter((l) => l.startsWith(" ") || l.startsWith("-")).length;
    const newCount =
      ctxBefore.length +
      group.filter((l) => l.startsWith(" ") || l.startsWith("+")).length;
    out.push(`@@ -${bPos - ctxBefore.length},${oldCount} +${aPos - ctxBefore.length},${newCount} @@`);
    out.push(...ctxBefore, ...group, ...ctxAfter);
    bPos = bp;
    aPos = ap;
  }

  if (out.length === 0) return "";
  return `--- a/file\n+++ b/file\n${out.join("\n")}\n`;
}

/** Aplica um unified diff simples ao conteúdo atual de um arquivo. */
export function applyDiff(content: string, diff: string): {
  result: string;
  ok: boolean;
  reason?: string;
} {
  const src = content.split("\n");
  const result: string[] = [];
  const lines = diff.split("\n");
  let srcIdx = 0;
  let sawHunk = false;
  let cursor = 0;

  while (cursor < lines.length) {
    const line = lines[cursor]!;
    if (!line.startsWith("@@")) {
      cursor++;
      continue;
    }
    sawHunk = true;
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@$/.exec(line);
    if (!m) return { result: content, ok: false, reason: `cabeçalho de hunk inválido: ${line}` };
    const oldStart = parseInt(m[1]!, 10);
    cursor++;

    // Copia trecho intacto do fonte até o início deste hunk (quando não houver
    // sobreposição com o hunk anterior; contextos compartilhados são pulados).
    const target = oldStart - 1;
    if (srcIdx < target) {
      while (srcIdx < target) result.push(src[srcIdx]!);
    }

    // Lê o corpo do hunk até o próximo @@ / --- / +++ / fim
    const body: string[] = [];
    while (cursor < lines.length) {
      const raw = lines[cursor]!;
      if (raw.startsWith("@@") || raw.startsWith("---") || raw.startsWith("+++")) break;
      if (raw === "") break;
      body.push(raw);
      cursor++;
    }

    for (const raw of body) {
      if (raw.startsWith(" ")) {
        const text = raw.slice(1);
        // Contexto: já pode estar no resultado (hunks compartilham contexto)
        // ou está na posição atual do fonte.
        if (result.length > 0 && result[result.length - 1]! === text) {
          // já consumido por hunk anterior
        } else if (src[srcIdx] !== undefined && src[srcIdx]! === text) {
          result.push(text);
          srcIdx++;
        } else {
          return {
            result: content,
            ok: false,
            reason: `contexto diverge: esperado "${text.slice(0, 60)}"`,
          };
        }
      } else if (raw.startsWith("-")) {
        const text = raw.slice(1);
        if (src[srcIdx] === undefined || src[srcIdx]! !== text) {
          return {
            result: content,
            ok: false,
            reason: `remoção diverge na linha ${oldStart}: esperado "${text.slice(0, 60)}"`,
          };
        }
        srcIdx++;
      } else if (raw.startsWith("+")) {
        result.push(raw.slice(1));
      }
    }
  }

  if (!sawHunk) return { result: content, ok: false, reason: "nenhum hunk aplicável" };

  // Anexa o restante do fonte que não foi tocado por nenhum hunk
  while (srcIdx < src.length) result.push(src[srcIdx]!);

  return { result: result.join("\n"), ok: true };
}
