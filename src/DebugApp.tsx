import { useState, useEffect, useRef, useCallback } from "react";
import "./App.css";
import { perguntarIALocalComFallback, modeloLocalDisponivel, obterInfoModeloLocal } from "./services/local-ia";

const AGENTES = [
  { id: "code-writer", nome: "CodeWriter", tipo: "worker", escala: 1, cor: "#3b82f6" },
  { id: "debugger", nome: "Debugger", tipo: "worker", escala: 1, cor: "#ef4444" },
  { id: "test-runner", nome: "TestRunner", tipo: "worker", escala: 1, cor: "#10b981" },
  { id: "frontend", nome: "Frontend", tipo: "worker", escala: 2, cor: "#8b5cf6" },
  { id: "backend", nome: "Backend", tipo: "worker", escala: 2, cor: "#f59e0b" },
  { id: "database", nome: "Banco de Dados", tipo: "worker", escala: 3, cor: "#06b6d4" },
  { id: "devops", nome: "DevOps", tipo: "worker", escala: 3, cor: "#84cc16" },
  { id: "security", nome: "Segurança", tipo: "worker", escala: 4, cor: "#ec4899" },
  { id: "performance", nome: "Performance", tipo: "worker", escala: 4, cor: "#6366f1" },
  { id: "docs", nome: "Documentação", tipo: "worker", escala: 5, cor: "#14b8a6" },
  { id: "refactor", nome: "Refatoração", tipo: "worker", escala: 5, cor: "#a855f7" },
  { id: "api", nome: "API", tipo: "worker", escala: 5, cor: "#f97316" },
  { id: "mobile", nome: "Mobile", tipo: "worker", escala: 6, cor: "#0ea5e9" },
];

const SUPERVISORES = [
  { id: "supervisor-code", nome: "Supervisor de Código", tipo: "supervisao", cor: "#374151" },
  { id: "supervisor-security", nome: "Supervisor de Segurança", tipo: "supervisao", cor: "#dc2626" },
];

type Mensagem = {
  id: string;
  texto: string;
  tipo: "usuario" | "ia" | "agente" | "sistema" | "erro";
  agente?: string;
  tempo: string;
};

