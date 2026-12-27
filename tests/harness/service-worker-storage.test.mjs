import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ORIGIN = 'https://app.mironium.com';

function loadWorker(stored = []) {
  const handlers = {};
  const kept = new Set(stored.map((path) => ORIGIN + path));
  const cache = {
    keys: async () => [...kept].map((url) => ({ url })),
    delete: async (request) => kept.delete(request.url),
    put: async (request) => { kept.add(request.url ?? request); },
    match: async () => undefined,
  };
  let type = 'image/png';
  const context = vm.createContext({
    URL, Promise, setTimeout, Request: class { constructor(request) { this.url = request.url; } },
    caches: { open: async () => cache, keys: async () => ['mirocard2-v23'], delete: async () => true },
    fetch: async () => { const resp = { ok: true, headers: new Map([['content-type', type]]), clone: () => resp }; return resp; },
    self: { addEventListener: (name, fn) => { handlers[name] = fn; }, clients: { claim: async () => {} }, skipWaiting() {} },
  });
  vm.runInContext(readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'), context);
  const request = async (path, contentType, mode = 'no-cors') => {
    type = contentType;
    let answer = null;
    handlers.fetch({ request: { url: ORIGIN + path, method: 'GET', mode }, respondWith: (p) => { answer = p; } });
    await answer;
    await new Promise((resolve) => setTimeout(resolve, 0));
    return answer !== null;
  };
  return { handlers, kept, request };
}

test('taking over drops topic ZIPs and the app page saved as favicon, keeps the offline app and photos', async () => {
  const { handlers, kept } = loadWorker(['/', '/decks/verbs_v2_v2.4.0.zip', '/decks/verbs_v2_v2.5.0.zip', '/favicon.ico', '/api/photos/a', '/fonts/n.woff2']);
  let done;
  handlers.activate({ waitUntil: (promise) => { done = promise; } });
  await done;
  assert.deepEqual([...kept].map((url) => url.slice(ORIGIN.length)), ['/', '/api/photos/a', '/fonts/n.woff2']);
});

test('topic ZIPs go straight to the network and an HTML answer is not kept as an asset', async () => {
  const { kept, request } = loadWorker();
  assert.equal(await request('/decks/verbs_v2_v2.5.0.zip?_refresh=1', 'application/zip'), false);
  await request('/missing.png', 'text/html; charset=utf-8');
  assert.equal(kept.size, 0);
  await request('/icon-192.png', 'image/png');
  await request('/', 'text/html; charset=utf-8', 'navigate');
  assert.deepEqual([...kept].sort(), [ORIGIN + '/icon-192.png', '/'].sort());
});
