# OPENXORA

**OPENXORA** — CLI + TUI de programação pesada da família **NEXORA**.  
Assume o projeto do usuário com autorização explícita, allowlist de comandos e nada simulado.

## Duas variantes, mesma família

| Variante | O que é |
|---|---|
| `normal` | openxora puro — núcleo NEXORA, branding OPENXORA. |
| `opencode` | variante de integração — detecta a instalação/config do **opencode**, herda providers/sessões quando disponíveis, branding diferenciado. |

A variante é escolhida no build/packaging (`variant.json`) ou pela variável `OPENXORA_VARIANT`.

## O que faz

- **analyze** — mapeia o projeto (arquivos, linguagens, scripts, TODOs, possíveis segredos — todos redigidos).
- **plan** — monta um plano de execução para um objetivo; com `--ai`, refina com IA (GitHub Copilot / Nemotron 3.5 Super VL Free).
- **test** — roda a suíte de testes somente com `--authorize`, via allowlist (sem shell, sem segredos no filho).
- **run** — assume o projeto: análise → plano → testes → (com `--ai --authorize --apply`) propõe e aplica edições por diff → relatório gravado em `.openxora/memory.json`. Nada é enviado ao GitHub (`githubPushed: false`).
- **chat** — TUI interativa de programação no terminal; `/run "objetivo"` dispara a automação dentro do chat.
- **variant** — mostra a variante atual.

## 🤖 Agentes da família NEXORA — escala de trabalho

13 agentes de execução (workers) + 2 agentes de supervisão.  
Você escolhe quantos agentes ativar: **quanto mais agentes, mais trabalho o openxora faz e mais resultados entrega.**

### Agentes de execução (workers)

| Agente | Escala mínima | Responsabilidade |
|---|---|---|
| `code-writer` | 1 | Escreve e altera código-fonte para atingir o objetivo. |
| `debugger` | 1 | Diagnostica falhas e propõe correções. |
| `test-runner` | 1 | Detecta e executa a suíte de testes. |
| `frontend` | 2 | Interface, componentes, estilo e experiência do usuário. |
| `backend` | 2 | APIs, servidores, rotas e lógica de negócio server-side. |
| `database` | 3 | Schema, migrações, queries e otimização de dados. |
| `devops` | 3 | CI/CD, deploy, Docker, Kubernetes e infraestrutura. |
| `security` | 4 | Auditoria, vulnerabilidades, secrets e hardening. |
| `performance` | 4 | Otimização, velocidade, bundle size e uso de recursos. |
| `docs` | 5 | README, docs, comentários de código e guias. |
| `refactor` | 5 | Limpar código, remover duplicação e melhorar manutenibilidade. |
| `api` | 5 | Integração com APIs externas, clientes HTTP e webhooks. |
| `mobile` | 6 | Aplicativos móveis, React Native, Flutter, Android/iOS. |

### Agentes de supervisão (sempre ativos com `--authorize --apply`)

| Agente | Responsabilidade |
|---|---|
| `supervisor-code` | Revisa planos e edições antes de aplicar no disco (aprova/rejeita). |
| `supervisor-security` | Audita comandos e segredos; autoriza ou bloqueia a execução. |

### Escalas de trabalho

| Escala | Workers ativos | O que entrega |
|---|---|---|
| 1 | 3 (code-writer, debugger, test-runner) | Básico: editar, depurar e testar |
| 2 | 5 (+ frontend, backend) | Full-stack: frontend + backend |
| 3 | 7 (+ database, devops) | Banco de dados + infraestrutura/CI-CD |
| 4 | 9 (+ security, performance) | Segurança + otimização |
| 5 | 12 (+ docs, refactor, api) | Documentação + refatoração + integração de API |
| 6 | 13 (+ mobile) | Tudo, incluindo mobile |

Use:

```bash
openxora agents                                          # lista todos os agentes e escalas

# escala 1 (padrão): 3 workers
openxora run-agents "adicionar endpoint de healthcheck" . --authorize --apply

# escala 4: 9 workers (inclui security e performance)
openxora run-agents "refatorar pagamentos" . --scale 4 --authorize --apply

# escala máxima: 13 workers (todos)
openxora run-agents "recriar o app móvel" . --scale 6 --authorize --apply

# escolher agentes específicos
openxora run-agents "melhorar o frontend" . --agents code-writer,frontend,docs --authorize --apply

# escolher modelo de IA
openxora run-agents "criar API" . --model nemotron-3.5-super-vl-free --scale 3 --authorize --apply
```