export default function DebugApp() {
  const [escala, setEscala] = useState(3);
  const [token, setToken] = useState(localStorage.getItem("ox_token") ?? "");
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    {
      id: "1",
      texto:
        "Olá! Sou o OPENXORA (família NEXORA). Modelo local embutido. Teste de envio.\n\nDigite algo e aperte ▶ para ver se a mensagem vai ao chat.",
      tipo: "sistema",
      tempo: new Date().toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    },
  ]);
  const [input, setInput] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [terminalAberto, setTerminalAberto] = useState(false);
  const [logsTerminal, setLogsTerminal] = useState<string[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const clickCountRef = useRef(0);

  const ativos = AGENTES.filter((a) => a.escala <= escala);

  const rolar = useCallback((ref: React.RefObject<HTMLDivElement>) => {
    try {
      if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    } catch { /* ignora */ }
  }, []);

  useEffect(() => { rolar(chatEndRef); }, [mensagens, rolar]);
  useEffect(() => { rolar(terminalEndRef); }, [logsTerminal, rolar]);

  const adicionarMensagem = useCallback((texto: string, tipo: Mensagem["tipo"], agente?: string) => {
    console.log(`[DEBUG] adicionarMensagem: tipo=${tipo}, texto=${texto.substring(0, 30)}...`);
    const nova: Mensagem = {
      id: Date.now().toString(),
      texto,
      tipo,
      agente,
      tempo: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    };
    setMensagens((prev) => [...prev, nova]);
    // Also log to terminal
    setLogsTerminal((prev) => [...prev, `[${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}] Mensagem ${tipo} adicionada`]);
  }, []);

  const adicionarLogTerminal = useCallback((texto: string) => {
    console.log(`[DEBUG Terminal] ${texto}`);
    setLogsTerminal((prev) => [...prev, `[${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}] ${texto}`]);
    rolar(terminalEndRef);
  }, [rolar]);

  const executar = async () => {
    clickCountRef.current++;
    const currentClick = clickCountRef.current;
    console.log(`[DEBUG] executar called #${currentClick}`, { inputLength: input.length, tokenBool: !!token });

    const texto = input.trim();
    console.log(`[DEBUG] Texto após trim: "${texto}"`, { textoLength: texto.length });

    if (!texto) {
      console.log("[DEBUG] Retornando cedo: texto vazio");
      adicionarLogTerminal("⚠️ Texto está vazio ou apenas espaços");
      return;
    }

    setInput("");
    console.log("[DEBUG] setInput('' chamado)");

    adicionarMensagem(texto, "usuario");
    console.log("[DEBUG] Mensagem usuario adicionada ao state");

    setEnviando(true);
    console.log("[DEBUG] setEnviando(true)");

    setLogsTerminal([]);
    console.log("[DEBUG] setLogsTerminal([])");

    try {
      adicionarLogTerminal("▶ Iniciando processamento com modelo openxora-local-v1");
      adicionarLogTerminal(`▶ Escala: ${escala} | ${ativos.length} agente(s)`);
      adicionarLogTerminal(`▶ Modelo: openxora-local-v1 (self-hosted, instantâneo)`);
      adicionarMensagem(`🚀 Iniciando com ${ativos.length} agente(s) (escala ${escala}) | Modelo: openxora-local-v1`, "sistema");

      for (const a of ativos) {
        await new Promise((r) => setTimeout(r, 200));
        adicionarLogTerminal(`  [${a.id}] ${a.nome} — processando…`);
        adicionarMensagem(`⏳ ${a.nome} — processando…`, "agente", a.nome);
      }

      const usarToken = token && window.confirm("Tem GITHUB_TOKEN? Quer tentar modelo real ou ficar apenas local?");
      adicionarLogTerminal(`  [ia] ${usarToken ? "Tentando API real" : "Usando modelo local instantâneo"}...`);
      const respostaIA = await perguntarIALocalComFallback(texto, usarToken ? token : undefined);
      adicionarLogTerminal(`  [ia] Resposta pronta`);
      adicionarMensagem(respostaIA, "ia");

      for (const s of SUPERVISORES) {
        await new Promise((r) => setTimeout(r, 150));
        adicionarLogTerminal(`  [${s.id}] ${s.nome} — revisando (local)`);
      }

      adicionarLogTerminal("✅ Concluído.");
      adicionarMensagem("✅ Concluído! Processo finalizado. Tudo offline, sem dependências externas.", "sistema");
    } catch (e) {
      const msg = (e as Error).message;
      console.error("[DEBUG] Erro no executar:", msg);
      adicionarLogTerminal(`❌ Erro: ${msg}`);
      adicionarMensagem(`❌ Erro: ${msg}`, "erro");
    } finally {
      setEnviando(false);
      console.log("[DEBUG] setEnviando(false) no finally");
    }
  };

  return (
    <div className="ox-app">
      <header className="ox-header">
        <div className="ox-logo">OX</div>
        <div className="ox-brand">
          <div className="ox-brand-name">OPENXORA - DEBUG</div>
          <div className="ox-brand-sub">Família NEXORA · IA Self-Hosted</div>
        </div>
        <div className="ox-header-right">
          <div>Modelo: {obterInfoModeloLocal().nome}</div>
          <div style={{fontSize: 10, color: "#64748b"}}>
            {obterInfoModeloLocal().velocidade}
          </div>
        </div>
      </header>

      <div className="ox-layout">
        <aside className="ox-sidebar">
          <div className="ox-sidebar-section">
            <div className="ox-sidebar-title">Configuração</div>
            <div style={{marginBottom: 12}}>
              <label style={{fontSize: 12, color: "#cbd5e1", marginBottom: 4}}>
                Escala <span style="color:#3b82f6">{escala}</span> · {ativos.length} ativos ativos
              </label>
            </div>
            <div className="ox-escala-label">Escala {escala} · {ativos.length} ativos</div>
            <div className="ox-escala-btns">
              {[1, 2, 3, 4, 5, 6].map((e) => (
                <button
                  key={e}
                  className={`ox-escala-btn ${escala === e ? "active" : ""}`}
                  onClick={() => setEscala(e)}
                >
                  E{e}
                </button>
              ))}
            </div>
          </div>

          <div className="ox-list">
            <div className="ox-list-title">Execução</div>
            {ativos.map((a) => (
              <div key={a.id} className="ox-agent-item">
                <div className="ox-agent-dot" style={{backgroundColor: a.cor}}></div>
                <div className="ox-agent-name">{a.nome}</div>
                <span className="ox-agent-type">{a.tipo}</span>
              </div>
            ))}
            <div className="ox-list-title" style={{marginTop: 16}}>Supervisão</div>
            {SUPERVISORES.map((s) => (
              <div key={s.id} className="ox-agent-item">
                <div className="ox-agent-dot" style={{backgroundColor: s.cor}}></div>
                <div className="ox-agent-name">{s.nome}</div>
                <span className="ox-agent-type">supervisor</span>
              </div>
            ))}
          </div>

          <div className="ox-terminal-toggle">
            <button onClick={() => setTerminalAberto(!terminalAberto)}>
              {terminalAberto ? "▼" : "▲"} Terminal da IA
            </button>
          </div>
        </aside>

        <main className="ox-main">
          <div ref={chatEndRef} className="ox-chat">
            {mensagens.map((m) => (
              <div key={m.id} className={`ox-msg ${m.tipo === "usuario" ? "usuario" : ""}`}>
                {m.tipo !== "sistema" && m.agente && (
                  <div className="ox-msg-meta">
                    <span>{m.tempo}</span>
                    <span style={{color: "#3b82f6", fontWeight: 600}}>{m.agente}</span>
                  </div>
                )}
                <div className={`ox-msg-bubble ${m.tipo}`}>{m.texto}</div>
                {(m.tipo === "usuario" || m.tipo === "erro") && <div className="ox-msg-time">{m.tempo}</div>}
              </div>
            ))}

            {enviando && (
              <div className="ox-typing">
                <div className="ox-typing-dots">
                  <div className="ox-typing-dot"></div>
                  <div className="ox-typing-dot"></div>
                  <div className="ox-typing-dot"></div>
                </div>
                <span className="ox-typing-text">IA processando…</span>
              </div>
            )}
          </div>

          <div className="ox-input-area">
            <div className="ox-input-wrapper">
              <textarea
                value={input}
                onChange={(e) => {
                  const newValue = e.target.value;
                  setInput(newValue);
                  console.log(`[DEBUG] textarea onChange: "${newValue}" (length=${newValue.length)}`);
                }}
                placeholder="Digite algo e aperte ▶ para testar o envio"
                className="ox-textarea"
                style={{height: "80px"}}
              />
              <button
                className="ox-send-btn"
                onClick={executar}
                disabled={!input.trim() || enviando}
                style={{minWidth: "60px"}}
              >
                ▶ ENVIAR
              </button>
            </div>
            <div className="ox-input-footer">
              <span>🧠 Self-hosted</span>
              <span>📊 {ativos.length} agente(s)</span>
              <span>🔒 Offline & privado</span>
            </div>
          </div>
        </main>

        {terminalAberto && (
          <div className="ox-terminal">
            <div className="ox-terminal-header">
              <div className="ox-terminal-title">
                <span className="ox-terminal-dot">●</span> Terminal da IA (DEBUG)
              </div>
              <button className="ox-terminal-close" onClick={() => setTerminalAberto(false)}>
                ✕
              </button>
            </div>
            <div ref={terminalEndRef} className="ox-terminal-body">
              {logsTerminal.length > 0 ? (
                logsTerminal.map((log, i) => <div key={i} className="ox-terminal-log">{log}</div>)
              ) : (
                <div className="ox-terminal-empty">Aguardando execução… Clique ▶</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}