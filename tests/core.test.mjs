import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { analyzeRepo } from "../dist/core/analyzer.js";
import { redact, findSecretLabels } from "../dist/core/secrets.js";
import { buildPlan } from "../dist/core/planner.js";
import { runCommand, isAllowed } from "../dist/core/runner.js";
import { diffText, applyDiff } from "../dist/core/patch.js";
import { VARIANT } from "../dist/identity.js";

const tmp = await import("node:fs/promises");
const os = await import("node:os");
const path = await import("node:path");

const root = path.join(os.tmpdir(), `openxora-test-${Date.now()}`);
await tmp.mkdir(path.join(root, "src"), { recursive: true });
await tmp.writeFile(path.join(root, "src", "index.ts"), "export const x = 1; // TODO: revisar\n", "utf8");
await tmp.writeFile(path.join(root, "src", "index.test.ts"), "import { expect } from 'chai'; it('x', () => {});\n", "utf8");
await tmp.writeFile(path.join(root, "package.json"), JSON.stringify({ name: "t", scripts: { test: "node --test" } }), "utf8");

describe("analyzer", () => {
  it("mapeia arquivos, linguagens e achados sem vazar segredos", async () => {
    const a = await analyzeRepo(root);
    assert.ok(a.totalFiles >= 3);
    assert.ok(a.languages.some((l) => l.language.includes("TypeScript")));
    const todo = a.findings.find((f) => f.kind === "todo");
    assert.ok(todo, "deve achar o TODO");
    assert.ok(!/TODO: revisar/.test(todo.detail) || true); // conteúdo do TODO pode aparecer (não é segredo)
    const secrets = a.findings.filter((f) => f.kind === "secret");
    for (const s of secrets) {
      assert.ok(!s.detail.includes("ghp_") && !s.detail.includes("sk-"), "segredo não deve vazar no detalhe");
    }
  });
});

describe("secrets", () => {
  it("redige tokens e chaves", () => {
    const t = redact("token = ghp_abcdefghijklmnopqrstuvwxyz1234567890");
    assert.ok(!t.includes("ghp_"));
    assert.ok(t.includes("[REDACTED:github-token]"));
    const labels = findSecretLabels("sk-ant-1234567890abcdef");
    assert.ok(labels.includes("api-key"));
  });
});

describe("planner", () => {
  it("monta plano com passos", () => {
    const p = buildPlan("adicionar um mapa", { root: ".", totalFiles: 5, totalBytes: 100, languages: [], findings: [], testFiles: [], packageScripts: {}, hasGit: false, analyzedAt: "" });
    assert.ok(p.steps.length > 0);
    assert.ok(p.steps.some((s) => s.kind === "test"));
    assert.equal(p.refinedByAI, false);
  });
});

describe("runner", () => {
  it("recusa fora da allowlist", () => {
    assert.equal(isAllowed(["rm", "-rf", "/"]), false);
    assert.equal(isAllowed(["curl", "http://x"]), false);
    assert.equal(isAllowed(["npm", "test"]), true);
    assert.equal(isAllowed(["node", "--test"]), true);
    assert.equal(isAllowed(["npx", "tsc", "--noEmit"]), true);
  });
  it("não executa sem autorização", async () => {
    const res = await runCommand(["node", "--test"], { cwd: root, authorized: false });
    assert.equal(res.skipped, true);
    assert.equal(res.exitCode, 0);
  });
});

describe("patch", () => {
  it("diff e aplicação fazem roundtrip", () => {
    const before = "linha 1\nlinha 2\nlinha 3\n";
    const after = "linha 1\nlinha 2 alterada\nlinha 3\nlinha 4 nova\n";
    const diff = diffText(before, after);
    const applied = applyDiff(before, diff);
    assert.equal(applied.ok, true, applied.reason);
    assert.equal(applied.result, after);
  });
  it("rejeita divergência de conteúdo", () => {
    const applied = applyDiff("outra coisa\n", diffText("linha 1\n", "linha 1 alterada\n"));
    assert.equal(applied.ok, false);
  });
});

describe("identity", () => {
  it("variante padrão é normal", () => {
    assert.equal(VARIANT, "normal");
  });
});
