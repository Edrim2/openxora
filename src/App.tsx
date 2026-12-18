import { useState, useEffect, useRef } from "react";
import "./App.css";

type Mensagem = {
  id: string;
  texto: string;
  tipo: "usuario" | "ia" | "agente" | "sistema" | "erro";
  agente?: string;
  tempo: string;
};

export default function App() {
  const [escala, setEscala] = useState(3);
  const [token, setToken] = useState(localStorage.getItem("ox_token") ?? "");
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    {
      id: "1",
      texto: "Olá! Teste de envio de mensagem. Digite algo e aperte ▶.",
      tipo: "sistema",
      tempo: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const [input, setInput] = useState("");
  const [enviando, setEnviando] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const rolar = useCallback((ref: HTMLDivElement | null) => {
    try { if (ref) ref.scrollTop = ref.scrollHeight; } catch {}
  }, []);

  useEffect(() => { if (chatEndRef.current) chatEndRef.current.scrollTop = chatEndRef.current.scrollHeight; }, []);
  useEffect(() => { if (terminalEndRef) terminalEndRef.scrollTop = terminalEndRef.scrollHeight; }, []);

  // STATE DIRETO - sem useCallback complexo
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

  const executar = () => {
    console.log("[TESTE] executar clicado!", { inputLength: input.length });
    const texto = input.trim();
    if (!texto) {
      console.log("[TESTE] Texto vazio, não faz nada");
      return;
    }
    console.log("[TESTE] Vai adicionar mensagem:", texto.substring(0, 20));
    setInput("");  // Limpa primeiro
    adicionarMensagem(texto, "usuario", undefined);
    console.log("[TESTE] Mensagem adicionada ao state, total de mensagens:", mensagens.length);
    setEnviando(true);
  };

  return (
    <div className="ox-app">
      <header className="ox-header">
        <div className="ox-logo">OX</div>
        <div className="ox-brand">OPENXORA Teste</div>
      </header>

      <div className="ox-layout">
        <main className="ox-main">
          <div className="ox-chat" style={{ height: "300px", overflowY: "auto" }}>
            {mensagens.map((m) => (
              <div key={m.id} style={{ padding: "8px", margin: "4px 0", borderRadius: "8px", background: "#1e293b" }}>
                <div style={{ fontSize: 10, color: "#64748b", marginBottom: "4px" }}>{m.tempo}</div>
                <div style={{ color: "#f8fafc" }}>{m.texto}</div>
              </div>
            ))}
          </div>

          <div style={{ padding: "16px", borderTop: "1px solid #334155", background: "#0f172a" }}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Digite algo e aperte ▶"
              style={{ width: "100%", padding: "8px", fontSize: "14px", background: "#0f172a", color: "#f8fafc", border: "1px solid #334155", borderRadius: "6px", minHeight: "44px" }}
            />
            <button
              onClick={executar}
              style={{ padding: "8px 16px", background: "#3b82f6", color: "#fff", border: "none", borderRadius: "6px", fontSize: "14px", cursor: "pointer", marginLeft: "8px" }}
            >
              ▶ Enviar
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}