Os supervisores são o último filtro antes de qualquer gravação em disco; nada é aplicado sem `--authorize` + `--apply`, e nada é simulado.

## 💬 Interface estilo Gemini (Android)

O openxora para Android traz uma interface de chat moderna, estilo Gemini, com um **painel terminal integrado** que mostra exatamente o que a IA está criando em tempo real:

- **Header** com OPENXORA, família NEXORA, provedor (GitHub Copilot) e modelo (Nemotron 3.5 Super VL Free)
- **Sidebar esquerda** — lista dos agentes ativos por escala e supervisores
- **Botões rápidos E1-E6** — escolha quantos agentes ativar (quanto mais, mais trabalho e mais resultados)
- **Área principal de chat** — bolhas de conversa: usuário (azul), agentes (escuro), sistema (cinza)
- **Painel terminal (lado direito)** — toque em "Terminal da IA" para abrir um console que mostra em tempo real:
  - Qual agente está executando cada passo
  - Comandos sendo rodados
  - Aprovação dos supervisores (código + segurança)
  - Resultado final e confirmação de que nada foi enviado ao GitHub
- **Input na parte inferior** — digite seu objetivo e toque em ▶ Enviar
- **Indicador de digitação** — mostra quando os agentes estão trabalhando

Exemplo de uso na interface Android:

```
Você: adicionar endpoint de healthcheck

▶ Terminal da IA:
  ▶ Iniciando execução: "adicionar endpoint de healthcheck"
  ▶ Escala: 3 | 7 agente(s) de execução
  ▶ Provedor: GitHub Copilot | Modelo: nemotron-3.5-super-vl-free
  [code-writer] CodeWriter — analisando e executando…
  [debugger] Debugger — analisando e executando…
  [supervisor-code] Supervisor de Código — revisando edições…
  ✅ Execução concluída. githubPushed: false

✓ CodeWriter — tarefa concluída
✓ Debugger — tarefa concluída
✅ Concluído! Todas as edições foram revisadas pelos supervisores e aplicadas em disco.
```

## Provedor e modelo de IA

- **Provedor:** GitHub Copilot (exclusivo para GitHub) — exporte `GITHUB_TOKEN` ou `GH_TOKEN`.
- **Modelo padrão:** `nemotron-3.5-super-vl-free` (escolha/importe com `--model <modelo>` ou `OPENXORA_DEFAULT_MODEL`).

## Regras de segurança (mesma filosofia da NEXORA)

- Nada é executado sem `--authorize`.
- Só comandos da allowlist passam (`npm test`, `node --test`, `tsc`, `make test`, etc.).
- Sem shell: comando é tokenizado.
- O ambiente do filho não recebe tokens, senhas ou chaves.
- Segredos são redigidos antes de qualquer log, relatório ou memória.
- Nada é simulado: sem provedor de IA, o app diz isso honestamente.

## Instalar e usar

```bash
# clonar / baixar a release desejada (normal ou opencode)
tar xzf openxora-1.0.0-normal.tar.gz
cd openxora-1.0.0-normal
node dist/cli.js --help

# exemplos
node dist/cli.js status .
node dist/cli.js analyze .
node dist/cli.js plan "adicionar autenticação" . --ai
node dist/cli.js test . --authorize
node dist/cli.js run "refatorar o serviço de pagamentos" . --authorize --apply --ai
node dist/cli.js chat
```

## Desenvolver

```bash
npm install
npm run build
npm test
npm run typecheck
```

## Releases

Publicadas no GitHub: `Edrim2/openxora` — cada release traz dois artefatos:

- `openxora-1.0.0-normal.tar.gz`
- `openxora-1.0.0-opencode.tar.gz`

Cada tarball contém `dist/`, `variant.json`, `README.md` e `LICENSE`, pronto para descompactar e rodar com Node 20+.

## 📱 Android

- minSdk 31 (Android 12+)
- Arquitetura: arm64-v8a
- Build via Capacitor + Gradle no GitHub Actions
- `android:hardwareAccelerated="true"` para evitar tela branca no WebView
- Scroll defensivo com try-catch no chat e terminal
- Sem animações CSS pesadas que travam o WebView do Android

> Se a tela ficar branca ao digitar, feche o app completamente e reabra. O ícone custom está em `src/assets/openxora-icon.svg` (SVG) — para gerar o PNG do launcher, converta o SVG ou use Android Studio → Image Asset Studio.

## Identidade

- Nome: OPENXORA
- Família: NEXORA
- Versão: 1.0.0
- Licença: MIT

OPENXORA: programação pesada, no seu terminal, do seu jeito.
