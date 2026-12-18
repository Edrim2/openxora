import { useState } from "react";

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
  { id: "supervisor-code", nome: "Supervisor de Código", tipo: "supervisão", escala: 0 },
  { id: "supervisor-security", nome: "Supervisor de Segurança", tipo: "supervisão", escala: 0 },
];

export default function App() {
  const [escala, setEscala] = useState(3);
  const [log, setLog] = useState<string[]>([]);

  const ativos = AGENTES.filter((a) => a.tipo === "worker" && a.escala <= escala);

  const executar = () => {
    const mensagens = [
      `Executando openxora com ${ativos.length} agente(s) (escala ${escala})...`,
      "Provedor: GitHub Copilot | Modelo: nemotron-3.5-super-vl-free",
      ...ativos.map((a) => `✓ ${a.nome} (${a.tipo})`),
      "Supervisores ativos: supervisor-code, supervisor-security",
      "Concluído. Resultados em .openxora/memory.json",
    ];
    setLog([...log, ...mensagens]);
  };

  return (
    <div style={{ padding: 20, fontFamily: "system-ui, sans-serif", color: "#333" }}>
      <h1>🧠 OPENXORA — Android</h1>
      <p>Família NEXORA · Programação pesada no seu celular</p>

      <div style={{ margin: "20px 0", background: "#f5f5f5", padding: 15, borderRadius: 8 }}>
        <label style={{ display: "block", marginBottom: 8, fontWeight: "bold" }}>
          Escala de agentes ({ativos.length} ativos)
        </label>
        <input
          type="range"
          min={1}
          max={6}
          value={escala}
          onChange={(e) => setEscala(parseInt(e.target.value))}
          style={{ width: "100%" }}
        />
        <div style={{ marginTop: 8, fontSize: 14, color: "#666" }}>
          Quanto mais agentes, mais trabalho e mais resultados.
        </div>
      </div>

      <button
        onClick={executar}
        style={{
          padding: "12px 24px",
          background: "#0066cc",
          color: "#fff",
          border: "none",
          borderRadius: 6,
          fontSize: 16,
          cursor: "pointer",
        }}
      >
        Executar openxora
      </button>

      <div style={{ marginTop: 20 }}>
        <h3>Agentes disponíveis</h3>
        <ul style={{ maxHeight: 300, overflowY: "auto", paddingLeft: 20 }}>
          {AGENTES.map((a) => (
            <li key={a.id} style={{ margin: "6px 0", fontSize: 14 }}>
              <strong>{a.nome}</strong> — {a.tipo}{" "}
              <span style={{ color: "#666", fontSize: 12 }}>
                {a.tipo === "worker" ? `escala ${a.escala}+` : "supervisão"}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div style={{ marginTop: 20, background: "#1e1e1e", color: "#0f0", padding: 12, borderRadius: 6, fontFamily: "monospace", fontSize: 12, maxHeight: 200, overflowY: "auto" }}>
        {log.map((l, i) => (
          <div key={i} style={{ marginBottom: 4 }}>
            {l}
          </div>
        ))}
      </div>

      <div style={{ marginTop: 15, fontSize: 13, color: "#666" }}>
        Provedor: GitHub Copilot (exclusivo) · Modelo: nemotron-3.5-super-vl-free ·
        Android 12+ · arm64-v8a
      </div>
    </div>
  );
}
