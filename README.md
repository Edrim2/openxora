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
- **plan** — monta um plano de execução para um objetivo; com `--ai`, refina com IA local ou GitHub Copilot.
- **test** — roda a suíte de testes somente com `--authorize`, via allowlist (sem shell, sem segredos no filho).
- **run** — assume o projeto: análise → plano → testes → (com `--ai --authorize --apply`) propõe e aplica edições por diff → relatório gravado em `.openxora/memory.json`. Nada é enviado ao GitHub (`githubPushed: false`).
- **chat** — TUI interativa de programação no terminal; `/run "objetivo"` dispara a automação dentro do chat.
- **variant** — mostra a variante atual.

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

## Identidade

- Nome: OPENXORA
- Família: NEXORA
- Versão: 1.0.0
- Licença: MIT

OPENXORA: programação pesada, no seu terminal, do seu jeito.
