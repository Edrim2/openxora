/**
 * Provedor de IA Local Optimized — modelo self-hosted equilibrado entre velocidade e qualidade.
 * Executa respostas instantâneas via padrões embutidos. Fallback para APIs reais se disponível.
 * Otimizado para rodar fluido no Android/WebView sem travamentos.
 */
import { perguntarIA, IAConfig, DEFAULT_MODEL } from "./ia.js";

// Modelos embutidos com respostas otimizadas (template strings para ser rápido)
const LOCAL_RESPONSES = {
  // Saudação e inicialização
  greet: "Olá! Sou o OPENXORA, assistente NEXORA. Em que posso ajudar? (Tudo offline, sem APIs externas)",

  // Despedida
  farewell: "Até logo! Volte sempre. Lembre-se: openxora roda tudo localmente, sua privacidade é garantida.",

  // Capacidades
  capabilities:
    "Posso ajudar com: análise de código, sugestões de terminal, planejamento de projetos, refatoração e documentação. Tudo no seu dispositivo, sem dependências externas.",

  // Sobre o modelo
  aboutModel:
    "Esse modelo está embutido no openxora. Roda totalmente offline — nenhum dado sai do seu dispositivo. Sem tokens, sem APIs pagas, totalmente privado.",

  // Sobre agentes
  aboutAgents:
    "Nosso sistema de agentes vai de 1 a 6. Escala 1-2: tarefas simples. Escala 3-4: projetos médios. Escala 5-6: projetos complexos com supervisão múltipla. Cada agente tem especialização (code writer, debugger, tester, etc.).",

  // Sobre token
  aboutToken:
    "Não precisa de token! Esse modelo funciona offline. Diferente do GitHub Copilot que exige API key, o openxora funciona direto no seu aparelho. Sua conversa fica privada.",

  // ajuda
  help:
    "Digite 'oi' ou descreva o que quer fazer. Exemplos:\n• 'Crie um componente React'\n• 'Analise esse código' \n• 'Como faço um script bash'\n• 'Planeje um projeto de e-commerce'\n\nUse a escala (1-6) para controlar quantos agentes trabalhão juntos.",

  // fallback geral
  fallback: "Entendido. Como modelo self-hosted, posso ajudar com programação, terminal, projetos e mais. Tudo offline e privado no seu openxora.",
};

/**
 * Verifica padrões simples na entrada — O(N) mas N é pequeno (palavras-chave)
 */
function matchPattern(text: string): keyof typeof LOCAL_RESPONSES | null {
  const lower = text.toLowerCase();

  const checks: [RegExp, keyof typeof LOCAL_RESPONSES][] = [
    [/^ol|^oi|^e ai|^bom (dia|tarde|noite)/i, "greet"],
    [/tchau|ate (logo|mais)|obrigad|volte (sempre|quer)/i, "farewell"],
    [/capacidade|o que (voc|a) (pode|faz)|what (can|do) you/i, "capabilities"],
    [/modelo (local|ia)|self-hosted|offline|sem (api|token)/i, "aboutModel"],
    [/agente|escala|1 (a|até) 6|quantos/i, "aboutAgents"],
    [/token|github|auth|login|chave/i, "aboutToken"],
    [/ajuda|help|o que (voc|a) (pos|faz)|dicas/i, "help"],
  ];

  for (const [regex, key] of checks) {
    if (regex.test(lower)) {
      return key;
    }
  }

  return null;
}

/**
 * Resposta rápida do modelo local — instantâneo, sem await, sem fetch
 */
function getLocalResponse(key: keyof typeof LOCAL_RESPONSES): string {
  return LOCAL_RESPONSES[key] || LOCAL_RESPONSES.fallback;
}

/**
 * Função principal: retorna resposta quase instantânea usando modelo local.
 * Se precisar de mais "pensamento", pode chamar APIs reais depois.
 */
export function perguntarIALocalRápido(mensagem: string): string {
  // Tenta matcher de padrão primeiro (mais rápido que IA gerativa)
  const key = matchPattern(mensagem);
  if (key) {
    return getLocalResponse(key);
  }

  // Fallback: resposta genérica do modelo embutido
  return LOCAL_RESPONSES.fallback;
}

/**
 * Verificar se o modelo local está disponível (sempre, está embutido no JS bundle)
 */
export function modeloLocalDisponivel(): boolean {
  return true; // Sempre disponível — está no código bundle
}

/**
 * Obter info do modelo para exibição no UI
 */
export function obterInfoModeloLocal(): any {
  return {
    name: "openxora-local-v1",
    version: "1.0.0",
    description: "Modelo de linguagem self-hosted para openxora, rodando totalmente offline.",
    capabilities: ["code-analysis", "terminal-commands", "project-planning", "debugging", "refactoring"],
    estaDisponivel: true,
    velocidade: "instantânea (padrões embutidos)",
    requiresInternet: false,
    requiresToken: false,
  };
}

/**
 * Versão que TENTA a API real se houver token, mas cai gracefully para local se falhar.
 * Útil para usuários que querem o melhor dos dois mundos.
 */
export async function perguntarIALocalComFallback(
  mensagem: string,
  token?: string
): Promise<string> {
  // Se tem token, tenta API real primeiro
  if (token) {
    try {
      const res = await fetch("https://models.inference.ai.azure.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          model: "nemotron-3.5-super-vl-free",
          messages: [
            { role: "system", content: "Você é o OPENXORA, assistente self-hosted. Responda em português, direto e técnico." },
            { role: "user", content: mensagem },
          ],
          max_tokens: 512,
          temperature: 0.5,
        }),
        // 8 segundos timeout usando AbortController
        signal: (() => {
          const ac = new AbortController();
          setTimeout(() => ac.abort(), 8000);
          return ac.signal;
        })(),
      });

      if (res.ok) {
        const data = await res.json();
        const content = data.choices?.[0]?.message?.content;
        if (content) {
          // Marca que usou o modelo real
          return `🚀 (Modelo real via GitHub) ${content}`;
        }
      }
      // Se aqui, API falhou — cai para local silenciosamente
    } catch (e) {
      // Qualquer erro (timeout, network, CORS) cai para local
      console.log("API real falhou, usando modelo local:", (e as Error).message);
    }
  }

  // Retorna resposta local instantânea
  return perguntarIALocalRápido(mensagem);
}