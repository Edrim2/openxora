/**
 * OPENXORA — identidade da variante.
 *
 * Duas variantes da mesma família:
 *   - "normal"  : openxora puro (núcleo NEXORA, branding OPENXORA)
 *   - "opencode": variante de integração — detecta a instalação/opencode e
 *                 herda providers/sessões quando disponíveis, branding diferenciado.
 *
 * A variante é resolvida por, nesta ordem:
 *   1. variável de ambiente OPENXORA_VARIANT
 *   2. arquivo variant.json ao lado do dist/ (gerado no build/packaging)
 *   3. fallback: "normal"
 */
import { readFileSync } from "node:fs";

export type Variant = "normal" | "opencode";

function resolveVariant(): Variant {
  const fromEnv = process.env.OPENXORA_VARIANT;
  if (fromEnv === "normal" || fromEnv === "opencode") return fromEnv;
  try {
    const url = new URL("../variant.json", import.meta.url);
    const raw = JSON.parse(readFileSync(url, "utf8")) as { variant?: string };
    if (raw.variant === "normal" || raw.variant === "opencode") return raw.variant;
  } catch {
    // sem variant.json: segue o padrão
  }
  return "normal";
}

export const VARIANT: Variant = resolveVariant();

export const IDENTITY = {
  name: "OPENXORA",
  short: "ox",
  family: "NEXORA",
  version: "1.0.0",
  variant: VARIANT,
  tagline:
    VARIANT === "opencode"
      ? "OPENXORA · edição opencode — programação pesada com integração opencode"
      : "OPENXORA — sua infraestrutura, seu projeto, seu terminal.",
  appId:
    VARIANT === "opencode" ? "br.com.edrim2.openxora.opencode" : "br.com.edrim2.openxora",
} as const;
