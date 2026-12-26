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
const contractPath = path.join(__dirname, 'backend_contract.json');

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
    'SUKOON_GUARDIAN_SECRET_KEY',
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

test('every frontend API endpoint, HTTP method, and request payload matches backend contract', () => {
  assert.ok(fs.existsSync(contractPath), `Missing versioned backend contract artifact at ${contractPath}`);
  const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'));

  // Cross-validate against live sibling backend checkout when present
  const backendMain = path.join(backendDir, 'sukoon', 'api', 'main.py');
  let activeRoutes = contract.routes;
  let activeModels = contract.models;
  if (fs.existsSync(backendMain)) {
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
    const live = JSON.parse(execFileSync('python', ['-c', pyScript], { encoding: 'utf8' }));
    activeRoutes = live.routes;
    activeModels = live.models;
  }

  const routeSet = new Set(
    activeRoutes.map((r) => `${r.method} ${r.path.replace(/\{[^}]+\}/g, ':param')}`)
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
      `Frontend API call ${method} ${normalizedPath} does not match any FastAPI route`
    );
  }
  assert.ok(checkedCount >= 30, `Expected >=30 API calls checked, got ${checkedCount}`);

  const typesSrc = fs.readFileSync(path.join(srcDir, 'types', 'index.ts'), 'utf8');
  for (const field of activeModels.OrderSubmitRequest || []) {
    assert.ok(
      typesSrc.includes(`${field}:`) || typesSrc.includes(`${field}?:`),
      `OrderSubmitRequest missing backend field "${field}"`
    );
  }
});

test('LiveReadiness.tsx uses exact backend readiness keys, handles local/live states, and keeps live locked', () => {
  const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
  const liveSrc = fs.readFileSync(path.join(srcDir, 'pages', 'LiveReadiness.tsx'), 'utf8');
  for (const key of contract.readiness_keys) {
    assert.ok(liveSrc.includes(`'${key}'`), `LiveReadiness.tsx missing check key ${key}`);
  }
  assert.ok(liveSrc.includes('LIVE LOCKED — EXPLICIT ACTIVATION NOT IMPLEMENTED'));
  assert.ok(liveSrc.includes("readiness.deployment_classification === 'DEPLOYED_PAPER'"));
  assert.ok(liveSrc.includes("readiness.environment.toUpperCase() === 'PAPER'"));
  for (const state of ['LOCAL_SQLITE', 'LOCAL_OPTIONAL', 'OFFLINE_SIM', 'DEMO_EPHEMERAL', 'PAUSED_IGNORED', 'STALE', 'ACTIVE', 'ENGAGED', 'LOCKED']) {
    assert.ok(liveSrc.includes(`'${state}'`), `LiveReadiness.tsx missing explicit interpretation for ${state}`);
  }
});

test('Evolution.tsx verdict logic never treats COMPLETED + CRITIC=CHALLENGE or NEEDS_REVISION as PASS', () => {
  const evoSrc = fs.readFileSync(path.join(srcDir, 'pages', 'Evolution.tsx'), 'utf8');
  assert.ok(evoSrc.includes('CLEARED_FOR_PAPER'));
  assert.ok(evoSrc.includes('CONDITIONAL_PASS'));
  assert.ok(evoSrc.includes("critVerdict === 'CHALLENGE'"));
  assert.ok(evoSrc.includes("if (up === 'COMPLETED')"));
  assert.equal(
    evoSrc.includes("up === 'COMPLETED'") && evoSrc.includes("up === 'PASS' || up === 'PASSED' || up === 'APPROVED' || up === 'COMPLETED'"),
    false,
    'COMPLETED must never be grouped unconditionally with PASS'
  );
});

test('Specialists.tsx covers all 15 groups G01-G15 (100 roles)', () => {
  const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
  const counts = contract.specialist_group_counts;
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

test('api client handles CSRF, HTTP error codes, HTML fallback, invalid JSON, network errors, and paper orders', async () => {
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

    globalThis.fetch = async () =>
      new Response('<!doctype html><html><body>SPA</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    await assert.rejects(() => api.getHealth(), /HTML response/);

    globalThis.fetch = async () =>
      new Response('{bad-json', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    await assert.rejects(() => api.getHealth(), /Invalid JSON/);

    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    await assert.rejects(() => api.getHealth(), /Failed to fetch/);

    clearInMemorySession();
  } finally {
    globalThis.fetch = originalFetch;
  }
});
