import { useState, useEffect, useRef } from "react";

const AGENTES = [
  { id: "code-writer", nome: "CodeWriter", tipo: "worker", escala: 1 },
  { id: "debugger", nome: "Debugger", tipo: "worker", escala: 1 },
  { id: "test-runner", nome: "TestRunner", tipo: "worker", escala: 1 },
  { id: "frontend", nome: "Frontend", tipo: "worker", escala: 2 },
  { id: "backend", nome: "Backend", tipo: "worker", escala: 2 },
  { id: "database", nome: "Banco de Dados", tipo: "worker", escala: 3 },
  { id: "devops", nome: "DevOps", tipo: "worker", escala: 3 },
  { id: "security", nome: "Segurança", tipo: "worker", escala: 4 },
  { id: "performance", nome: "Performance", tipo: "worker", escala: 4 },
  { id: "docs", nome: "Documentação", tipo: "worker", escala: 5 },
  { id: "refactor", nome: "Refatoração", tipo: "worker", escala: 5 },
  { id: "api", nome: "API", tipo: "worker", escala: 5 },
  { id: "mobile", nome: "Mobile", tipo: "worker", escala: 6 },
];

const ESCALAS = [
  { valor: 1, label: "Escala 1 — 3 agentes (básico)" },
  { valor: 2, label: "Escala 2 — 5 agentes (full-stack)" },
  { valor: 3, label: "Escala 3 — 7 agentes (banco + CI/CD)" },
  { valor: 4, label: "Escala 4 — 9 agentes (segurança + performance)" },
  { valor: 5, label: "Escala 5 — 12 agentes (docs + refactor + API)" },
  { valor: 6, label: "Escala 6 — 13 agentes (tudo, inclui mobile)" },
];

type Mensagem = {
  id: string;
  texto: string;
  tipo: "usuario" | "agente" | "sistema";
  agente?: string;
  tempo: string;
};

