// Runs the real service worker against fake browser caches: a slip here breaks
// offline mode for every web user, and nothing else would notice.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const code = readFileSync(join(__dirname, '..', 'service-worker.js'), 'utf8');
const HASH = 'e4a520b9fe552a1f87f7bf865781a355';
const INDEX = '/inkbound/index.html';
const SCRIPT = `/inkbound/_expo/static/js/web/entry-${HASH}.js`;
const ART = `/inkbound/assets/assets/art/races/elf.${HASH}.webp`;

const url = (r: string | { url: string }) => (typeof r === 'string' ? r : r.url.replace('https://x.test', ''));
const file = (body: string) => ({ ok: true, body, clone: () => file(body) });

function browser(online: (path: string) => boolean, stores = new Map<string, Map<string, unknown>>()) {
  const open = (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return { match: async (r: string) => store.get(url(r)), put: async (r: string, v: unknown) => void store.set(url(r), v) };
  };
  const caches = {
    open: async (name: string) => open(name),
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (r: string) => [...stores.values()].map((s) => s.get(url(r))).find(Boolean),
  };
  const fetched: string[] = [];
  const fetch = async (r: string) => {
    fetched.push(url(r));
    if (!online(url(r))) throw new Error('offline');
    return file(`new ${url(r)}`);
  };
  const handlers: Record<string, (e: unknown) => void> = {};
  const self = {
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
    registration: { active: undefined as unknown },
    skipWaiting: jest.fn(),
    clients: { claim: async () => undefined },
    location: { origin: 'https://x.test' },
  };
  new Function('self', 'caches', 'fetch', 'CACHE', 'URLS', 'INDEX', code)(self, caches, fetch, 'inkbound-new', [INDEX, SCRIPT, ART], INDEX);

  const fire = async (type: string, event: object = {}) => {
    let result: unknown;
    handlers[type]({ ...event, waitUntil: (p: unknown) => (result = p), respondWith: (p: unknown) => (result = p) });
    return (await result) as { body: string } | undefined;
  };
  const get = (path: string, mode = 'no-cors') => fire('fetch', { request: { url: `https://x.test${path}`, method: 'GET', mode } });
  return { fire, get, fetched, stores, self };
}

test('after installing, app pages and files work offline', async () => {
  let online = true;
  const b = browser(() => online);
  await b.fire('install');
  expect(b.self.skipWaiting).toHaveBeenCalled();
  online = false;
  expect((await b.get('/inkbound/character/abc', 'navigate'))!.body).toBe(`new ${INDEX}`);
  expect((await b.get(SCRIPT))!.body).toBe(`new ${SCRIPT}`);
});

test('a page load uses the saved copy without asking the network', async () => {
  const b = browser(() => true);
  await b.fire('install');
  b.fetched.length = 0;
  await b.get('/inkbound/', 'navigate');
  expect(b.fetched).toEqual([]);
});

test('an update reuses unchanged files, and waits instead of taking over', async () => {
  const old = new Map([['inkbound-old', new Map<string, unknown>([[SCRIPT, file('old script')], [ART, file('old art')], [INDEX, file('old page')]])]]);
  const b = browser(() => true, old);
  b.self.registration.active = {};
  await b.fire('install');
  expect(b.fetched).toEqual([INDEX]);
  expect(b.self.skipWaiting).not.toHaveBeenCalled();
  await b.fire('activate');
  expect([...b.stores.keys()]).toEqual(['inkbound-new']);
});

test('missing art does not block installing, but missing code does', async () => {
  await expect(browser((p) => p !== ART).fire('install')).resolves.toBeUndefined();
  await expect(browser((p) => p !== SCRIPT).fire('install')).rejects.toThrow('Offline copy incomplete');
});
