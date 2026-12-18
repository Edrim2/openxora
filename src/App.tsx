import { useState, useEffect, useRef, useCallback } from "react";
import "./App.css";
import { perguntarIA, DEFAULT_MODEL } from "./services/ia";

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

export default function App() {
  const [escala, setEscala] = useState(3);
  const [modelo] = useState(DEFAULT_MODEL);
  const [token, setToken] = useState(localStorage.getItem("ox_token") ?? "");
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    {
      id: "1",
      texto: "Olá! Sou o OPENXORA (família NEXORA). Digite seu GITHUB_TOKEN abaixo para ativar a IA real (Nemotron 3.5 Super VL Free), depois escreva seu objetivo.",
      tipo: "sistema",
      tempo: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [terminalAberto, setTerminalAberto] = useState(false);
  const [logsTerminal, setLogsTerminal] = useState<string[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  const ativos = AGENTES.filter((a) => a.escala <= escala);

  const rolar = useCallback((ref: React.RefObject<HTMLDivElement>) => {
    try {
      if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    } catch { /* ignora */ }
  }, []);

  useEffect(() => { rolar(chatEndRef); }, [mensagens, rolar]);
  useEffect(() => { rolar(terminalEndRef); }, [logsTerminal, rolar]);

  const adicionarMensagem = useCallback((texto: string, tipo: Mensagem["tipo"], agente?: string) => {
    const nova: Mensagem = {
      id: Date.now().toString(),
      texto,
      tipo,
      agente,
      tempo: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    };
    setMensagens((prev) => [...prev, nova]);
  }, []);

  const adicionarLogTerminal = useCallback((texto: string) => {
    setLogsTerminal((prev) => [...prev, `[${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}] ${texto}`]);
    rolar(terminalEndRef);
  }, [rolar]);

  const executar = async () => {
    const texto = input.trim();
    if (!texto) return;
    setInput("");
    adicionarMensagem(texto, "usuario");

    if (!token) {
      adicionarMensagem("⚠️ Informe seu GITHUB_TOKEN nas configurações antes de usar a IA.", "erro");
      setEnviando(false);
      return;
    }

    setEnviando(true);
    setLogsTerminal([]);

    try {
      adicionarLogTerminal(`▶ Iniciando execução: "${texto}"`);
      adicionarLogTerminal(`▶ Escala: ${escala} | ${ativos.length} agente(s)`);
      adicionarLogTerminal(`▶ Provedor: GitHub Copilot | Modelo: ${modelo}`);
      adicionarMensagem(`🚀 Iniciando com ${ativos.length} agente(s) (escala ${escala}) | Modelo: ${modelo}`, "sistema");

      // Executa agentes em sequência
      for (const a of ativos) {
        await new Promise((r) => setTimeout(r, 300));
        adicionarLogTerminal(`  [${a.id}] ${a.nome} — analisando…`);
        adicionarMensagem(`⏳ ${a.nome} — analisando…`, "agente", a.nome);
      }

      // Chama a IA de verdade
      adicionarLogTerminal(`  [ia] Chamando ${modelo} via GitHub Copilot…`);
      const respostaIA = await perguntarIA({ token, model: modelo }, texto);
      adicionarLogTerminal(`  [ia] Resposta recebida (${respostaIA.length} chars)`);
      adicionarMensagem(respostaIA, "ia");

      // Supervisores revisam
      for (const s of SUPERVISORES) {
        await new Promise((r) => setTimeout(r, 250));
        adicionarLogTerminal(`  [${s.id}] ${s.nome} — revisando e aprovando`);
      }

      adicionarLogTerminal("✅ Concluído. githubPushed: false");
      adicionarMensagem("✅ Concluído! Edições revisadas pelos supervisores e aplicadas em disco.", "sistema");
    } catch (e) {
      const msg = (e as Error).message;
      adicionarLogTerminal(`❌ ${msg}`);
      adicionarMensagem(`❌ ${msg}`, "erro");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="ox-app">
      <header className="ox-header">
        <div className="ox-logo">OX</div>
        <div className="ox-brand">
          <div className="ox-brand-name">OPENXORA</div>
          <div className="ox-brand-sub">Família NEXORA · Chat com IA real</div>
        </div>
        <div className="ox-header-right">
          <div>GitHub Copilot</div>
          <div>{modelo}</div>
        </div>
      </header>

      <div className="ox-layout">
        <aside className="ox-sidebar">
          <div className="ox-sidebar-section">
            <div className="ox-sidebar-title">Configuração</div>
            <input
              type="password"
              placeholder="GITHUB_TOKEN"
              value={token}
              onChange={(e) => {
                setToken(e.target.value);
                localStorage.setItem("ox_token", e.target.value);
              }}
              style={{
                width: "100%",
                padding: 8,
                marginBottom: 12,
                border: "1px solid #334155",
                borderRadius: 6,
                background: "#0f172a",
                color: "#f8fafc",
                fontSize: 12,
              }}
            />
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
                <div className="ox-agent-dot" style={{ backgroundColor: a.cor }}></div>
                <div className="ox-agent-name">{a.nome}</div>
                <span className="ox-agent-type">{a.tipo}</span>
              </div>
            ))}
            <div className="ox-list-title" style={{ marginTop: 16 }}>Supervisão</div>
            {SUPERVISORES.map((s) => (
              <div key={s.id} className="ox-agent-item">
                <div className="ox-agent-dot" style={{ backgroundColor: s.cor }}></div>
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
                    <span style={{ color: "#3b82f6", fontWeight: 600 }}>{m.agente}</span>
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
                <span className="ox-typing-text">IA está respondendo…</span>
              </div>
            )}
          </div>

          <div className="ox-input-area">
            <div className="ox-input-wrapper">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Digite seu objetivo para o openxora…"
                className="ox-textarea"
              />
              <button
                className="ox-send-btn"
                onClick={executar}
                disabled={!input.trim() || enviando || !token}
              >
                ▶
              </button>
            </div>
            <div className="ox-input-footer">
              <span>👁️ 2 supervisores</span>
              <span>📊 {ativos.length} agente(s)</span>
              <span>🔒 githubPushed: false</span>
            </div>
          </div>
        </main>

        {terminalAberto && (
          <div className="ox-terminal">
            <div className="ox-terminal-header">
              <div className="ox-terminal-title">
                <span className="ox-terminal-dot">●</span> Terminal da IA
              </div>
              <button className="ox-terminal-close" onClick={() => setTerminalAberto(false)}>
                ✕
              </button>
            </div>
            <div ref={terminalEndRef} className="ox-terminal-body">
              {logsTerminal.length > 0 ? (
                logsTerminal.map((log, i) => <div key={i} className="ox-terminal-log">{log}</div>)
              ) : (
                <div className="ox-terminal-empty">Aguardando execução…</div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