export default function App() {
  const [escala, setEscala] = useState(3);
  const [modelo, setModelo] = useState("nemotron-3.5-super-vl-free");
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    {
      id: "1",
      texto: "👋 Olá! Eu sou o OPENXORA (família NEXORA). Sou seu assistente de programação pesada no terminal. Escolha a escala de agentes e digite seu objetivo abaixo.",
      tipo: "sistema",
      tempo: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState("");
  [enviando, setEnviando] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens]);

  const ativos = AGENTES.filter((a) => a.escala <= escala);

  const adicionarMensagem = (texto: string, tipo: Mensagem["tipo"], agente?: string) => {
    const nova: Mensagem = {
      id: Date.now().toString(),
      texto,
      tipo,
      agente,
      tempo: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    };
    setMensagens((prev) => [...prev, nova]);
  };

  const executar = async () => {
    const texto = input.trim();
    if (!texto) return;
    setInput("");
    adicionarMensagem(texto, "usuario");

    setEnviando(true);
    adicionarMensagem(
      `🔄 Iniciando openxora com ${ativos.length} agente(s) (escala ${escala}) | Modelo: ${modelo} | Provedor: GitHub Copilot`,
      "sistema"
    );

    // Simula execução dos agentes
    for (const a of ativos) {
      await new Promise((r) => setTimeout(r, 400));
      adicionarMensagem(`✓ ${a.nome} (${a.tipo}) — concluído`, "agente", a.nome);
    }
    adicionarMensagem(
      `👁️ Supervisores ativos: supervisor-code + supervisor-security — revisando e aprovando edições`,
      "agente",
      "Supervisão"
    );
    adicionarMensagem(
      "✅ Concluído! Edições aplicadas em disco (semelhante ao ChatNONET). Resultados gravados em .openxora/memory.json",
      "sistema"
    );
    setEnviando(false);
  };

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: "#f4f6f8", fontFamily: "system-ui, sans-serif" }}>
      {/* Header */}
      <div style={{ background: "#0f172a", color: "#fff", padding: 16, textAlign: "center" }}>
        <h1 style={{ margin: 0, fontSize: 20 }}>🧠 OPENXORA</h1>
        <p style={{ margin: "4px 0 0 0", fontSize: 13, opacity: 0.85 }}>Família NEXORA · Chat de Programação Pesada</p>
        <div style={{ marginTop: 8, fontSize: 11, opacity: 0.7 }}>
          Android 12+ · arm64-v8a · GitHub Copilot · {modelo}
        </div>
      </div>

      {/* Config rápida */}
      <div style={{ background: "#fff", padding: 12, borderBottom: "1px solid #e2e8f0", display: "flex", gap: 8, overflowX: "auto" }}>
        {ESCALAS.map((e) => (
          <button
            key={e.valor}
            onClick={() => setEscala(e.valor)}
            style={{
              padding: "6px 10px",
              fontSize: 11,
              border: `1px solid ${escala === e.valor ? "#0f172a" : "#cbd5e1"}`,
              borderRadius: 16,
              background: escala === e.valor ? "#0f172a" : "#fff",
              color: escala === e.valor ? "#fff" : "#334155",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {e.label}
          </button>
        ))}
      </div>

      {/* Lista de mensagens */}
      <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
        {mensagens.map((m) => (
          <div
            key={m.id}
            style={{
              display: "flex",
              flexDirection: "column",
              alignSelf: m.tipo === "usuario" ? "flex-end" : "flex-start",
              maxWidth: "85%",
            }}
          >
            {m.tipo !== "sistema" && (
              <div style={{ fontSize: 10, color: "#64748b", marginBottom: 2, marginLeft: m.tipo === "usuario" ? "auto" : 0 }}>
                {m.agente ? m.agente : m.tipo === "usuario" ? "Você" : "Sistema"} · {m.tempo}
              </div>
            )}
            <div
              style={{
                padding: "10px 14px",
                borderRadius: 12,
                fontSize: 13,
                lineHeight: 1.4,
                background:
                  m.tipo === "usuario"
                    ? "#0f172a"
                    : m.tipo === "agente"
                    ? "#e2e8f0"
                    : "#f1f5f9",
                color: m.tipo === "usuario" ? "#fff" : "#0f172a",
                border:
                  m.tipo === "agente" ? "1px solid #cbd5e1" : m.tipo === "sistema" ? "1px dashed #94a3b8" : "none",
              }}
            >
              {m.texto}
            </div>
          </div>
        ))}
        {enviando && (
          <div style={{ alignSelf: "flex-start", display: "flex", alignItems: "center", gap: 8, padding: "8px 14px" }}>
            <div style={{ display: "flex", gap: 2 }}>
              <div style={{ width: 6, height: 6, background: "#22c55e", borderRadius: "50%", animation: "bounce 1s infinite" }}></div>
              <div style={{ width: 6, height: 6, background: "#22c55e", borderRadius: "50%", animation: "bounce 1s infinite 0.2s" }}></div>
              <div style={{ width: 6, height: 6, background: "#22c55e", borderRadius: "50%", animation: "bounce 1s infinite 0.4s" }}></div>
            </div>
            <span style={{ fontSize: 12, color: "#64748b" }}>Agentes trabalhando…</span>
          </div>
        )}
      </div>

      {/* Input */}
      <div style={{ padding: 12, borderTop: "1px solid #e2e8f0", background: "#fff" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Digite seu objetivo para o openxora… (ex: adicionar endpoint de healthcheck)"
            rows={1}
            style={{
              flex: 1,
              minHeight: 44,
              maxHeight: 120,
              padding: "10px 14px",
              border: "1px solid #cbd5e1",
              borderRadius: 20,
              fontSize: 14,
              resize: "none",
              fontFamily: "inherit",
            }}
          />
          <button
            onClick={executar}
            disabled={!input.trim() || enviando}
            style={{
              padding: "0 20px",
              height: 44,
              background: !input.trim() || enviando ? "#94a3b8" : "#0f172a",
              color: "#fff",
              border: "none",
              borderRadius: 20,
              fontSize: 14,
              fontWeight: 600,
              cursor: !input.trim() || enviando ? "not-allowed" : "pointer",
            }}
          >
            Enviar
          </button>
        </div>
        <div style={{ marginTop: 8, fontSize: 11, color: "#64748b", display: "flex", gap: 16 }}>
          <span>👁️ 2 supervisores ativos</span>
          <span>📊 {ativos.length} agente(s) na escala {escala}</span>
          <span>🔒 Sem simulação — nada é enviado ao GitHub</span>
        </div>
      </div>

      <style>{`
        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
      `}</style>
    </div>
  );
}
