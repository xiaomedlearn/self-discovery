/* 影像智学 GitHub Pages 资源解码 Service Worker
   仓库中图片/视频/音频/模型以 base64 文本（*.b64）存放，
   本脚本拦截 assets/ 请求，流式解码还原为原始二进制返回，
   并支持 Range 请求（视频/音频拖动与 iOS 播放）。 */
var CACHE = "yx-assets-20261230r3";
var SHELL = "yx-shell-20261230r3";
var TYPES = {
  webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
  mp4: "video/mp4", mp3: "audio/mpeg", glb: "model/gltf-binary", svg: "image/svg+xml"
};
var manifestPromise = null;

self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return /^yx-(shell|assets)-/.test(k) && k !== SHELL && k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function loadManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch("assets-manifest.json", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("manifest " + r.status);
      return r.json();
    }).catch(function(err){manifestPromise=null;throw err});
  }
  return manifestPromise;
}

function typeOf(name) {
  var ext = name.split(".").pop().toLowerCase();
  return TYPES[ext] || "application/octet-stream";
}

function b64ToBytes(text) {
  var bin = atob(text);
  var out = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* 流式解码全部 part 文件 */
function streamDecode(entry) {
  var files = entry.files, idx = 0, reader = null, buf = "";
  var decoder = new TextDecoder();
  return new ReadableStream({
    pull: function (controller) {
      function step() {
        if (!reader) {
          if (idx >= files.length) {
            if (buf.length) controller.enqueue(b64ToBytes(buf));
            buf = "";
            controller.close();
            return Promise.resolve();
          }
          return fetch("assets/" + files[idx++]).then(function (r) {
            if (!r.ok) throw new Error("asset " + r.status);
            reader = r.body.getReader();
            return step();
          });
        }
        return reader.read().then(function (res) {
          if (res.done) { reader = null; return step(); }
          buf += decoder.decode(res.value, { stream: true }).replace(/\s/g, "");
          var usable = buf.length - (buf.length % 4);
          if (usable >= 65536) {
            controller.enqueue(b64ToBytes(buf.slice(0, usable)));
            buf = buf.slice(usable);
          } else if (usable > 0 && buf.length > 262144) {
            controller.enqueue(b64ToBytes(buf.slice(0, usable)));
            buf = buf.slice(usable);
          } else {
            return step();
          }
        });
      }
      return step().catch(function (err) { controller.error(err); });
    }
  });
}

/* 按 Range 取字节：映射到 base64 字符区间，只下载对应片段 */
function rangeDecode(entry, start, end) {
  var totalChars = entry.lens.reduce(function (a, b) { return a + b; }, 0);
  var charStart = Math.floor(start / 3) * 4;
  var charEnd = Math.min(Math.ceil((end + 1) / 3) * 4, totalChars);
  var jobs = [], offset = 0;
  entry.files.forEach(function (file, i) {
    var len = entry.lens[i], fileStart = offset, fileEnd = offset + len;
    offset = fileEnd;
    var s = Math.max(charStart, fileStart), e = Math.min(charEnd, fileEnd);
    if (s < e) jobs.push({ file: file, from: s - fileStart, to: e - fileStart - 1 });
  });
  return Promise.all(jobs.map(function (job) {
    return fetch("assets/" + job.file, {
      headers: { Range: "bytes=" + job.from + "-" + job.to }
    }).then(function (r) {
      if (!r.ok && r.status !== 206) throw new Error("range " + r.status);
      return r.text();
    }).then(function (text) {
      text = text.replace(/\s/g, "");
      /* 服务器未支持 Range 时返回全文，本地切片 */
      if (text.length > job.to - job.from + 1) text = text.slice(job.from, job.to + 1);
      return text;
    });
  })).then(function (parts) {
    var bytes = b64ToBytes(parts.join(""));
    var skip = start - (charStart / 4) * 3;
    return bytes.slice(skip, skip + (end - start + 1));
  });
}


/* 外壳与数据分片：缓存优先 + 后台更新，二次打开秒开，弱网也能先看已缓存内容 */
function shellFetch(req) {
  return caches.open(SHELL).then(function (cache) {
    return cache.match(req, { ignoreSearch: req.mode === "navigate" }).then(function (hit) {
      var network = fetch(req).then(function (resp) {
        if (resp && resp.ok) cache.put(req, resp.clone()).catch(function () {});
        return resp;
      }).catch(function (err) {
        if (hit) return hit;
        throw err;
      });
      if(req.mode==="navigate")return network.then(function(r){return r.ok?r:(hit||r)});
      return hit || network;
    });
  });
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var marker = "/assets/";
  var at = url.pathname.indexOf(marker);
  if (at < 0) {
    if (req.mode === "navigate" || /\/(index\.html)?$/.test(url.pathname)) {
      event.respondWith(shellFetch(req));
    }
    return;
  }
  var rel = decodeURIComponent(url.pathname.slice(at + marker.length));
  if (/^(app\.js|sprite-map\.js|calculators\.js|data\/[\w-]+\.js|3d\.js)$/.test(rel)) {
    event.respondWith(shellFetch(req));
    return;
  }
  var key = decodeURIComponent(url.pathname.slice(at + marker.length));
  if (/\.(b64|js|json)$/.test(key) || /\.b64\.\d+$/.test(key)) return;

  event.respondWith(loadManifest().then(function (manifest) {
    var entry = manifest[key];
    if (!entry) return fetch(req);
    var type = typeOf(key);
    var range = req.headers.get("range");
    var m = range && /bytes=(\d+)-(\d*)/.exec(range);
    if (m) {
      var start = parseInt(m[1], 10);
      var end = m[2] ? Math.min(parseInt(m[2], 10), entry.size - 1) : entry.size - 1;
      if (start > end) {
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": "bytes */" + entry.size }
        });
      }
      return rangeDecode(entry, start, end).then(function (bytes) {
        return new Response(bytes, {
          status: 206,
          headers: {
            "Content-Type": type,
            "Content-Length": String(bytes.length),
            "Content-Range": "bytes " + start + "-" + end + "/" + entry.size,
            "Accept-Ranges": "bytes",
            "Cache-Control": "public, max-age=86400"
          }
        });
      });
    }
    return caches.open(CACHE).then(function (cache) {
      return cache.match(req.url).then(function (hit) {
        if (hit) return hit;
        var resp = new Response(streamDecode(entry), {
          headers: {
            "Content-Type": type,
            "Content-Length": String(entry.size),
            "Accept-Ranges": "bytes",
            "Cache-Control": "public, max-age=86400"
          }
        });
        if (entry.size <= 8 * 1024 * 1024) {
          cache.put(req.url, resp.clone()).catch(function () {});
        }
        return resp;
      });
    });
  }).catch(function () { return fetch(req); }));
});
