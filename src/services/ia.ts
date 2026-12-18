/**
 * Serviço de IA — chama o GitHub Copilot (GitHub Models) com o modelo Nemotron 3.5 Super VL Free.
 * Roda no navegador/WebView do Android.
 */
const COPILOT_BASE = "https://models.inference.ai.azure.com";
const DEFAULT_MODEL = "nemotron-3.5-super-vl-free";

export interface IAConfig {
  token: string;
  model: string;
}

export async function perguntarIA(config: IAConfig, mensagem: string): Promise<string> {
  try {
    const res = await fetch(`${COPILOT_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.token}`,
      },
      body: JSON.stringify({
        model: config.model || DEFAULT_MODEL,
        messages: [
          { role: "system", content: "Você é o OPENXORA (família NEXORA), assistente de programação pesada. Responda em português do Brasil, de forma direta e técnica." },
          { role: "user", content: mensagem },
        ],
        max_tokens: 2048,
        temperature: 0.4,
        stream: false,
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!res.ok) {
      const texto = await res.text().catch(() => "");
      throw new Error(`IA HTTP ${res.status}: ${texto.slice(0, 200)}`);
    }

    const data = await res.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("IA retornou resposta vazia");
    return content;
  } catch (e) {
    throw new Error(`Erro na IA: ${(e as Error).message}`);
  }
}

export { DEFAULT_MODEL };
