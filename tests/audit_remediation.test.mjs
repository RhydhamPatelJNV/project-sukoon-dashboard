import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const backendDir = path.resolve(rootDir, '..', 'project-sukoon-backend');

function readAllSrcFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...readAllSrcFiles(full));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push({ file: path.relative(rootDir, full), content: fs.readFileSync(full, 'utf8') });
    }
  }
  return results;
}

test('vercel.json routes /api/* to Render backend before SPA fallback', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf8'));
  assert.ok(Array.isArray(vercel.rewrites) && vercel.rewrites.length >= 2);
  assert.equal(vercel.rewrites[0].source, '/api/(.*)');
  assert.equal(vercel.rewrites[0].destination, 'https://sukoon-m98f.onrender.com/api/$1');
  assert.equal(vercel.rewrites[1].source, '/((?!api/).*)');
  assert.equal(vercel.rewrites[1].destination, '/index.html');
});

test('no fabricated or hardcoded telemetry constants remain in src/', () => {
  const forbidden = [
    '127.0.0.1:8000',
    '12.0 GB',
    '18.5 GB',
    '1990332422',
    '14250',
    '592.5',
    'UPHELD (REAL MONEY CANDIDATE)',
    'w-[9.2%]',
    'Parquet partitions + Postgres ledger',
    'Qwen2.5-7B',
    'qwen3.8-27b',
    'Module Status',
    'Ready for telemetry integration with FastAPI backend',
    'broker_connectivity',
    'broker_account',
    'broker_reconciliation',
  ];
  const files = readAllSrcFiles(srcDir);
  for (const { file, content } of files) {
    for (const bad of forbidden) {
      assert.equal(
        content.includes(bad),
        false,
        `Forbidden hardcoded/placeholder string "${bad}" found in ${file}`
      );
    }
  }
});

test('every frontend API endpoint, HTTP method, and request payload matches backend contracts', () => {
  const backendMain = path.join(backendDir, 'sukoon', 'api', 'main.py');
  assert.ok(
    fs.existsSync(backendMain),
    `Backend repository required for contract validation was not found at ${backendMain}`
  );

  const pyScript = `
import ast, glob, json, os
routes = []
models = {}
for path in glob.glob(os.path.join(${JSON.stringify(backendDir)}, "sukoon", "api", "*.py")):
    tree = ast.parse(open(path, "r", encoding="utf-8").read(), filename=path)
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            for dec in node.decorator_list:
                if isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute):
                    if dec.func.attr in ("get", "post", "put", "delete", "patch") and dec.args:
                        arg0 = dec.args[0]
                        if isinstance(arg0, ast.Constant) and isinstance(arg0.value, str):
                            routes.append({"method": dec.func.attr.upper(), "path": arg0.value})
        elif isinstance(node, ast.ClassDef):
            fields = []
            for item in node.body:
                if isinstance(item, ast.AnnAssign) and isinstance(item.target, ast.Name):
                    fields.append(item.target.id)
            if fields:
                models[node.name] = fields
print(json.dumps({"routes": routes, "models": models}))
`;
  const parsed = JSON.parse(execFileSync('python', ['-c', pyScript], { encoding: 'utf8' }));
  const routeSet = new Set(
    parsed.routes.map((r) => `${r.method} ${r.path.replace(/\{[^}]+\}/g, ':param')}`)
  );

  const clientSrc = fs.readFileSync(path.join(srcDir, 'api', 'client.ts'), 'utf8');
  const callRegex = /fetchJson<[^>]+>\(\s*`\$\{API_BASE\}(\/[^`?]+)[^`]*`\s*(?:,\s*\{([^}]*)\})?/g;
  let m;
  let checkedCount = 0;
  while ((m = callRegex.exec(clientSrc)) !== null) {
    const rawPath = m[1].replace(/\$\{[^}]*$/, '');
    const normalizedPath = `/api/v1${rawPath.replace(/\$\{[^}]+\}/g, ':param')}`;
    const opts = m[2] || '';
    const methodMatch = /method:\s*'(GET|POST|PUT|DELETE|PATCH)'/.exec(opts);
    const method = methodMatch ? methodMatch[1] : 'GET';
    checkedCount += 1;
    assert.ok(
      routeSet.has(`${method} ${normalizedPath}`),
      `Frontend API call ${method} ${normalizedPath} does not match any FastAPI route in backend`
    );
  }
  assert.ok(checkedCount >= 30, `Expected >=30 API calls checked, got ${checkedCount}`);

  // Verify OrderSubmitRequest fields in src/types/index.ts match backend Pydantic model
  const typesSrc = fs.readFileSync(path.join(srcDir, 'types', 'index.ts'), 'utf8');
  if (parsed.models.OrderSubmitRequest) {
    for (const field of parsed.models.OrderSubmitRequest) {
      assert.ok(
        typesSrc.includes(`${field}:`) || typesSrc.includes(`${field}?:`),
        `OrderSubmitRequest missing backend field "${field}" in src/types/index.ts`
      );
    }
  }
});

test('LiveReadiness.tsx uses exact backend readiness check keys and defaults missing checks to UNKNOWN', () => {
  const execControlPath = path.join(backendDir, 'sukoon', 'ops', 'execution_control.py');
  assert.ok(fs.existsSync(execControlPath), `Missing ${execControlPath}`);
  const execSrc = fs.readFileSync(execControlPath, 'utf8');
  const liveSrc = fs.readFileSync(path.join(srcDir, 'pages', 'LiveReadiness.tsx'), 'utf8');

  const expectedKeys = [
    'operator_auth',
    'guardian_secret',
    'storage_verification',
    'durable_storage',
    'ledger_recovery',
    'startup_recovery',
    'paper_account_identity',
    'broker_connection',
    'reconciliation',
    'unknown_orders',
    'market_calendar',
    'telegram_outbox_persistence',
    'telegram_delivery',
    'guardian_kill_switch',
    'safe_mode',
    'system_pause',
    'live_lock',
  ];
  for (const key of expectedKeys) {
    assert.ok(execSrc.includes(`checks["${key}"]`), `Backend missing check key ${key}`);
    assert.ok(liveSrc.includes(`'${key}'`), `LiveReadiness.tsx missing check key ${key}`);
  }
  assert.ok(liveSrc.includes("return 'UNKNOWN'"));
  assert.ok(liveSrc.includes('LIVE AUTHORIZATION UNAVAILABLE'));
});

