/* 意象词场 · Service Worker
   页面与图标：网络优先，离线回落缓存（每次联网打开都拿最新页面）
   音频 mp3：缓存优先（听过的句子离线也能播，没听过的联网时自动存下来）
   注意：改了页面或换了音频，一定要把下面两个版本号 +1，
        否则旧文件会一直留在缓存里，听上去就像“没更新”。 */
/* 外壳版本可以单独升；音频缓存名必须与 index.html 的 AUDIO_CACHE 保持一致，
   不要跟着外壳一起改，否则用户已经下好的 46MB 音频会被整批清掉。 */
const APP = "siyi-app-v10";
const AUDIO = "siyi-audio-v5";
const DICT = "siyi-dict-v1";
const CORE = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./icon-180.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(APP)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== APP && k !== AUDIO && k !== DICT).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (err) { return }
  if (url.origin !== self.location.origin) return;

  /* 阅读器扩展词库：首次联网取回后缓存，之后离线可查词（内容变了就升 DICT 版本号） */
  if (url.pathname.endsWith("reader-dict.json")) {
    e.respondWith(
      caches.open(DICT).then((c) =>
        c.match(req).then((hit) => {
          if (hit) return hit;
          return fetch(req).then((res) => {
            if (res && res.ok) c.put(req, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  if (url.pathname.endsWith(".mp3")) {
    e.respondWith(
      caches.open(AUDIO).then((c) =>
        c.match(req).then((hit) => {
          if (hit) return hit;
          return fetch(req).then((res) => {
            if (res && res.ok) c.put(req, res.clone());
            return res;
          });
        })
      )
    );
    return;
  }

  /* 页面本身：绕过 HTTP 缓存直取网络，拿到就覆盖离线副本 */
  e.respondWith(
    fetch(req, { cache: "no-store" })
      .then((res) => {
        if (res && res.ok && (req.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith(".js"))) {
          const cp = res.clone();
          caches.open(APP).then((c) => c.put(req, cp));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => hit || caches.match("./index.html"))
      )
  );
});
