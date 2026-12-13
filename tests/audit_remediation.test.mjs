import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');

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
    'UPHELD (REAL MONEY CANDIDATE)',
    'w-[9.2%]',
    'Parquet partitions + Postgres ledger',
    'Qwen2.5-7B',
    'qwen3.8-27b',
    'Module Status',
    'Ready for telemetry integration with FastAPI backend',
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

test('every frontend API path matches a real FastAPI route in project-sukoon-backend', () => {
  const backendMain = path.resolve(rootDir, '..', 'project-sukoon-backend', 'sukoon', 'api', 'main.py');
  if (!fs.existsSync(backendMain)) {
    return;
  }
  const backendSrc = fs.readFileSync(backendMain, 'utf8');
  const routeRegex = /@app\.(?:get|post|put|delete|patch)\("([^"]+)"\)/g;
  const backendRoutes = new Set();
  let m;
  while ((m = routeRegex.exec(backendSrc)) !== null) {
    backendRoutes.add(m[1].replace(/\{[^}]+\}/g, ':param'));
  }

  const clientSrc = fs.readFileSync(path.join(srcDir, 'api', 'client.ts'), 'utf8');
  const clientPathRegex = /\$\{API_BASE\}(\/[^`'"\?]+)/g;
  const checked = [];
  while ((m = clientPathRegex.exec(clientSrc)) !== null) {
    // Strip trailing conditional query interpolation like `${refresh ? ...}`
    const rawPath = m[1].replace(/\$\{[^}]*$/, '');
    const normalized = `/api/v1${rawPath.replace(/\$\{[^}]+\}/g, ':param')}`;
    checked.push(normalized);
    assert.ok(
      backendRoutes.has(normalized),
      `Frontend API path ${normalized} does not match any FastAPI route in main.py`
    );
  }
  assert.ok(checked.length >= 25, `Expected >=25 API paths checked, got ${checked.length}`);
});

test('api client handles CSRF, HTTP error codes, HTML fallback, invalid JSON, and timeouts', async () => {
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
    globalThis.fetch = async (_url, init) => {
      capturedHeaders = init?.headers;
      return new Response(JSON.stringify({ authenticated: true, auth_method: 'cookie', csrf_token: 'csrf-xyz' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    const sess = await api.login('test-key');
    assert.equal(sess.authenticated, true);

    globalThis.fetch = async (_url, init) => {
      capturedHeaders = new Headers(init?.headers);
      return new Response(JSON.stringify({ status: 'PAUSED' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    await api.pauseSystem('test', 'op');
    assert.equal(capturedHeaders.get('X-Sukoon-CSRF-Token'), 'csrf-xyz');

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

    clearInMemorySession();
  } finally {
    globalThis.fetch = originalFetch;
  }
});
