/* 循证康复 Service Worker：媒体缓存优先（二次打开秒开），页面网络优先+超时回退缓存（弱网也能开）。
   每次重新部署媒体时须同步更新 VER（与 index.html 内加载器 VER 一致）。 */
var VER = "20270102s2";
var CACHE = "kangfu-" + VER;

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(["./", "./index.html"]).catch(function () {});
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k.startsWith('kangfu-') && k !== CACHE ? caches.delete(k) : null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  var isMedia = /\.b64\.txt(\.p\d+)?$/.test(url.pathname);
  if (/\/assets\/scales\.json$/.test(url.pathname)) {
    /* 量表数据：网络优先保证最新，失败/超时回退缓存（弱网也能算分） */
    e.respondWith(
      caches.open(CACHE).then(function (cache) {
        var network = fetch(req).then(function (res) {
          if (res.ok) cache.put(req, res.clone());
          return res;
        });
        var timeout = new Promise(function (resolve) {
          setTimeout(function () {
            cache.match(req).then(function (hit) { if (hit) resolve(hit); });
          }, 4000);
        });
        return Promise.race([network, timeout]).catch(function () {
          return cache.match(req);
        });
      })
    );
    return;
  }
  if (isMedia) {
    /* 媒体：缓存优先，未命中才走网络并写入缓存 */
    e.respondWith(
      caches.open(CACHE).then(function (cache) {
        return cache.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res.ok) cache.put(req, res.clone());
            return res;
          });
        });
      })
    );
    return;
  }

  if (req.mode === "navigate" || /\.html$/.test(url.pathname) || /\/kangfu\/?$/.test(url.pathname)) {
    /* 页面：网络优先，2.5 秒无响应回退缓存，弱网不白屏；成功则更新缓存 */
    e.respondWith(
      caches.open(CACHE).then(function (cache) {
        var network = fetch(req).then(function (res) {
          if (res.ok) cache.put(req, res.clone());
          return res;
        });
        var timeout = new Promise(function (resolve) {
          setTimeout(function () {
            cache.match(req).then(function (hit) { if (hit) resolve(hit); });
          }, 2500);
        });
        return Promise.race([network, timeout]).catch(function () {
          return cache.match(req);
        });
      })
    );
  }
});
