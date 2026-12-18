/**
 * Redação de segredos — nenhum valor sensível chega a log, relatório ou IA.
 */
const PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g, label: "github-token" },
  { re: /\bsk-[A-Za-z0-9_-]{20,}\b/g, label: "api-key" },
  { re: /\bAKIA[0-9A-Z]{16}\b/g, label: "aws-access-key" },
  { re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, label: "slack-token" },
  { re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, label: "private-key" },
  { re: /\b(?:password|passwd|secret|token|api[_-]?key)\s*[:=]\s*["']?(?!\[REDACTED)[^\s"']{8,}/gi, label: "credential-assignment" },
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, label: "jwt" },
];

/** Redige segredos em um texto. Segredos viram [REDACTED:<label>]. */
export function redact(text: string): string {
  let out = text;
  for (const { re, label } of PATTERNS) {
    out = out.replace(re, `[REDACTED:${label}]`);
  }
  return out;
}

/** Procura segredos em uma linha (para o analyzer). Retorna os labels achados. */
export function findSecretLabels(line: string): string[] {
  const found = new Set<string>();
  for (const { re, label } of PATTERNS) {
    re.lastIndex = 0;
    if (re.test(line)) found.add(label);
  }
  return [...found];
}
