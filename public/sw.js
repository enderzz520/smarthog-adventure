// Lets the game open without internet. Only this site's own files; the save (localStorage) is never touched.
//
// TO SWITCH IT OFF: set OFF to true and release. Every iPad then deletes the stored files and removes this
// worker the next time the game is opened with internet. Keep this file in the site; do not just delete it.
const OFF = false;

const FILES = 'smarthog-files'; // page, code and pictures: never more than one release, about 40 MB if she opens everything
const VOICE = 'smarthog-voice'; // recordings that were played
const MAX_VOICE = 400; // about 50 KB each
const WAIT_MS = 4000; // a slow connection gets this long before the stored copy is used

const PAGE = self.registration.scope;
const LIST = `${PAGE}offline.json`; // made by vite.config.ts: every file of the release with a hash of what is in it
const pathOf = (url) => decodeURIComponent(url.slice(PAGE.length).split(/[?#]/)[0]);
/** Built by Vite, with the hash in the name: a file like this never changes */
const HASHED = /^assets\/([^/]+)-[\w-]{8}(\.\w+)$/;
const isVoice = (path) => path.startsWith('audio/');
const cacheFor = (path) => caches.open(isVoice(path) ? VOICE : FILES);
const stored = async (url) => (await cacheFor(pathOf(url))).match(url, { ignoreVary: true });

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (!OFF) return self.clients.claim();
      // Other projects may live on the same address, so only our own
      for (const name of await caches.keys()) if (name.startsWith('smarthog-')) await caches.delete(name);
      await self.registration.unregister();
    })()
  );
});

if (!OFF) {
  self.addEventListener('fetch', (event) => {
    const { request } = event;
    // `no-store` is the game asking whether there is internet (siteState in src/ui/flow.ts)
    if (request.method !== 'GET' || request.cache === 'no-store' || !request.url.startsWith(PAGE)) return;
    const path = pathOf(request.url);
    if (request.mode === 'navigate') {
      if (path === '' || path === 'index.html') event.respondWith(openPage());
    } else if (HASHED.test(path)) event.respondWith(builtFile(event));
    else if (/^(assets|audio)\//.test(path)) event.respondWith(plainFile(event));
  });

  self.addEventListener('message', (event) => {
    const { script, urls } = event.data ?? {};
    if (Array.isArray(urls)) event.waitUntil((queue = queue.then(() => keep(script, urls)).catch(() => {})));
  });
}

let deafUntil = 0;

/** The stored copy when the internet fails, answers with an error, or takes too long. After that, others need not wait too. */
async function netFirst(net, copy, wait = Date.now() < deafUntil ? 0 : WAIT_MS) {
  if (!copy) return net;
  const late = new Promise((done) => setTimeout(done, wait, 'late'));
  const res = await Promise.race([net, late]).catch(() => undefined);
  if (res === 'late' && wait) deafUntil = Date.now() + 30_000;
  return res?.ok ? res : copy;
}

/** Always the page that is online now: `no-cache` asks the site even when the browser still has a fresh-looking copy. */
async function openPage() {
  const copy = await stored(PAGE);
  const net = fetch(PAGE, { cache: 'no-cache' }).then((res) => {
    deafUntil = 0;
    return res;
  });
  return netFirst(net, copy, WAIT_MS);
}

async function builtFile(event) {
  const { url } = event.request;
  const copy = await stored(url);
  if (copy) return copy;
  const net = fetch(event.request);
  saveLater(event, net);
  return net;
}

/** Stores the answer beside handing it out; the game does not wait for it. */
function saveLater(event, net, isSame = () => false) {
  event.waitUntil(
    net.then((res) => (res.ok && !isSame(res) ? put(event.request.url, res.clone()) : undefined)).catch(() => {})
  );
}

/** Pictures and recordings keep their name when they change, so the site is asked first. */
async function plainFile(event) {
  const { url, headers } = event.request;
  const copy = await stored(url);
  const net = fetch(url); // the whole file, also when only a piece is asked for
  const mark = copy?.headers.get('etag');
  saveLater(event, net, (res) => Boolean(mark) && mark === res.headers.get('etag'));
  return part(await netFirst(net, copy), headers.get('range'));
}

/** Safari plays a recording only when it gets the piece it asked for. */
async function part(res, range) {
  const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(range ?? '') ?? [];
  if (!from || res.status !== 200) return res;
  const all = await res.arrayBuffer();
  const start = Number(from);
  const end = Math.min(to ? Number(to) : Infinity, all.byteLength - 1);
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${all.byteLength}` } });
  return new Response(all.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${all.byteLength}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

async function put(url, res) {
  const cache = await cacheFor(pathOf(url));
  try {
    await cache.put(url, res);
  } catch {
    return; // no room left: the game goes on, this file just needs internet
  }
  if (!isVoice(pathOf(url))) return;
  const keys = await cache.keys(); // oldest first
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_VOICE))) await cache.delete(old);
}

/** Stores a file unless it is there already. */
async function add(url, again = false) {
  if (!again && (await stored(url))) return;
  const res = await fetch(url, again ? { cache: 'no-cache' } : undefined);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await put(url, res);
}

async function each(list, work) {
  const rest = [...list];
  const lane = async () => {
    while (rest.length) await work(rest.shift());
  };
  await Promise.all([lane(), lane(), lane(), lane()]);
}

let queue = Promise.resolve();

/**
 * The running page sends the files it uses. The stored page is only replaced once all code it starts with is stored,
 * so without internet she gets one whole version, never half of each.
 */
async function keep(script, urls) {
  const files = await caches.open(FILES);
  urls = urls.filter((url) => url.startsWith(PAGE) && /^(assets|audio)\//.test(pathOf(url)));
  let list = await (await files.match(LIST))?.json();
  if (list?.[pathOf(script)]) {
    await each(urls, (url) => add(url).catch(() => {}));
    return;
  }

  const newList = await fetch(LIST, { cache: 'no-cache' });
  list = await newList.clone().json();
  const page = await fetch(PAGE, { cache: 'no-cache' });
  const html = await page.clone().text();
  // Another release came in between: the next start does it
  if (!list[pathOf(script)] || !html.includes(pathOf(script))) return;

  await each([...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)], ([, path]) => add(PAGE + path));
  await each(urls, (url) => add(url).catch(() => {}));
  // Islands, books and games she has opened before stay open: fetch their files of this release
  const nameOf = (path) => HASHED.exec(path)?.slice(1).join('');
  const old = (await files.keys()).map(({ url }) => url).filter((url) => HASHED.test(pathOf(url)) && !list[pathOf(url)]);
  const opened = new Set(old.map((url) => nameOf(pathOf(url))));
  await each(Object.keys(list).filter((path) => opened.has(nameOf(path))), (path) => add(PAGE + path));
  await files.put(PAGE, page);

  for (const url of old) await files.delete(url);
  for (const cache of [files, await caches.open(VOICE)]) {
    await each(await cache.keys(), async ({ url }) => {
      const path = pathOf(url);
      if (url === PAGE || url === LIST || HASHED.test(path)) return;
      if (list[path] && list[path] === (await hash(await (await cache.match(url)).arrayBuffer()))) return;
      await cache.delete(url);
      if (list[path]) await add(url, true).catch(() => {});
    });
  }
  await files.put(LIST, newList); // last: until it is there, the next start does all this again
}

async function hash(data) {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-1', data));
  return [...sum.slice(0, 5)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