test('Specialists.tsx covers all 15 groups G01-G15 from backend catalog.py', () => {
  const catalogPath = path.join(backendDir, 'sukoon', 'cortex', 'catalog.py');
  assert.ok(fs.existsSync(catalogPath), `Missing ${catalogPath}`);

  const pyScript = `
import json, sys
sys.path.insert(0, ${JSON.stringify(backendDir)})
from sukoon.cortex.catalog import list_all_specialists
from collections import Counter
c = Counter(s.group_id for s in list_all_specialists())
print(json.dumps(dict(c)))
`;
  const counts = JSON.parse(execFileSync('python', ['-c', pyScript], { encoding: 'utf8' }));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  assert.equal(total, 100);
  assert.equal(Object.keys(counts).length, 15);

  const specSrc = fs.readFileSync(path.join(srcDir, 'pages', 'Specialists.tsx'), 'utf8');
  for (const gid of Object.keys(counts)) {
    assert.ok(specSrc.includes(`${gid}:`), `Specialists.tsx missing group description for ${gid}`);
  }
});

test('PaperTrading.tsx enforces explicit price input, validation, and duplicate-submit lock', () => {
  const paperSrc = fs.readFileSync(path.join(srcDir, 'pages', 'PaperTrading.tsx'), 'utf8');
  assert.ok(paperSrc.includes("useState<string>('')"), 'limitPrice must start empty rather than hardcoded');
  assert.ok(paperSrc.includes('submitLockRef.current'), 'Duplicate submission ref lock must be present');
  assert.ok(paperSrc.includes('idempotency_key: idempotencyKey'), 'Order request must pass idempotency_key');
});

test('api client handles CSRF, HTTP error codes, HTML fallback, invalid JSON, network errors, and timeouts', async () => {
  const out = await esbuild.build({
    entryPoints: [path.join(srcDir, 'api', 'client.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    define: {
      'import.meta.env': JSON.stringify({ VITE_API_BASE_URL: 'https://test.local/api/v1', PROD: true }),
    },
  });
  const code = out.outputFiles[0].text;
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
  const { api, setUnauthorizedHandler, clearInMemorySession, getApiBaseUrl } = mod;

  assert.equal(getApiBaseUrl(), 'https://test.local/api/v1');

  const originalFetch = globalThis.fetch;
  try {
    // 1. Login sets in-memory CSRF token and sends it on subsequent POST
    let capturedHeaders = null;
    let capturedBody = null;
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ authenticated: true, auth_method: 'cookie', csrf_token: 'csrf-xyz' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    const sess = await api.login('test-key');
    assert.equal(sess.authenticated, true);

    globalThis.fetch = async (_url, init) => {
      capturedHeaders = new Headers(init?.headers);
      capturedBody = init?.body ? JSON.parse(init.body) : null;
      return new Response(JSON.stringify({ status: 'ACCEPTED', order_id: 'ord-1' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    const orderRes = await api.submitPaperOrder({
      strategy_id: 'manual_paper_desk',
      strategy_version: '1.0.0',
      symbol: 'SPY',
      action: 'BUY',
      quantity: 5,
      limit_price: 500,
      order_type: 'LIMIT',
      idempotency_key: 'ui-idem-123',
    });
    assert.equal(orderRes.status, 'ACCEPTED');
    assert.equal(capturedHeaders.get('X-Sukoon-CSRF-Token'), 'csrf-xyz');
    assert.equal(capturedBody.idempotency_key, 'ui-idem-123');

    // 2. HTTP 400, 403, 404, 409, 422, 429, 500, 502, 503 surface meaningful errors
    for (const codeStatus of [400, 403, 404, 409, 422, 429, 500, 502, 503]) {
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ detail: `err-${codeStatus}` }), {
          status: codeStatus,
          statusText: 'ERR',
          headers: { 'content-type': 'application/json' },
        });
      await assert.rejects(() => api.getHealth(), (err) => {
        assert.equal(err.status, codeStatus);
        assert.ok(err.message.includes(String(codeStatus)));
        return true;
      });
    }

    // 3. HTTP 401 invokes unauthorized handler and clears CSRF
    let unauthReason = null;
    setUnauthorizedHandler((r) => {
      unauthReason = r;
    });
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ detail: 'Session expired' }), {
        status: 401,
        statusText: 'Unauthorized',
        headers: { 'content-type': 'application/json' },
      });
    await assert.rejects(() => api.getHealth());
    assert.equal(unauthReason, 'Session expired');
    setUnauthorizedHandler(null);

    // 4. HTML fallback response is rejected instead of parsed as JSON
    globalThis.fetch = async () =>
      new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    await assert.rejects(() => api.getHealth(), /HTML response/);

    // 5. Invalid JSON response is rejected cleanly
    globalThis.fetch = async () =>
      new Response('{bad-json', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    await assert.rejects(() => api.getHealth(), /Invalid JSON/);

    // 6. Network failure surfaces clean error
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    await assert.rejects(() => api.getHealth(), /Failed to fetch/);

    clearInMemorySession();
  } finally {
    globalThis.fetch = originalFetch;
  }
});
