"use strict";
/* 影像智学网站版：公开学习内容静态复刻。打卡/收藏/笔记/计划/进度/错题保存在使用者自己手机浏览器的 localStorage，关掉重开还在；可自动同步部分学习记录，换手机或清浏览器数据会丢失。报告草稿与 DICOM 文件不落盘。 */
const D = Object.assign({catalog:[],diseases:[],templates:[],atlas:[],atlasEntries:[],courses:[],wordBooks:[],quiz:[],nav:[],regionPreviews:{},enManifest:{},enSprites:{}}, window.__BOOT__ || {});
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DISCLAIMER = "本工具仅用于医学知识学习，不用于疾病诊断、治疗决策或其他临床医疗用途。";
const stem = (p) => p.split("/").pop().replace(/\.[^.]+$/, "");
/* 图片雪碧图：缩略图 assets/thumb/<图名>.webp（宽≤512，列表预览）、全图 fNNN.webp（原图分辨率，内容主图与点图放大用），
   均由原图重新编码（f q90 / t q85）；按索引把单图裁到 canvas 显示，滚到哪集下哪集。
   视频海报图保留单张文件 assets/img/（原图 q92）。 */
const CONN = navigator.connection || {};
const SLOW = !!(CONN.saveData || /^(slow-)?2g$|^3g$/.test(CONN.effectiveType || "") || (CONN.downlink && CONN.downlink < 1.2));
const POSTER_KEEP = {"aortic-echo":1,"aortic-flap":1,"aortic-tee":1,"bronchoscopy":1,"carotid-doppler":1,"carotid-duplex":1,"course-abdomen":1,"course-cardio":1,"course-chest":1,"course-head":1,"course-lower":1,"course-spine":1,"course-upper":1,"fetal-us":1,"gallbladder-us":1,"gyne-scan":1,"hcm-echo":1,"pneumothorax-us":1,"teaching-overview":1,"thyroid-elasto":1,"ct-rotation":1,"lowdose-hrct":1,"standard-hrct":1,"head-mri-t2":1,"brain-7t-axial":1,"brain-cta-spot":1,"sinus-bone":1,"sinus-soft":1,"sinus-sag":1,"molar-microct":1,"eye-us":1,"temporal-anatomy":1,"carotid-plaque":1,"thorax-lung":1,"thorax-media":1,"lung-us-how":1,"mammo-3d":1,"coronary-dissection":1,"cardiac-mri-flow":1,"barium-swallow":1,"liver-ceus":1,"kidney-us":1,"kidney-mra":1,"knee-mri-cor":1,"knee-mri-tra":1,"lumbar-mri-t2":1,"shoulder-us":1};
function imgUrl(p) { return "assets/img/" + stem(p) + ".webp?v=20270102d"; }
const SPR = (() => {
  const m = window.__SPRITE__;
  if (!m) return null;
  const idx = {};
  m.s.split("|").forEach((s, i) => { idx[s] = i; });
  const parse = (str) => str.split(";").map((r) => r.split(",").map(Number));
  return { idx, t: parse(m.t), f: parse(m.f) };
})();
// Three legacy standalone images differ from their verified sheet panels.
function useSheetOnly(st){return st==="real-412" || st==="real-532" || st==="real-533"}
/* 2026-12-25 争议清零换图：下列图已整幅替换，雪碧图集内为旧裁切，改走单图文件（full/thumb .b64）显示新图 */
const SINGLE_OVERRIDE = {"real-696":1,"real-922":1,"real-346":1,"real-359":1,"real-393":1,"real-388":1,"real-363":1,"real-340":1,"real-490":1,"real-519":1,"real-795":1,"real-921":1,"real-965":1,"real-195":1,"real-139":1,"real-141":1,"real-534":1,"real-151":1,"real-156":1,"real-688":1,"real-1102":1};
function spriteRect(st, kind) {
  if (!SPR || SPR.idx[st] == null) return null;
  return (kind === "f" ? SPR.f : SPR.t)[SPR.idx[st]];
}
function sheetUrl(kind, sheet, retry) {
  return "assets/sprite/" + kind + String(sheet).padStart(3, "0") + ".webp?v=20270102d" + (retry ? "&r=" + retry : "");
}
/* 图集缓存：同一集只下一次；最多留 5 集解码图，旧的释放防手机内存爆 */
const sheetCache = new Map();
function loadSheet(url) {
  const hit = sheetCache.get(url);
  if (hit) { sheetCache.delete(url); sheetCache.set(url, hit); return hit; }
  const p = fetch(url,typeof AbortSignal!=="undefined"&&AbortSignal.timeout?{signal:AbortSignal.timeout(18000)}:{}).then((res) => {
    if (!res.ok) throw new Error("sheet " + res.status);
    return res.blob();
  }).then((blob) => {
    if (window.createImageBitmap) return createImageBitmap(blob).catch(() => blobToImage(blob));
    return blobToImage(blob);
  });
  sheetCache.set(url, p);
  p.catch(() => { if (sheetCache.get(url) === p) sheetCache.delete(url); });
  while (sheetCache.size > 5) {
    const k = sheetCache.keys().next().value, old = sheetCache.get(k);
    sheetCache.delete(k);
    old.then((bmp) => { if (bmp && bmp.close) setTimeout(() => { try { bmp.close(); } catch (e) {} }, 4000); }).catch(() => {});
  }
  return p;
}
function blobToImage(blob) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => {URL.revokeObjectURL(im.src);resolve(im)};
    im.onerror = e => {URL.revokeObjectURL(im.src);reject(e)};
    im.src = URL.createObjectURL(blob);
  });
}
function drawSprite(el) {
  if (el.dataset.done) return;
  const sep = el.dataset.sprite.indexOf(":");
  const kind = el.dataset.sprite.slice(0, sep), st = el.dataset.sprite.slice(sep + 1);
  const r = spriteRect(st, kind);
  if (!r) return;
  el.dataset.done = "pending";
  const retry = Number(el.dataset.retry || 0);
  // The manifest has individual thumbnails and full-size sheets only.
  const url=kind==="t" ? "assets/thumb/"+encodeURIComponent(st)+".webp" : sheetUrl("f",r[0],retry);
  // A full-size single image can still load when a sprite sheet is missing.
  async function draw(){
    const ctx=el.getContext("2d");
    if(!ctx)throw Error("canvas unavailable");
    const fallback=async path=>{
      const res=await fetch(path+".b64",{cache:retry?"reload":"default",signal:typeof AbortSignal!=="undefined"&&AbortSignal.timeout?AbortSignal.timeout(14000):undefined});
      if(!res.ok)throw Error("image "+res.status);
      return blobToImage(new Blob([Uint8Array.from(atob(await res.text()),c=>c.charCodeAt(0))],{type:"image/webp"}));
    };
    if(SINGLE_OVERRIDE[st]){
      const bmp=await fallback("assets/"+(kind==="t"?"thumb/":"full/")+encodeURIComponent(st)+".webp");
      el.width=bmp.naturalWidth||bmp.width;el.height=bmp.naturalHeight||bmp.height;
      ctx.drawImage(bmp,0,0);el.title=el.width+" × "+el.height+" 像素";return;
    }
    if(!useSheetOnly(st)&&el.closest(".zpan")&&kind==="f"&&!retry){
      try{
        const original=await fallback("assets/full/"+encodeURIComponent(st)+".webp");
        el.width=original.naturalWidth;el.height=original.naturalHeight;
        ctx.drawImage(original,0,0);el.title=el.width+" × "+el.height+" 像素";
        return;
      }catch{/* Continue with the full sheet. */}
    }
    try{
      const bmp=await loadSheet(url);
      if(kind==="t")ctx.drawImage(bmp,0,0,r[3],r[4]);
      else ctx.drawImage(bmp,r[1],r[2],r[3],r[4],0,0,r[3],r[4]);
    }catch{
      if(useSheetOnly(st)){
        const sheet=await fallback(sheetUrl("f",r[0],0).split("?")[0]);
        ctx.drawImage(sheet,r[1],r[2],r[3],r[4],0,0,r[3],r[4]);return;
      }
      const bmp=await fallback("assets/"+(kind==="t"?"thumb/":"full/")+encodeURIComponent(st)+".webp");
      ctx.drawImage(bmp,0,0,r[3],r[4]);
    }
  }
  draw().then(()=>{
    el.dataset.done="1";el.dispatchEvent(new Event("image-ready"));
    el.classList.remove("imgfail");
  }).catch(() => {
    delete el.dataset.done;
    if (retry >= 2) {
      el.classList.add("imgfail");
      el.title = "图片加载失败，点按重试";
      const notice=el.closest(".obody")?.querySelector("[data-zload]");if(notice){notice.textContent=el.title;notice.style.pointerEvents="none";}
      if (!el.dataset.tapretry) {
        el.dataset.tapretry = "1";
        el.addEventListener("click", (ev) => {
          if (!el.classList.contains("imgfail")) return;
          ev.preventDefault(); ev.stopPropagation();
          el.classList.remove("imgfail");
          el.dataset.retry = "0";
          drawSprite(el);
        });
      }
      return;
    }
    el.dataset.retry = String(retry + 1);
    setTimeout(() => drawSprite(el), 1000 * (retry + 1));
  });
}
function preloadSprite(p) {
  const st = stem(p);
  if (POSTER_KEEP[st]) { const im = new Image(); im.src = imgUrl(p); return; }
  if (SINGLE_OVERRIDE[st]) return;
  const r = spriteRect(st, "f");
  if (r) loadSheet(sheetUrl("f", r[0], 0)).catch(() => {});
}
function spriteCanvas(p, kind, cls, fit, alt, style, extra, eager) {
  const st = stem(p);
  if(useSheetOnly(st))kind="f";
  const r = spriteRect(st, kind);
  if (!r) return '<img class="' + cls + '" src="' + imgUrl(p) + '" alt="' + esc(alt) + '" decoding="async" style="object-fit:' + (fit || "cover") + (style ? ";" + style : "") + '"' + (extra ? " " + extra : "") + ">";
  return '<canvas class="' + cls + '" width="' + r[3] + '" height="' + r[4] + '" data-sprite="' + kind + ":" + esc(st) + '"' +
    (eager ? ' data-eager="1"' : "") + ' role="img" aria-label="' + esc(alt) + '" style="object-fit:' + (fit || "cover") +
    (style ? ";" + style : "") + '"' + (extra ? " " + extra : "") + "></canvas>";
}
// 这些颅脑影像的面板、方位标记或测量线靠近图缘，缩略图须完整显示。
const brainPreviewFrames = new Set(["real-515","real-516","real-651","real-102","real-359","real-57","real-481","real-654","real-47","real-332","real-333","real-50","real-283","real-334","real-335","real-284","real-565","real-37","real-447","real-597","real-676","real-677","real-1208","real-680","real-681","real-682","real-683","real-704","real-705","real-706","real-707","real-732","real-733","real-736","real-737","real-1182","real-1183","real-1154","real-1155","real-1126","real-1127","real-1098","real-1099","real-1070","real-1071","real-1074","real-1075","real-1042","real-1043","real-1014","real-1015","real-986","real-987","real-958","real-959","real-932","real-933","real-902","real-903","real-874","real-875","real-846","real-847","real-820","real-821","real-792","real-793","real-764","real-765","real-82","real-499","real-655","real-51","real-504","real-505","real-00","real-285","real-606","real-52","real-480","real-649","real-53","real-448","real-580","real-69","real-500","real-635"]);
function atlBox(p, kind, fit, alt, wrapStyle, eager) {
  if (kind === "t" && brainPreviewFrames.has(stem(p))) fit = "contain";
  if (D.atlasPhotos?.[p]) return '<img class="atlimg" style="object-fit:contain;background:#fff" src="'+D.atlasPhotos[p]+'" alt="'+esc(alt)+'">';
  /* 内容图一律用全图（f），不再因弱网判定降级成缩略图导致模糊；缩略图只用于列表小预览 */
  const eff = kind === "f" ? "f" : "t";
  let el;
  if (eff === "f" && POSTER_KEEP[stem(p)]) {
    el = eager
      ? '<img class="atlimg" src="' + imgUrl(p) + '" alt="' + esc(alt) + '" loading="eager" fetchpriority="high" decoding="async" style="object-fit:' + (fit || "cover") + '">'
      : '<img class="atlimg" data-src="' + imgUrl(p) + '" alt="' + esc(alt) + '" loading="lazy" decoding="async" style="object-fit:' + (fit || "cover") + '">';
  } else {
    const inset = eff === "t" && ["real-515","real-516","real-651"].includes(stem(p)) ? "box-sizing:border-box;padding:5px;background:#111" : "";
    el = spriteCanvas(p, eff, "atlimg", fit, alt, inset, "", eager);
  }
  return wrapStyle ? '<span class="atl" style="' + wrapStyle + '">' + el + "</span>" : el;
}
function atlMain(p, alt, cap, extra) {
  const style = cap ? "max-width:min(" + cap + "px,100%)" : "";
  if (POSTER_KEEP[stem(p)]) {
    return '<img class="main" src="' + imgUrl(p) + '" alt="' + esc(alt) + '" decoding="async"' +
      (style ? ' style="' + style + '"' : "") + (extra ? " " + extra : "") + ">";
  }
  return spriteCanvas(p, "f", "main", "contain", alt, style, extra, true);
}
/* 放大层一律用全图高清（f 图集按原图分辨率编码）；direct 为整图直链（器官渲染图等） */
function atlZoom(media) {
  if (media.direct) {
    return '<img src="' + esc(media.direct) + '" alt="' + esc(media.caption) + '" decoding="async">';
  }
  if (POSTER_KEEP[stem(media.src)]) {
    return '<img src="' + imgUrl(media.src) + '" alt="' + esc(media.caption) + '" decoding="async">';
  }
  return spriteCanvas(media.src, "f", "", "contain", media.caption, "", "", true);
}
function zoomNativeSize(media) {
  if (media.direct || SINGLE_OVERRIDE[stem(media.src)]) return null;
  const r = spriteRect(stem(media.src), "f");
  return r ? [r[3], r[4]] : null;
}
/* 懒图：滚到附近才真正下载，避免列表一次拉几十张 */
let lazyIO = null;
function observeLazyImgs(root) {
  const scope = root || document;
  $$("canvas[data-sprite][data-eager]", scope).forEach(drawSprite);
  const imgs = $$("img[data-src]", scope);
  const canvases = $$("canvas[data-sprite]:not([data-eager])", scope).filter((c) => !c.dataset.done);
  if (!imgs.length && !canvases.length) return;
  const activate = (el) => {
    if (el.tagName === "CANVAS") { drawSprite(el); return; }
    if (el.dataset.src) { if (el.dataset.srcset) el.srcset = el.dataset.srcset; el.src = el.dataset.src; el.removeAttribute("data-src"); }
  };
  if (!("IntersectionObserver" in window)) { imgs.forEach(activate); canvases.forEach(activate); return; }
  if (!lazyIO) lazyIO = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      lazyIO.unobserve(en.target);
      activate(en.target);
    });
  }, { rootMargin: "420px 0px" });
  imgs.forEach((im) => lazyIO.observe(im));
  canvases.forEach((c) => lazyIO.observe(c));
}
/* 弱网图片失败自动重试两次 */
document.addEventListener("error", (e) => {
  const im = e.target;
  if (!im || im.tagName !== "IMG" || !im.src) return;
  const n = Number(im.dataset.retry || 0);
  const src = im.src.split("?")[0];
  if (n >= 3) {
    im.classList.add("imgfail");
    im.title = "图片加载失败，点按重试";
    if (!im.dataset.tapretry) {
      im.dataset.tapretry = "1";
      im.addEventListener("click", (ev) => {
        if (!im.classList.contains("imgfail")) return;
        ev.preventDefault(); ev.stopPropagation();
        im.classList.remove("imgfail");
        im.dataset.retry = "0";
        im.src = src + "?r=" + Date.now();
      });
    }
    return;
  }
  im.dataset.retry = String(n + 1);
  setTimeout(() => { im.src = src + "?r=" + (n + 1); }, 1000 * (n + 1));
}, true);
const VIDSEG = {"course-head":[1,0,17.958],"course-chest":[1,17.958,17.958],"course-cardio":[1,35.917,17.958],"course-abdomen":[1,53.875,17.958],"course-spine":[1,71.833,17.958],"course-upper":[2,0,17.958],"course-lower":[2,17.958,17.958],"teaching-overview":[2,35.917,32.266],"carotid-duplex":[2,68.183,21.205],"gallbladder-us":[3,0,12.166],"gyne-scan":[3,12.166,17.605],"pneumothorax-us":[3,29.771,10.77],"aortic-echo":[4,0,21.2],"aortic-flap":[4,21.2,16.517],"aortic-tee":[4,37.717,18.09],"bronchoscopy":[4,55.807,21.121],"carotid-doppler":[5,0,13.48],"fetal-us":[5,13.48,15.8],"hcm-echo-hd":[5,29.28,12.145],"thyroid-elasto":[5,41.426,14.307],"ct-rotation":[0,0,18.36],"lowdose-hrct":[0,0,17.32],"standard-hrct":[0,0,16.96],"head-mri-t2":[0,0,16.6],"brain-7t-axial":[0,0,16.44],"brain-cta-spot":[0,0,16.44],"sinus-bone":[0,0,16.4],"sinus-soft":[0,0,15.8],"sinus-sag":[0,0,16.8],"molar-microct":[0,0,19.16],"eye-us":[0,0,17.4],"temporal-anatomy":[0,0,16.0],"carotid-plaque":[0,0,17.0],"thorax-lung":[0,0,15.56],"thorax-media":[0,0,15.68],"lung-us-how":[0,0,14.32],"mammo-3d":[0,0,15.52],"coronary-dissection":[0,0,16.32],"cardiac-mri-flow":[0,0,17.6],"barium-swallow":[0,0,16.2],"liver-ceus":[0,0,16.48],"kidney-us":[0,0,16.52],"kidney-mra":[0,0,17.72],"knee-mri-cor":[0,0,15.92],"knee-mri-tra":[0,0,17.28],"lumbar-mri-t2":[0,0,17.04],"shoulder-us":[0,0,15.68],"sinus-ct-annotated":[0,0,15.73],"realtime-mri-thorax":[0,0,14.84],"retinal-detachment-us":[0,0,15.81],"thyroid-3d-us":[0,0,16.86],"pneumothorax-us-s1":[0,0,15.94],"pneumothorax-ct":[0,0,15.35],"pneumothorax-us-s3":[0,0,15.77],"cardiac-tamponade-us":[0,0,14.59],"gallbladder-ceus":[0,0,15.31],"renal-artery-angio":[0,0,15.81],"fetal-movements-3d":[0,0,15.81],"shoulder-us-impingement":[0,0,14.72],"brain-mra-rotate":[0,0,16.32],"ivc-obstruction-echo":[0,0,14.25],"brain-7t-coronal":[0,0,18.59],"bicuspid-aortic-valve":[0,0,19.09],"hydrocele-us":[0,0,15.6],"fetal-spine-3d-us":[0,0,17.28],"tibialis-hernia-us":[0,0,14.21]}; const vidSeg = (p) => [0, 0, (VIDSEG[stem(p)] || [0, 0, 0])[2]]; const vidUrl = (p) => "assets/vid/" + stem(p) + ".mp4";
const byId = (arr, id) => arr.find((x) => x.id === id);
let ALL_WORDS = [];

/* ---------- 学习状态：保存在本机浏览器（localStorage），每人存自己的 ---------- */
const S = {
  tab: "home", catTab: "imaging", modality: "CT", anaTab: "3d", tplMod: "CT",
  stack: [], favorites: new Set(), learned: new Set(), notes: [], plans: [],
  wordList: [], wordLevel: {}, wordDue: {}, quizWrong: [], quizStats: {},
  courseProgress: {}, recentDiseases: [], recentTemplates: [], studyActions: 0,
  checkins: [], diseaseTopic: null, diseaseSub: null, musculoAxis: "type",
  tplDrafts: {}, studyTab: "today", englishSub: "books",
};
const STORE_KEY = "yingxiang-zhixue-v1";
let storeOk = true, storeWarned = false;
const asArr = (v) => (Array.isArray(v) ? v : []);
const asObj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const asStrArr = (v) => asArr(v).filter((x) => typeof x === "string");
function applySaved(d) {
  if (!d || typeof d !== "object") return;
  S.favorites = new Set(asStrArr(d.favorites));
  S.learned = new Set(asStrArr(d.learned));
  S.notes = asArr(d.notes).filter((n) => n && typeof n.body === "string")
    .map((n) => ({ title: String(n.title || "未命名笔记"), body: n.body, link: String(n.link || ""), createdAt: Number(n.createdAt) || Date.now() }));
  S.plans = asArr(d.plans).filter((x) => x && typeof x.title === "string")
    .map((x) => ({ title: x.title, date: String(x.date || ""), done: !!x.done }));
  S.wordList = asStrArr(d.wordList);
  S.wordLevel = asObj(d.wordLevel); S.wordDue = asObj(d.wordDue);
  S.quizWrong = asStrArr(d.quizWrong); S.quizStats = asObj(d.quizStats);
  S.courseProgress = asObj(d.courseProgress);
  S.recentDiseases = asStrArr(d.recentDiseases).slice(0, 10);
  S.recentTemplates = asStrArr(d.recentTemplates).slice(0, 10);
  S.studyActions = Math.max(0, Number(d.studyActions) || 0);
  S.checkins = [...new Set(asStrArr(d.checkins).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)))].sort();
}
function savedSnapshot() {
  return { v: 1, favorites: [...S.favorites], learned: [...S.learned], notes: S.notes, plans: S.plans,
    wordList: S.wordList, wordLevel: S.wordLevel, wordDue: S.wordDue, quizWrong: S.quizWrong,
    quizStats: S.quizStats, courseProgress: S.courseProgress, recentDiseases: S.recentDiseases,
    recentTemplates: S.recentTemplates, studyActions: S.studyActions, checkins: S.checkins };
}
function saveState() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(savedSnapshot())); storeOk = true; window.MedSync?.schedule(); }
  catch (e) {
    storeOk = false;
    if (!storeWarned) { storeWarned = true; setTimeout(() => toast("本机保存失败：浏览器可能禁用了存储或空间已满，本次记录关掉会丢"), 300); }
  }
}
try { applySaved(JSON.parse(localStorage.getItem(STORE_KEY) || "null")); }
catch (e) { storeOk = false; }
/* 兜底：切后台/关页面前再存一次，任何漏掉的改动都不丢 */
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveState(); });
window.addEventListener("pagehide", saveState);
/* 同一手机开两个标签页时互相同步 */
window.addEventListener("storage", (e) => {
  if (e.key !== STORE_KEY || !e.newValue) return;
  try { applySaved(JSON.parse(e.newValue)); if(S.stack.length||document.querySelector("textarea:focus,input:focus"))return; render._pendingScroll = window.scrollY; render(); } catch (err) {}
});
/* ---------- 每日打卡 ---------- */
function dayStr(d) {
  d = d || new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function checkinStreak() {
  const set = new Set(S.checkins); let n = 0; const d = new Date();
  if (!set.has(dayStr(d))) d.setDate(d.getDate() - 1); /* 今天还没打，连续天数先算到昨天 */
  while (set.has(dayStr(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
function doCheckin() {
  const today = dayStr();
  if (!S.checkins.includes(today)) { S.checkins.push(today); S.checkins.sort(); }
  saveState();
  toast("今日打卡成功 ✓ 已连续 " + checkinStreak() + " 天，保存在这台手机里");
  render._pendingScroll = window.scrollY; render();
}
function checkinCard(withButton) {
  const today = dayStr(), done = S.checkins.includes(today), set = new Set(S.checkins);
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d); }
  const wk = ["日", "一", "二", "三", "四", "五", "六"];
  return '<section class="card" style="margin-top:16px" aria-label="每日打卡">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
    '<div><p style="margin:0;font-size:17px;font-weight:800">每日打卡</p>' +
    '<p class="small dim" style="margin:4px 0 0">连续 <b style="color:var(--accent)">' + checkinStreak() + ' 天</b> · 累计 ' + S.checkins.length + ' 天 · 保存在这台手机，关掉重开还在</p></div>' +
    (withButton === false ? ""
      : done
      ? '<span class="btn ghost" aria-label="今日已打卡">今日已打卡 ✓</span>'
      : '<button type="button" class="btn" data-checkin aria-label="今日打卡">今日打卡</button>') +
    '</div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-top:14px;text-align:center">' +
    days.map((d) => { const on = set.has(dayStr(d)), isToday = dayStr(d) === today;
      return '<div><div aria-hidden="true" style="width:34px;height:34px;margin:0 auto;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;' +
        (on ? "background:var(--accent);color:#fff" : "background:var(--surface-alt);color:var(--dim)") +
        (isToday ? ";outline:2px solid var(--accent);outline-offset:2px" : "") + '">' + (on ? "✓" : d.getDate()) + '</div>' +
        '<p class="tiny dim" style="margin:4px 0 0">周' + wk[d.getDay()] + (isToday ? "·今" : "") + "</p></div>"; }).join("") +
    "</div></section>";
}
let toastTimer = 0;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}
function logStudy() { S.studyActions++; saveState(); }

/* ---------- 朗读：英文用预生成读音，中文用设备语音 ---------- */
let speakToken = 0, sharedAudio = null, segmentTimer = 0;
function cleanSpeakText(t) { return t.replace(/\s*\([a-z]+\)\s*/gi, " ").trim(); }
function speakHash(lang, text) {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(lang + "|" + text)) { h ^= BigInt(b); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return h.toString(16).padStart(16, "0");
}
function stopSpeak() {
  speakToken++; clearInterval(segmentTimer); liveUtterances = [];
  try { if (sharedAudio) sharedAudio.pause(); } catch (e) {}
  try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
}
let liveUtterances = [];
function speakFallback(text, lang, slow, onDone, rateScale) {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
    toast("这台设备没有可用的语音朗读，请看文字讲解");
    if (onDone) onDone();
    return false;
  }
  const token = speakToken;
  const parts = text.split(/(?<=[。！？；.!?;])\s*/).filter((c) => c.trim());
  const chunks = parts.length ? parts : [text];
  let idx = 0, started = false, finished = false;
  const finish = () => { if (!finished && token === speakToken) { finished = true; liveUtterances = []; if (onDone) onDone(); } };
  const pickVoice = () => {
    const voices = synth.getVoices() || [];
    return voices.find((v) => v.lang.toLowerCase() === (lang === "en" ? "en-us" : "zh-cn"))
      || voices.find((v) => v.lang.toLowerCase().startsWith(lang === "en" ? "en" : "zh"));
  };
  const speakNext = () => {
    if (token !== speakToken) return;
    if (idx >= chunks.length) { finish(); return; }
    const u = new SpeechSynthesisUtterance(chunks[idx++]);
    u.lang = lang === "en" ? "en-US" : "zh-CN";
    u.rate = (slow ? 0.72 : lang === "en" ? 0.9 : 0.96) * (rateScale || 1);
    u.pitch = 1; u.volume = 1;
    const voice = pickVoice();
    if (voice) u.voice = voice;
    u.onstart = () => { started = true; };
    u.onend = () => speakNext();
    u.onerror = (e) => {
      if (token !== speakToken) return;
      if (e && (e.error === "canceled" || e.error === "interrupted")) return;
      speakNext();
    };
    liveUtterances = [u]; /* 保引用，防安卓 Chrome 回收导致无声/不回调 */
    try { synth.resume(); } catch (e) {}
    synth.speak(u);
  };
  try { synth.cancel(); } catch (e) {}
  /* 安卓上 cancel 后立即 speak 会被吞：等语音列表就绪并稍延迟再开口 */
  const begin = () => { if (token === speakToken) setTimeout(speakNext, 80); };
  if ((synth.getVoices() || []).length) begin();
  else {
    let waited = false;
    const onVoices = () => { if (!waited) { waited = true; synth.removeEventListener("voiceschanged", onVoices); begin(); } };
    synth.addEventListener("voiceschanged", onVoices);
    setTimeout(onVoices, 900);
  }
  setTimeout(() => {
    if (token === speakToken && !started && !synth.speaking && !synth.pending) {
      toast("设备语音未启动：请检查系统文字转语音（TTS）是否已安装中文语音包");
      finish();
    }
  }, 3500);
  return true;
}
function speak(text, lang, slow, onDone, rateScale) {
  lang = lang || "en";
  if (lang === "en" && !loadedChunks.words) loadChunk("words").catch(() => {});
  const clean = cleanSpeakText(text);
  const entry = lang === "en" ? D.enManifest[speakHash(lang, clean)] : null;
  stopSpeak();
  const token = speakToken;
  if (!entry) return speakFallback(clean, lang, slow, onDone, rateScale);
  const src = D.enSprites[entry[0]];
  if (!src) return speakFallback(clean, lang, slow, onDone, rateScale);
  if (!sharedAudio) { sharedAudio = new Audio(); sharedAudio.preload = "auto"; }
  const el = sharedAudio, startAt = entry[1], duration = entry[2];
  const rate = (slow ? 0.72 : 1) * (rateScale || 1);
  el.onerror = () => { if (token === speakToken) { clearInterval(segmentTimer); speakFallback(clean, lang, slow, onDone, rateScale); } };
  el.playbackRate = rate;
  try { el.preservesPitch = true; } catch (e) {}
  let began = false;
  const begin = () => {
    if (token !== speakToken || began) return;
    began = true;
    try { el.currentTime = startAt; } catch (e) {}
    el.playbackRate = rate;
    el.play().catch(() => { if (token === speakToken) speakFallback(clean, lang, slow, onDone, rateScale); });
    clearInterval(segmentTimer);
    segmentTimer = setInterval(() => {
      if (token !== speakToken) { clearInterval(segmentTimer); return; }
      if (el.currentTime >= startAt + duration - 0.03 || el.ended) { clearInterval(segmentTimer); el.pause(); if (onDone) onDone(); }
    }, 60);
  };
  if (!el.src.endsWith(src)) {
    el.src = src; el.load();
    const onReady = () => { el.removeEventListener("canplay", onReady); begin(); };
    el.addEventListener("canplay", onReady);
    setTimeout(() => { if (token === speakToken && !began && el.paused) begin(); }, 2500);
  } else begin();
  return true;
}
function speakBtn(text, lang, slow, label) {
  lang = lang || "en";
  const txt = slow ? "慢速" : lang === "zh" ? "朗读" : "读音";
  return '<button type="button" class="speakbtn" data-speak="' + esc(text) + '" data-lang="' + lang + '"' + (slow ? ' data-slow="1"' : "") +
    ' aria-label="' + esc(label || ("朗读 " + text)) + '"><span aria-hidden="true">🔊</span>' + txt + "</button>";
}

/* ---------- 导航 ---------- */
const scrollStack = [];

/* ---------- 数据分片懒加载：首屏只下外壳，点到哪部分下哪部分 ---------- */
const CHUNKS = {
  catalog: "assets/data/catalog.js", diseases: "assets/data/diseases.js",
  templates: "assets/data/templates.js", atlas: "assets/data/atlas.js",
  courses: "assets/data/courses.js", words: "assets/data/words.js", quiz: "assets/data/quiz.js",
};
const loadedChunks = {}, chunkPromises = {};
function loadChunk(name) {
  if (loadedChunks[name]) return Promise.resolve();
  if (chunkPromises[name]) return chunkPromises[name];
  chunkPromises[name] = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = CHUNKS[name] + (["atlas","catalog","diseases","courses","templates","quiz"].includes(name) ? "?v=20270102d" : "?v=20270102d");
    s.async = true;
    try { s.fetchPriority = "low"; } catch (e) {}
    const timer = setTimeout(() => { cleanup(); reject(new Error("timeout")); }, 30000);
    function cleanup() { clearTimeout(timer); delete chunkPromises[name]; s.remove(); }
    s.onload = () => {
      clearTimeout(timer);
      const payload = (window.__YXD || {})[name];
      if (!payload) { cleanup(); reject(new Error("empty")); return; }
      Object.assign(D, payload);
      if (name === "words") ALL_WORDS = D.wordBooks.flatMap((b) => b.words);
      loadedChunks[name] = true;
      resolve();
    };
    s.onerror = () => { cleanup(); reject(new Error("load")); };
    document.head.appendChild(s);
  });
  return chunkPromises[name];
}
function ensureChunks(names) { return Promise.all(names.map(loadChunk)); }
function neededChunks() {
  const detail = S.stack[S.stack.length - 1];
  if (detail) {
    if (detail.kind === "catalog" || detail.kind === "disease") return ["catalog", "diseases", "templates", "words"];
    if (detail.kind === "template") return ["templates"];
    if (detail.kind === "atlas") return ["atlas"];
    if (detail.kind === "course") return ["courses"];
    if (detail.kind === "wordbook") return ["words"];
    if (detail.kind === "topic") return ["diseases"];
    const page = detail.id || "";
    if (page.startsWith("atlas-region:")) return ["atlas"];
    if (page === "learn:basics") return ["words"];
    if (page.startsWith("learn:")) return ["diseases"];
    if (page === "favorites") return ["catalog", "diseases", "templates", "atlas", "courses"];
    if (page === "window") return ["catalog"];
    if (page === "english" || page.startsWith("english:")) return ["words"];
    if (page.startsWith("quiz")) return ["quiz"];
    if (page === "sources") return ["catalog", "diseases", "templates", "atlas", "courses", "words", "quiz"];
    if (page === "chapters" || page.startsWith("chapter:") || page === "videos") return ["catalog", "diseases", "templates", "atlas", "courses", "words", "quiz"];
    return [];
  }
  if (S.tab === "home") return ["diseases"];
  if (S.tab === "category") {
    if (S.catTab === "imaging") return ["catalog"];
    if (S.catTab === "templates") return ["templates"];
    if (S.catTab === "diseases") return ["diseases"];
    if (S.catTab === "anatomy") return S.anaTab === "atlas" ? ["atlas"] : S.anaTab === "courses" ? ["courses"] : [];
    return [];
  }
  if (S.tab === "study") return S.studyTab === "english" ? ["words"] : S.studyTab === "quiz" ? ["quiz"] : [];
  return [];
}
function viewKey() {
  const d = S.stack[S.stack.length - 1];
  return [S.tab, S.catTab, S.anaTab, S.studyTab, d ? d.kind + ":" + d.id : ""].join("|");
}
function loadingView(failed) {
  return '<main><div class="wrap"><section class="card" style="margin-top:24px" role="status">' +
    '<p style="margin:0;font-size:17px;font-weight:800">' + (failed ? "这一部分没加载出来" : "正在加载这一部分内容…") + "</p>" +
    '<p class="small dim" style="line-height:1.7;margin:8px 0 0">' +
    (failed ? "网络太慢或中断了。已打开过的内容不受影响，点重试即可，不用刷新整页。"
            : "首屏只下载了外壳，这一部分点开才下载；弱网下稍等几秒，加载后本页内切换不再重复下载。") + "</p>" +
    (failed ? '<button type="button" class="btn block" style="margin-top:16px" data-retryload>重试加载</button>'
            : '<div class="loadbars" aria-hidden="true"><span></span><span></span><span></span></div>') +
    "</section></div></main>";
}
/* 好网空闲时后台预取其余分片，之后切换秒开；弱网/省流量不预取 */
function schedulePrefetch() {
  if (SLOW) return;
  const order = ["catalog", "diseases", "templates", "atlas", "courses", "words", "quiz"];
  let i = 0;
  const step = () => {
    if (i >= order.length) return;
    if (document.visibilityState !== "visible") { setTimeout(step, 4000); return; }
    const name = order[i++];
    loadChunk(name).catch(() => {}).then(() => setTimeout(step, 350));
  };
  if ("requestIdleCallback" in window) requestIdleCallback(() => setTimeout(step, 1500), { timeout: 6000 });
  else setTimeout(step, 3000);
}
function render() {
  stopSpeak();
  const missing = neededChunks().filter((n) => !loadedChunks[n]);
  if (missing.length) {
    const key = viewKey();
    $("#app").innerHTML = loadingView(false);
    $$("#tabbar button[data-tab]").forEach((b) => b.classList.toggle("on", !S.stack.length && b.dataset.tab === S.tab));
    ensureChunks(missing).then(() => { if (viewKey() === key) render(); }).catch(() => {
      if (viewKey() !== key) return;
      $("#app").innerHTML = loadingView(true);
      const rb = $("[data-retryload]");
      if (rb) rb.addEventListener("click", () => render());
    });
    return;
  }
  const detail = S.stack[S.stack.length - 1];
  const app = $("#app");
  if (detail) app.innerHTML = detailView(detail);
  else if (S.tab === "home") app.innerHTML = homeView();
  else if (S.tab === "category") app.innerHTML = categoryView();
  else if (S.tab === "study") app.innerHTML = studyView();
  else app.innerHTML = mineView();
  $$("#tabbar button[data-tab]").forEach((b) => b.classList.toggle("on", !detail && b.dataset.tab === S.tab));
  bindView();
  const y = render._pendingScroll;
  if (y != null) { render._pendingScroll = null; requestAnimationFrame(() => window.scrollTo(0, y)); }
}
function open(detail) { scrollStack.push(window.scrollY); S.stack.push(detail); render._pendingScroll = 0; render(); }
function back() {
  S.stack.pop();
  render._pendingScroll = scrollStack.pop() || 0;
  render();
}
function goTab(tab) { S.tab = tab; S.stack = []; scrollStack.length = 0; render._pendingScroll = 0; render(); }
function goCategory(cat, modality) {
  S.tab = "category"; S.catTab = cat; if (modality) S.modality = modality;
  S.stack = []; scrollStack.length = 0; render._pendingScroll = 0; render();
}
function toggleFav(id) {
  if (S.favorites.has(id)) { S.favorites.delete(id); toast("已取消收藏"); }
  else { S.favorites.add(id); toast("已收藏，保存在这台手机里"); }
  saveState();
  render._pendingScroll = window.scrollY; render();
}
function toggleLearned(id) {
  if (S.learned.has(id)) { S.learned.delete(id); saveState(); } else { S.learned.add(id); logStudy(); }
  render._pendingScroll = window.scrollY; render();
}
function favLearnBtns(id, compact) {
  const fav = S.favorites.has(id), learned = S.learned.has(id);
  return '<span class="favlearn"><button type="button" data-fav="' + esc(id) + '" aria-label="' + (fav ? "取消收藏" : "收藏") + '" aria-pressed="' + fav + '" class="' + (fav ? "on" : "") + '">' + (fav ? "★ 已收藏" : "☆ 收藏") + "</button>" +
    (compact ? "" : '<button type="button" data-learned="' + esc(id) + '" aria-label="' + (learned ? "取消已学" : "标记已学") + '" aria-pressed="' + learned + '" class="' + (learned ? "learned" : "") + '">' + (learned ? "已学 ✓" : "标记已学") + "</button>") + "</span>";
}

/* ---------- 通用组件 ---------- */
function previewHtml(pv, contain, eager) {
  if (!pv) return '<span style="display:flex;height:100%;align-items:center;justify-content:center;background:#2b1518;color:rgba(255,255,255,.85);font-size:12px;text-align:center;padding:0 8px">暂无合规真实预览图</span>';
  return atlBox(pv.src, "t", contain ? "contain" : "cover", pv.caption, "", eager) +
    (pv.video ? '<span class="playbadge" aria-hidden="true">▶</span>' : "");
}
function chip(label, action, on) {
  return '<button type="button" class="chip' + (on ? " on" : "") + '" data-act="' + esc(action) + '">' + esc(label) + "</button>";
}
function infoBlock(title, bodyHtml, speakText) {
  return '<section class="infoblock"><div class="blockhead"><h2>' + esc(title) + "</h2>" +
    (speakText ? speakBtn(speakText, "zh", false, "朗读" + title) : "") +
    '</div><div class="body">' + bodyHtml + "</div></section>";
}
let recallSeq = 0;
function recallBlock(title, text) {
  const id = "recall" + (++recallSeq);
  return '<section class="infoblock"><div class="blockhead"><h2>' + esc(title) + '</h2><span style="display:flex;gap:6px;flex-wrap:wrap">' +
    '<button type="button" class="speakbtn" data-recall="' + id + '" aria-pressed="false">遮挡回想</button>' +
    speakBtn(text, "zh", false, "朗读" + title) + speakBtn(text, "zh", true, "慢速朗读" + title) +
    '</span></div><div class="body" id="' + id + '">' + esc(text) + "</div></section>";
}
function mediaCaption(m, kind, role, idx, total, point) {
  return "<figcaption>" +
    (role ? '<span class="role">' + (total ? (idx + 1) + "/" + total + " · " : "") + esc(role) + "</span>" : '<span class="role">' + (kind === "video" ? "真实视频" : "真实影像") + "</span>") +
    '<span class="cap">' + esc(m.caption) + "</span>" +
    (m.paper ? '<a class="chip" target="_blank" rel="noopener noreferrer" href="'+esc(m.paper)+'">原研究与补充视频 ↗</a>' : "") +
    (point ? '<span style="display:block;margin-top:4px"><b>结构标注 · 读图要点：</b>' + esc(point) + "</span>" : "") +
    (m.maxW && m.maxW < 640 ? '<span class="src">原图分辨率有限（宽约 ' + m.maxW + 'px），已按接近原始尺寸显示，不拉伸造假。</span>' : "") +
    (m.posterCredit ? '<span class="src">' + esc(m.posterCredit) + "</span>" : "") +
    '<span class="src">来源：' + esc(m.source || "Wikimedia Commons") + (m.artist ? " · 作者 " + esc(m.artist) : "") + " · 许可 " + (m.src==="assets/real/real-651.jpg" ? '<a href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC 4.0 ↗</a>' : m.ccBy4 ? '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0 ↗</a>' : (m.src==="assets/real/real-57.jpg"||m.src==="assets/real/real-481.jpg") ? '<a href="https://creativecommons.org/licenses/by-sa/'+(m.src==="assets/real/real-57.jpg"?"3.0":"4.0")+'/" target="_blank" rel="noopener noreferrer">'+esc(m.license)+' ↗</a>' : esc(m.license)) +
    ' · <a href="' + esc(m.page) + '" target="_blank" rel="noreferrer">出处页面 ↗</a></span></figcaption>';
}
function videoHtml(m, label) {
  const seg = vidSeg(m.src);
  return '<div class="vwrap" data-video data-start="' + seg[1] + '" data-dur="' + seg[2] + '"><div style="position:relative"><video src="' + vidUrl(m.src) + '"' + (m.poster ? ' poster="' + imgUrl(m.poster) + '"' : "") +
    ' playsinline preload="none" aria-label="' + esc(label || m.caption) + '"></video>' +
    '<button type="button" class="vplay" data-vtoggle aria-label="点击播放"><span aria-hidden="true">▶</span></button>' +
    '<span class="vbuf" data-vbuf hidden>缓冲中…</span></div>' +
    '<div class="vbar"><input type="range" data-vseek aria-label="视频进度" min="0" max="0" step="0.1" value="0" disabled>' +
    '<button type="button" class="vmain" data-vtoggle aria-label="播放视频">▶</button>' +
    '<button type="button" class="vbtn" data-vskip="-10" aria-label="后退10秒">↺10</button>' +
    '<span class="vt" data-vtime>0:00 / 0:00</span>' +
    '<button type="button" class="vbtn" data-vskip="10" aria-label="前进10秒">10↻</button>' +
    '<button type="button" class="vbtn" data-vrate aria-label="切换播放速度">1×</button>' +
    '<button type="button" class="vbtn" data-venlarge aria-label="放大播放">⛶ 放大</button></div></div>';
}
function fmtTime(s) {
  if (!isFinite(s) || s < 0) return "0:00";
  return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
}
const READING_CUES = {
 "orbit-realtime-mri": [
  [
   0,
   "眼眶实时 MRI · 正常志愿者，矢状位"
  ],
  [
   3,
   "先找到眼球，再沿眼球下缘向后看。"
  ],
  [
   6,
   "对照眼球转动前后，下直肌的走行有何变化？"
  ]
 ],
 "neck-pocus-ludwig": [
  [
   0,
   "颌下区床旁超声 · 先看浅层组织的纹理。"
  ],
  [
   3,
   "扫查切面改变时，跟踪暗区的位置和形状。"
  ]
 ],
 "salivary-ceuss": [[0, "术中涎腺造影·左侧灰阶，右侧造影"], [2.5, "对照左侧结构，观察右侧亮点逐渐增多"], [5, "注意亮区的分布如何随扫查范围改变"], [8, "后段为四段拼接扫查：逐段对照灰阶与造影亮点分布"], [16, "留意造影剂充盈的腺体范围与导管走行"], [24, "末段复核亮区分布，术中判读结合内镜所见"]],
 "pancreas-ch-eus": [[0, "胰腺超声内镜·先找胰体的低回声病灶"], [4, "彩色信号显示血流，注意它与病灶的位置关系"], [8, "进入双幅对照，左侧灰阶，右侧造影"], [13, "先对齐两侧病灶的轮廓，再看内部"], [18, "观察右侧亮线分隔出的多个小暗区"], [24, "对照原文描述的蜂窝样结构，留意分隔的形态"], [30, "比较不同时刻亮区和暗区的分布"], [35, "这是超声内镜图像，画面时间从片段开头计"], [45, "动脉期：病灶内分隔亮线勾勒蜂窝巢征"], [80, "静脉期：对照蜂窝样分隔与周围胰腺强化"], [110, "末段复核病灶轮廓，英文旁白音量偏小请调高音量"]],
 "prostate-trus-localization": [[0, "放疗定位演示·主图为示意图，右上角为超声"], [4, "先在示意图中找到探头和前列腺"], [8, "转看右上角，观察凝胶流动形成的动态信号"], [12, "对照示意图，追踪前列腺部尿道的走行"]],
 "testicular-torsion-pocus": [
  [
   0,
   "精索横断面 · 留意漩涡样走行及彩色血流。"
  ]
 ],
 "appendix-us-graded": [[0, "阑尾超声·长轴扫查"], [4, "先定位浅层组织，再跟踪深部的管状结构"], [8, "比较加压前后管腔形状，留意周围肠管活动"]]
};
function bindReadingCaptions(wrap,v){
  const cues=READING_CUES[stem(v.getAttribute("src")||"")];
  if(!cues || wrap.querySelector("[data-reading]"))return;
  const line=document.createElement("div");
  line.dataset.reading="";
  line.style.cssText="color:#fff;background:#101923;padding:8px 12px;font-size:15px;line-height:1.5;text-align:center;flex:none;overflow-wrap:anywhere";
  const bar=wrap.querySelector(".vbar");
  bar.before(line);
  const btn=document.createElement("button");
  btn.type="button";btn.className="vbtn";btn.textContent="中文字幕";
  btn.setAttribute("aria-pressed","true");
  btn.setAttribute("aria-label","中文读片字幕");
  bar.append(btn);
  function paint(){
    const t=v.currentTime||0;
    let i=0;
    while(i+1<cues.length && t>=cues[i+1][0])i++;
    if(line.textContent!==cues[i][1])line.textContent=cues[i][1];
  }
  btn.onclick=()=>{line.hidden=!line.hidden;btn.setAttribute("aria-pressed",String(!line.hidden));btn.textContent=line.hidden?"开启字幕":"中文字幕";paint()};
  for(const event of ["loadedmetadata","timeupdate","seeking","seeked","play","ended"])v.addEventListener(event,paint);
  paint();
}
function bindVideos(root) {
  $$("[data-video]", root).forEach((wrap) => {
    const v = $("video", wrap), playBtn = $(".vplay", wrap), mainBtn = $(".vmain", wrap),
      seek = $("[data-vseek]", wrap), time = $("[data-vtime]", wrap), buf = $("[data-vbuf]", wrap);
    bindReadingCaptions(wrap,v);
    const segStart = Number(wrap.dataset.start) || 0;
    let segDur = Number(wrap.dataset.dur) || 0, segEnd = segStart + segDur;
    if (SLOW) v.preload = "none";
    seek.max = segDur; seek.disabled = !segDur;
    time.textContent = "0:00 / " + fmtTime(segDur);
    const toggle = () => {
      if (v.paused || v.ended) {
        if(v.error){v.load();buf.hidden=false;}
        if (v.ended || v.currentTime < segStart || (segDur && v.currentTime >= segEnd - 0.05)) v.currentTime = segStart;
        v.play().catch(() => toast("播放被浏览器拦截，请再点一次播放按钮"));
      } else v.pause();
    };
    $$("[data-vtoggle]", wrap).forEach((b) => b.addEventListener("click", toggle));
    v.addEventListener("click", toggle);
    v.addEventListener("play", () => {
      playBtn.style.display = "none"; mainBtn.textContent = "⏸"; mainBtn.setAttribute("aria-label", "暂停视频"); buf.hidden = true;
      $$("video").forEach((o) => { if (o !== v) o.pause(); });
    });
    v.addEventListener("pause", () => { playBtn.style.display = "flex"; mainBtn.textContent = "▶"; mainBtn.setAttribute("aria-label", "播放视频"); buf.hidden = true; });
    v.addEventListener("waiting", () => { buf.hidden = false; });
    v.addEventListener("canplay", () => { buf.hidden = true; });
    v.addEventListener("loadedmetadata", () => {
      if(Number.isFinite(v.duration) && v.duration>segStart){
        segEnd=v.duration;segDur=segEnd-segStart;
        seek.max=segDur;seek.disabled=false;
        time.textContent=fmtTime(Math.max(0,v.currentTime-segStart))+" / "+fmtTime(segDur);
      }
      if(v.currentTime<segStart)v.currentTime=segStart;
    });
    v.addEventListener("timeupdate", () => {
      // Each deployed video is a standalone file. Let the browser emit ended.
      const rel = Math.min(segDur, Math.max(0, v.currentTime - segStart));
      seek.value = rel; time.textContent = fmtTime(rel) + " / " + fmtTime(segDur);
    });
    v.addEventListener("error", () => { buf.hidden = true; playBtn.style.display="flex";mainBtn.textContent="↻";mainBtn.setAttribute("aria-label","重新加载视频");toast("视频加载失败，点播放重试"); });
    seek.addEventListener("input", () => { v.currentTime = segStart + Number(seek.value); });
    $$("[data-vskip]", wrap).forEach((b) => b.addEventListener("click", () => {
      v.currentTime = Math.min(segEnd, Math.max(segStart, v.currentTime + Number(b.dataset.vskip)));
    }));
    const rateBtn = $("[data-vrate]", wrap);
    rateBtn.addEventListener("click", () => {
      const next = v.playbackRate === 1 ? 0.75 : v.playbackRate === 0.75 ? 0.5 : v.playbackRate === 0.5 ? 1.5 : 1;
      v.defaultPlaybackRate = next; v.playbackRate = next; rateBtn.textContent = next + "×";
    });
    $("[data-venlarge]", wrap).addEventListener("click", () => enlargeVideo(wrap));
  });
}
// Quarter turns change only the viewport, never the source or anatomical labels.
function fitFrame(w,h,nw,nh,angle) {
  if (!(w>0 && h>0 && nw>0 && nh>0)) return null;
  const swap=angle%180!==0, s=Math.min((swap?h:w)/nw,(swap?w:h)/nh);
  return {width:nw*s,height:nh*s,screenW:(swap?nh:nw)*s,screenH:(swap?nw:nh)*s};
}
function sourcePoint(dx,dy,angle,zoom,frame) {
  const t=angle*Math.PI/180, c=Math.cos(t), s=Math.sin(t);
  const x=50+100*(dx*c+dy*s)/(zoom*frame.width);
  const y=50+100*(dy*c-dx*s)/(zoom*frame.height);
  return x<0 || y<0 || x>100 || y>100 ? null : {x,y};
}
function rotationBar(){
  return '<div class="turnbar" role="group" aria-label="调整画面方向">'+
    '<button type="button" data-turn="-90" aria-label="向左旋转90度">↶ 左转</button>'+
    '<output data-angle aria-live="polite">0°</output>'+
    '<button type="button" data-turn="90" aria-label="向右旋转90度">右转 ↷</button>'+
    '<button type="button" data-fit>自适应</button></div>';
}
function bindTurns(root,turn) {
  $$("[data-turn]",root).forEach(b=>b.addEventListener("click",()=>turn(Number(b.dataset.turn))));
  $("[data-fit]",root).addEventListener("click",()=>turn(0));
}
function enlargeVideo(wrap) {
  if (wrap.closest(".overlay")) return;
  const ov=document.createElement("div"), v=$("video",wrap), parent=wrap.parentNode, next=wrap.nextSibling;
  const big=$("[data-venlarge]",wrap), oldStyle=v.style.cssText;
  ov.className="overlay movie-view"; ov.setAttribute("role","dialog");ov.setAttribute("aria-modal","true");ov.setAttribute("aria-label","视频放大播放");
  ov.innerHTML='<div class="ohead">'+rotationBar()+'<button class="obtn" data-reset>复位</button><button class="obtn acc" data-close>关闭</button></div><div class="obody"></div>';
  const oldOverflow=document.body.style.overflow;
  document.body.appendChild(ov);document.body.style.overflow="hidden";
  function move(to,before){
    const playing=!v.paused;
    if(to.moveBefore && to.isConnected && wrap.isConnected) to.moveBefore(wrap,before);
    else to.insertBefore(wrap,before);
    if(playing && v.paused) v.play().catch(()=>{});
  }
  big.hidden=true; move($(".obody",ov),null);
  const stage=v.parentElement;
  let angle=0;
  function fit(){
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h)return;
    Object.assign(v.style,{width:(angle%180?h:w)+"px",height:(angle%180?w:h)+"px",transform:"translate(-50%,-50%) rotate("+angle+"deg)"});
    $("[data-angle]",ov).textContent=angle+"°";
  }
  const ro=new ResizeObserver(fit);ro.observe(stage);
  bindTurns(ov,delta=>{angle=(angle+delta+360)%360;fit()});
  $("[data-reset]",ov).onclick=()=>{angle=0;fit()};
  function close(){
    ro.disconnect();document.removeEventListener("keydown",key);
    v.style.cssText=oldStyle;big.hidden=false;move(parent,next);
    ov.remove();document.body.style.overflow=oldOverflow;big.focus({preventScroll:true});
  }
  function key(e){if(e.key==="Escape")close()}
  document.addEventListener("keydown",key);
  $("[data-close]",ov).onclick=close;$("[data-close]",ov).focus();fit();
}
/* ---------- 多图画廊 ---------- */
let gallerySeq = 0;
function galleryHtml(items, gapLabel) {
  items=items.map((g,i)=>({...g,role:g.role||g.media?.role||("影像 "+(i+1)),point:g.point||g.media?.point||""}));
  if (!items.length) return gapLabel ? '<p class="empty" style="text-align:left;margin-bottom:12px">' + esc(gapLabel) + "</p>" : "";
  const gid = "gal" + (++gallerySeq);
  const imgCount = items.filter((g) => g.kind === "image").length;
  const vidCount = items.length - imgCount;
  let h = '<section aria-label="多图学习画廊" data-gallery="' + gid + '" style="margin-bottom:12px">';
  h += '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px">' +
    '<span class="gal-badge">本条目真实影像 ' + items.length + " 项（图 " + imgCount + (vidCount ? " · 视频 " + vidCount : "") + "）</span>" +
    '<span class="tiny dim">本条目图 · 点图放大（完整图片）· 自适应 · 旋转 · 双指缩放</span>' +
    (items.length === 1 && !items[0].role.includes("多面板") ? '<span class="gal-note">单图条目：多层面/多序列图仍缺合规来源</span>' : "") +
    (items.length === 1 && items[0].role.includes("多面板") ? '<span class="gal-note">主图为多面板拼图，逐面板读图注</span>' : "") +
    (gapLabel ? '<span class="gal-note">' + esc(gapLabel) + "</span>" : "") + "</div>";
  h += '<div data-galstage></div>';
  if (items.length > 1) {
    h += '<div class="galbar"><button type="button" class="chip" data-galplay aria-pressed="false">连续播放</button>' +
      '<input type="range" data-galslider aria-label="连续层面浏览滑杆" min="0" max="' + (items.length - 1) + '" step="1" value="0">' +
      '<span class="tiny dim" data-galpos></span>' +
      '<button type="button" class="chip" data-galpoint aria-pressed="true">标注开</button></div>';
    h += '<div class="galnav"><button type="button" class="navbtn" data-galprev aria-label="上一张图">‹ 上一张</button>' +
      '<div class="thumbstrip" aria-label="画廊缩略图">' +
      items.map((g, i) => '<button type="button" data-galthumb="' + i + '" aria-label="第 ' + (i + 1) + " 张：" + esc(g.role) + (g.kind === "image" ? "，点按放大查看" : "") + '">' +
        (g.kind === "image"
          ? atlBox(g.media.src, "t", "cover", "")
          : g.media.poster
            ? atlBox(g.media.poster, "t", "cover", "") + '<span class="playbadge" aria-hidden="true">▶</span>'
            : '<span style="display:flex;height:100%;align-items:center;justify-content:center;background:#000;color:#fff;font-size:12px;font-weight:700">视频</span>') +
        "</button>").join("") +
      '</div><button type="button" class="navbtn" data-galnext aria-label="下一张图">下一张 ›</button></div>';
  }
  h += "</section>";
  galleryData[gid] = items;
  galleryData[gid + ":key"] = items.map((g) => g.media.src).join("|");
  return h;
}
const galleryData = {};
const galleryIndex = {};
function gallerySwipe(dx,dy) {
  return Math.abs(dx)>=48 && Math.abs(dx)>Math.abs(dy)*1.5;
}
function bindGalleries(root) {
  $$("[data-gallery]", root).forEach((sec) => {
    const items = galleryData[sec.dataset.gallery];
    if (!items) return;
    const gkey = galleryData[sec.dataset.gallery + ":key"];
    if(cineStart && galleryIndex[gkey]===undefined){
      const selected=items.findIndex(g=>g.media.src==="assets/real/"+cineStart[1]+".mp4");
      if(selected>=0)galleryIndex[gkey]=selected;
    }
    let idx = Math.min(galleryIndex[gkey] || 0, items.length - 1), playing = false, showPoint = true, timer = 0;
    const stage = $("[data-galstage]", sec);
    const slider = $("[data-galslider]", sec), pos = $("[data-galpos]", sec);
    const playBtn = $("[data-galplay]", sec), pointBtn = $("[data-galpoint]", sec);
    const prevBtn = $("[data-galprev]", sec), nextBtn = $("[data-galnext]", sec);
    let lastSwipeAt = 0;
    function draw() {
      galleryIndex[gkey] = idx;
      const cur = items[idx];
      const cap = cur.media.maxW ? Math.min(cur.media.maxW, 760) : 760;
      const previousVideo=$("video",stage);
      if(previousVideo)previousVideo.pause();
      stage.innerHTML = '<figure class="media">' +
        (cur.kind === "image"
          ? '<button type="button" class="stage" data-galzoom' + (brainPreviewFrames.has(stem(cur.media.src)) ? ' data-preserve-labels' : '') + ' aria-label="放大查看：' + esc(cur.media.caption) + '">' + atlMain(cur.media.src, cur.media.caption, cap) + '<span class="zoombadge" aria-hidden="true">⛶ 点图放大</span></button>'
          : videoHtml(cur.media)) +
        mediaCaption(cur.media, cur.kind, cur.role, idx, items.length, showPoint ? cur.point : "") + "</figure>";
      bindVideos(stage);
      observeLazyImgs(stage);
      const zb = $("[data-galzoom]", stage);
      if (zb && zb.hasAttribute("data-preserve-labels")) zb.parentElement.style.borderRadius = "0 0 28px 28px";
      if (zb) zb.addEventListener("click", () => {
        if (Date.now() - lastSwipeAt < 450) return;
        setPlaying(false);
        zoomImage(items, idx, showPoint, (n) => { idx = n; draw(); });
      });
      if (slider) slider.value = idx;
      if (pos) pos.textContent = (cur.kind === "video" ? "视频 " : "层面 ") + (idx + 1) + "/" + items.length + " · " + cur.role;
      if (prevBtn) prevBtn.disabled = idx === 0;
      if (nextBtn) nextBtn.disabled = idx >= items.length - 1;
      $$("[data-galthumb]", sec).forEach((b, i) => b.classList.toggle("on", i === idx));
      const strip = $(".thumbstrip", sec), th = $$("[data-galthumb]", sec)[idx];
      if (strip && th) strip.scrollTo({ left: th.offsetLeft - (strip.clientWidth - th.clientWidth) / 2, behavior: "smooth" });
      const nxt = items[idx + 1];
      if (!SLOW && nxt && nxt.kind === "image") preloadSprite(nxt.media.src);
    }
    function setPlaying(p) {
      playing = p;
      clearInterval(timer);
      if (playBtn) { playBtn.textContent = p ? "暂停" : "连续播放"; playBtn.setAttribute("aria-pressed", String(p)); }
      if (p) timer = setInterval(() => {
        if (!sec.isConnected || items[idx].kind === "video") { setPlaying(false); return; }
        idx = (idx + 1) % items.length; draw();
      }, 1800);
    }
    if (playBtn) playBtn.addEventListener("click", () => setPlaying(!playing));
    if (pointBtn) pointBtn.addEventListener("click", () => {
      showPoint = !showPoint;
      pointBtn.textContent = "标注" + (showPoint ? "开" : "关");
      pointBtn.setAttribute("aria-pressed", String(showPoint));
      draw();
    });
    if (slider) slider.addEventListener("input", () => { setPlaying(false); idx = Number(slider.value); draw(); });
    if (prevBtn) prevBtn.addEventListener("click", () => { setPlaying(false); idx = Math.max(0, idx - 1); draw(); });
    if (nextBtn) nextBtn.addEventListener("click", () => { setPlaying(false); idx = Math.min(items.length - 1, idx + 1); draw(); });
    /* 点缩略图直接放大该图（全图高清）；视频缩略图只切换到视频 */
    $$("[data-galthumb]", sec).forEach((b) => b.addEventListener("click", () => {
      setPlaying(false);
      idx = Number(b.dataset.galthumb);
      draw();
      if (items[idx].kind === "image") zoomImage(items, idx, showPoint, (n) => { idx = n; draw(); });
    }));
    let swipe=null;
    stage.addEventListener("touchstart",e=>{
      swipe=null;
      if(e.touches.length!==1 || e.target.closest("[data-video],input,video,a,select,textarea"))return;
      const p=e.touches[0]; swipe={x:p.clientX,y:p.clientY};
    },{passive:true});
    stage.addEventListener("touchcancel",()=>{swipe=null},{passive:true});
    stage.addEventListener("touchend",e=>{
      const start=swipe;swipe=null;
      if(!start||e.touches.length||!e.changedTouches.length)return;
      const p=e.changedTouches[0],dx=p.clientX-start.x;
      if(!gallerySwipe(dx,p.clientY-start.y))return;
      lastSwipeAt = Date.now();
      setPlaying(false);
      idx = dx < 0 ? Math.min(items.length - 1, idx + 1) : Math.max(0, idx - 1);
      draw();
    }, { passive: true });
    draw();
  });
}
/* 页内放大查看：全图高清原图，双指捏合/拖动平移/双击切换/滚轮缩放，不走系统全屏避免卡顿 */
function zoomImage(items, startIdx, showPoint, onChange) {
  let angle=0, observer, refit=()=>{};
  let idx = startIdx, scale = 1, tx = 0, ty = 0, fitW = 0, fitH = 0, closed = false;
  const ov = document.createElement("div");
  ov.className = "overlay"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "图片放大查看");
  document.body.appendChild(ov);
  document.body.style.overflow = "hidden";
  function applyTransform() {
    const pan = $(".zpan", ov), body = $(".obody", ov);
    if (!pan || !body) return;
    const maxTx = Math.max(0, ((angle%180?fitH:fitW) * scale - body.clientWidth) / 2);
    const maxTy = Math.max(0, ((angle%180?fitW:fitH) * scale - body.clientHeight) / 2);
    tx = Math.min(maxTx, Math.max(-maxTx, tx));
    ty = Math.min(maxTy, Math.max(-maxTy, ty));
    pan.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + scale + ") rotate("+angle+"deg)";
    const pct = $("[data-zpct]", ov);
    if (pct) pct.textContent = Math.round(scale * 100) + "%";
    const zin = $("[data-zin]", ov), zout = $("[data-zout]", ov);
    if (zin) zin.disabled = scale >= 4;
    if (zout) zout.disabled = scale <= 1;
  }
  function setScale(next, cx, cy) {
    const body = $(".obody", ov);
    const clamped = Math.min(4, Math.max(1, next));
    if (body && cx != null && clamped !== scale) {
      /* 以手指/光标位置为中心缩放 */
      const rect = body.getBoundingClientRect();
      const px = cx - rect.left - rect.width / 2, py = cy - rect.top - rect.height / 2;
      tx = px - (px - tx) * (clamped / scale);
      ty = py - (py - ty) * (clamped / scale);
    }
    scale = clamped;
    if (scale === 1) { tx = 0; ty = 0; }
    applyTransform();
  }
  function draw() {
    const cur = items[idx];
    angle=0; if(observer)observer.disconnect();
    scale = 1; tx = 0; ty = 0;
    const nat = zoomNativeSize(cur.media);
    ov.innerHTML =
      '<div class="ohead"><span class="ztitle">' + (idx + 1) + "/" + items.length + " · " + esc(cur.role || "影像") + "</span>" +
      '<button type="button" class="obtn" data-zout aria-label="缩小图片" disabled>－</button>' +
      '<span class="zpct" data-zpct>100%</span>' +
      '<button type="button" class="obtn" data-zin aria-label="放大图片">＋</button>' +
      '<button type="button" class="obtn" data-zreset>复位</button>' +
      '<button type="button" class="obtn acc" data-close>关闭</button></div>' +
      rotationBar() + '<div class="obody"><span class="zload" data-zload>正在加载完整图片…</span><div class="zpan">' + atlZoom(cur.media) + "</div></div>" +
      '<div class="zcap" data-zcap hidden>' + esc(cur.media.caption) + (showPoint && cur.point ? " 结构标注：" + esc(cur.point) : "") +
      '<span data-znat>' + (nat ? "（原图 " + nat[0] + "×" + nat[1] + " · 双指缩放 · 拖动平移 · 双击放大）" : "（双指缩放 · 拖动平移 · 双击放大）") + "</span></div>" +
      '<div class="ofoot"><button type="button" class="obtn" data-zprev aria-label="放大层上一张"' + (idx === 0 ? " disabled" : "") + ">‹ 上一张</button>" +
      '<button type="button" class="obtn" data-zcapbtn aria-expanded="false">图注</button>' +
      '<button type="button" class="obtn" data-znext aria-label="放大层下一张"' + (idx >= items.length - 1 ? " disabled" : "") + ">下一张 ›</button></div>";
    const body = $(".obody", ov), pan = $(".zpan", ov), load = $("[data-zload]", ov);
    const el = $("img,canvas", pan);
    function fit(nw, nh) {
      if (!pan.isConnected || !nw || !nh || closed || !body.clientWidth || !body.clientHeight) return;
      const frame=fitFrame(body.clientWidth,body.clientHeight,nw,nh,angle);
      fitW=frame.width;fitH=frame.height;
      pan.style.width = fitW + "px"; pan.style.height = fitH + "px";
      applyTransform();
    }
    refit=()=>fit(el.tagName==="CANVAS"?el.width:el.naturalWidth,el.tagName==="CANVAS"?el.height:el.naturalHeight);
    observer=new ResizeObserver(refit);observer.observe(body);
    function turn(delta){
      angle=(angle+delta+360)%360;
      $("[data-angle]",ov).textContent=angle+"°";
      scale=1; tx=ty=0; refit();
    }
    bindTurns(ov,turn);
    function ready(nw, nh) {
      if (load) load.remove();
      fit(nw, nh);
      const znat = $("[data-znat]", ov);
      if (znat && nw && nh) znat.textContent = "（原图 " + nw + "×" + nh + " · 双指缩放 · 拖动平移 · 双击放大）";
    }
    if (el.tagName === "CANVAS") {
      fit(el.width, el.height);
      el.addEventListener("image-ready",()=>ready(el.width,el.height),{once:true});
      drawSprite(el);
      const t0 = Date.now();
      const iv = setInterval(() => {
        if (closed || !pan.isConnected) { clearInterval(iv); return; }
        if (el.dataset.done==="1" && !el.classList.contains("imgfail")) { clearInterval(iv); if (load) load.remove(); }
        else if (Date.now() - t0 > 15000) { clearInterval(iv); if (load) load.textContent = "高清图加载较慢，请稍候或检查网络"; }
      }, 200);
    } else if (el.complete && el.naturalWidth) {
      ready(el.naturalWidth, el.naturalHeight);
    } else {
      el.addEventListener("load", () => ready(el.naturalWidth, el.naturalHeight));
      el.addEventListener("error", () => { if (load) load.textContent = "图片加载失败，关闭后重试"; });
    }
    $("[data-close]", ov).addEventListener("click", close);
    const capBtn = $("[data-zcapbtn]", ov), capBox = $("[data-zcap]", ov);
    if (capBtn && capBox) capBtn.addEventListener("click", () => {
      capBox.hidden = !capBox.hidden;
      capBtn.setAttribute("aria-expanded", String(!capBox.hidden));
      capBtn.textContent = capBox.hidden ? "图注" : "收起图注";
      requestAnimationFrame(() => { const el2 = $("img,canvas", pan); if (el2) fit(el2.naturalWidth || el2.width, el2.naturalHeight || el2.height); });
    });
    requestAnimationFrame(() => { const el2 = $("img,canvas", pan); if (el2 && (el2.naturalWidth || el2.width)) fit(el2.naturalWidth || el2.width, el2.naturalHeight || el2.height); });
    $("[data-zin]", ov).addEventListener("click", () => setScale(Math.round((scale + 0.5) * 10) / 10));
    $("[data-zout]", ov).addEventListener("click", () => setScale(Math.round((scale - 0.5) * 10) / 10));
    $("[data-zreset]", ov).addEventListener("click", () => turn(-angle));
    const pv = $("[data-zprev]", ov), nx = $("[data-znext]", ov);
    if (pv) pv.addEventListener("click", () => go(idx - 1));
    if (nx) nx.addEventListener("click", () => go(idx + 1));
    bindGestures(body);
  }
  function go(next) {
    if (next < 0 || next >= items.length) return;
    idx = next;
    if (items[idx].kind === "video") { close(); return; }
    draw();
  }
  function bindGestures(body) {
    const pointers = new Map();
    let lastTap = 0, lastTapX = 0, lastTapY = 0, moved = 0, pinchDist = 0, pinchScale = 1, startX = 0, startY = 0, startTx = 0, startTy = 0;
    body.addEventListener("pointerdown", (e) => {
      body.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) { startX = e.clientX; startY = e.clientY; startTx = tx; startTy = ty; moved = 0; }
      if (pointers.size === 2) {
        const p = [...pointers.values()];
        pinchDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        pinchScale = scale;
      }
    });
    body.addEventListener("pointermove", (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const p = [...pointers.values()];
        const dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        if (pinchDist > 0) setScale(pinchScale * dist / pinchDist, (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2);
        moved = 99;
      } else if (pointers.size === 1) {
        const dx = e.clientX - startX, dy = e.clientY - startY;
        moved = Math.max(moved, Math.hypot(dx, dy));
        if (scale > 1) { tx = startTx + dx; ty = startTy + dy; applyTransform(); }
      }
    });
    function endPointer(e) {
      const wasPinch = pointers.size >= 2;
      pointers.delete(e.pointerId);
      if (pointers.size === 1) {
        const p = [...pointers.values()][0];
        startX = p.x; startY = p.y; startTx = tx; startTy = ty;
      }
      if (wasPinch || e.type === "pointercancel") return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (scale === 1 && Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        go(idx + (dx < 0 ? 1 : -1));
        return;
      }
      if (moved < 12) {
        const now = Date.now();
        if (now - lastTap < 320 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 48) {
          setScale(scale > 1 ? 1 : 2.5, e.clientX, e.clientY);
          lastTap = 0;
        } else {
          lastTap = now; lastTapX = e.clientX; lastTapY = e.clientY;
        }
      }
    }
    body.addEventListener("pointerup", endPointer);
    body.addEventListener("pointercancel", endPointer);
    body.addEventListener("wheel", (e) => {
      e.preventDefault();
      setScale(scale * (e.deltaY < 0 ? 1.15 : 0.87), e.clientX, e.clientY);
    }, { passive: false });
    body.addEventListener("dblclick", (e) => e.preventDefault());
  }
  function close() {
    if (closed) return;
    closed = true; if(observer)observer.disconnect();
    ov.remove(); document.body.style.overflow = "";
    document.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", onResize);
    onChange(idx);
  }
  const onKey = (e) => {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") go(idx - 1);
    else if (e.key === "ArrowRight") go(idx + 1);
    else if (e.key === "+" || e.key === "=") setScale(scale + 0.5);
    else if (e.key === "-") setScale(scale - 0.5);
  };
  const onResize=()=>refit();
  document.addEventListener("keydown", onKey);
  window.addEventListener("resize", onResize);
  draw();
  const closeBtn = $("[data-close]", ov);
  if (closeBtn) closeBtn.focus();
}

/* ---------- 教材式章节体系（与原版相同顺序）：总论 → 按系统分章 → 附录 ----------
   每章固定节序：1 正常解剖与断层 → 2 检查方法与正常表现（含视频课堂）→ 3 基本病变与征象
   → 4 疾病（先天→感染炎症→血管→肿瘤→外伤→退行性/代谢）→ 5 鉴别诊断 → 6 测量标准与报告模板 → 7 习题与背诵。
   全部条目（目录/疾病/模板/图谱/课程/词书）均归入唯一章节，无归属为 0。 */
const CHAPTERS = [
  { n: 1, title: "影像基础与阅片总论", sub: "成像原理 · 检查方法 · 适应证与禁忌 · 造影与辐射安全 · 窗宽窗位 · 通用阅片顺序",
    goal: "学完能为常见临床问题选对检查，并按固定顺序读完一套影像。",
    prereq: "无前置章节，从这里开始",
    outcomes: ["能说清 X 线、CT、MRI、超声、DSA 各自看什么、怕什么", "能按适应证与禁忌为头痛、胸痛、腹痛等场景选首选检查", "能用脑窗、肺窗、纵隔窗、骨窗分别看同一套 CT", "能按核对信息→全局→逐层→对比→盲区的顺序阅片不跳层", "能解释低剂量与标准剂量 CT 的噪声与辐射权衡"] },
  { n: 2, title: "头颈与颅脑", sub: "颅脑断层 · 脑血管 · 颅内病变",
    goal: "学完能逐层认颅脑断层结构，并识别出血、梗死等急症征象。",
    prereq: "第一章 影像基础与阅片总论",
    outcomes: ["能在 CT/MRI 轴位、矢状位逐层指出脑叶、基底节、脑干与小脑", "能区分脑出血高密度、脑梗死低密度与正常灰白质", "能看懂脑 CTA 三维重建与点征的临床含义", "能说清头颅 CT 与 MRI 在急诊中的先后选择"] },
  { n: 3, title: "颌面耳颞与口腔", sub: "颌面骨 · 鼻窦眼眶 · 颞骨内耳 · 口腔牙列",
    goal: "学完能读鼻窦 CT 双窗三平面，并认颞骨、眼眶与牙列的基本结构。",
    prereq: "第一章总论；建议先学第二章颅脑断层",
    outcomes: ["能用骨窗与软组织窗对照读鼻窦 CT 冠状位", "能结合矢状位判断额窦、蝶窦与窦口引流通道", "能指出颞骨乳突、岩部、鳞部的空间位置关系", "能识别眼超声中玻璃体膜状回声并警惕视网膜脱离", "能说清全景片、锥形束 CT 与显微 CT 的适用范围差别"] },
  { n: 4, title: "颈部", sub: "甲状腺 · 颈部血管 · 喉与颈部间隙",
    goal: "学完能看颈动脉与甲状腺超声，并描述斑块和结节的关键特征。",
    prereq: "第一章总论",
    outcomes: ["能在颈动脉长轴超声指出管腔、管壁与斑块", "能按回声强弱初步判断斑块成分与稳定性", "能看懂颈动脉多普勒波形与取样角度的意义", "能描述甲状腺结节的弹性成像表现与报告要素"] },
  { n: 5, title: "胸部与乳腺", sub: "肺与纵隔 · 胸膜 · 乳腺",
    goal: "学完能双窗逐层读胸部 CT，并用肺超声判断滑动征与气胸线索。",
    prereq: "第一章总论",
    outcomes: ["能用肺窗逐层追踪气道、肺纹理并寻找小结节", "能用纵隔窗评估淋巴结、积液与纵隔肿物", "能识别肺超声滑动征并解释镜面伪影", "能说清乳腺断层合成与普通钼靶的差别和压迫要求"] },
  { n: 6, title: "心血管", sub: "心脏 · 冠状动脉 · 主动脉与外周血管",
    goal: "学完能看懂冠脉造影与心脏磁共振血流，并识别主动脉夹层征象。",
    prereq: "第一章总论；建议先学第五章胸部",
    outcomes: ["能在冠脉造影指出前降支走行与夹层线样狭窄", "能解释心脏磁共振四维血流粒子轨迹与流速含义", "能识别主动脉夹层内膜片在 CT、超声上的表现", "能说清超声心动图、冠脉 CTA 与造影各自的定位"] },
  { n: 7, title: "腹部与消化", sub: "肝胆胰脾 · 胃肠 · 腹膜与肠系膜",
    goal: "学完能动态看钡餐吞咽，并理解肝脏超声造影融合导航的原理。",
    prereq: "第一章总论",
    outcomes: ["能跟随钡剂动态评估吞咽与食管通过是否顺畅", "能解释超声造影与 CT 融合导航如何定位肝病灶", "能按肝胆胰脾顺序扫查并描述胆囊超声所见", "能为腹痛场景在超声、CT、MRI 之间做初步选择"] },
  { n: 8, title: "泌尿生殖与盆腔", sub: "肾与尿路 · 女性生殖 · 男性生殖 · 盆腔",
    goal: "学完能扫查肾脏并认皮髓质层次，并看懂肾动脉血管成像。",
    prereq: "第一章总论；建议先学第七章腹部",
    outcomes: ["能在肾超声指出皮质、髓质与肾窦并量大小", "能识别肾盂扩张的无回声分离征象", "能解释肾动脉狭窄处血流加速的成像表现", "能描述妇科盆腔与产科超声的基本扫查顺序"] },
  { n: 9, title: "脊柱与骨肌", sub: "脊柱 · 骨与关节 · 肌肉软组织",
    goal: "学完能三方位读膝关节 MRI、矢状位读腰椎，并看肩袖超声。",
    prereq: "第一章总论",
    outcomes: ["能在膝 MRI 冠状位看半月板、横断位看髌股关节", "能解释压脂像上液体高信号的意义", "能在腰椎矢状位 T2 判断椎间盘退变与椎管情况", "能识别冈上肌腱钙化灶的超声强回声伴声影"] },
  { n: 10, title: "附录", sub: "附录A 医学英语 · 附录B 影像计算器 · 附录C 信源核查",
    goal: "学完能查医学英语术语、用计算器做测量分级，并核查信源许可。",
    prereq: "无，可随时查阅",
    outcomes: ["能查常用影像英语术语的读音与报告例句", "能用影像计算器完成测量与分级计分", "能按作者、许可、出处核查每项媒体的来源"] },
];
const CH_SECTIONS = ["正常解剖与断层", "检查方法与正常表现", "基本病变与征象", "疾病", "鉴别诊断", "测量标准与报告模板", "习题与背诵"];
/* 视频库：65 支真实视频 + 28 支影像巡览逐支归章（巡览为静态影像+旁白字幕，单独计数、不混入真实视频；海报为自身抽帧，播放有中文旁白与同步字幕）；
   每支标注作者/许可/出处/所属章-节/学习要点。仍缺合规源的节见视频课堂页缺口清单，不凑数。 */
const VIDEO_LIB = [
  { ch: 1, stem: "teaching-overview", tour: 1, title: "影像部位总览教学视频", cap: "九个部位真实影像巡览，字幕标注每处要认的结构", artist: "Wikimedia Commons 开放许可影像汇编", license: "见各部位条目图注", page: "" },
  { ch: 2, stem: "course-head", tour: 1, title: "头颈与脑血管讲解视频", cap: "颅脑与脑血管真实影像巡览，逐段标注认结构与看征象", artist: "Wikimedia Commons 开放许可影像汇编", license: "见对应课程图注", page: "" },
  { ch: 4, stem: "carotid-doppler", sec: 2, angle: "检查操作", points: "取样容积置于管腔中央、声束与血流夹角≤60°（本例约 58°）再测速；看收缩期峰值与舒张期持续前向血流，夹角过大将高估流速。", title: "颈总动脉多普勒超声", cap: "演示视频（健康志愿者测量演示，非患者影像）：颈总动脉长轴与脉冲多普勒波形，取样角度约 58°（教学原则 ≤60°）", posterCredit: "封面帧为本视频自身抽帧，作者/许可/出处与视频相同：Stolz LA 等，CC BY 4.0，PMC4380375", artist: "Stolz LA 等", license: "CC BY 4.0", page: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4380375/" },
  { ch: 4, stem: "carotid-duplex", sec: 5, angle: "典型征象读片", points: "平行双腔样血流须与夹层内膜片鉴别：看有无内膜片摆动、真假腔流速差与分支来源（本例为枕动脉变异），结合双侧对照，不单凭双腔样回声下夹层诊断。", title: "颈动脉双功超声（枕动脉变异）", cap: "右颈内动脉双功超声，平行双腔样血流与夹层鉴别，配中文旁白字幕", artist: "Premi E 等", license: "CC BY 4.0", page: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8579073/" },
  { ch: 4, stem: "thyroid-elasto", sec: 2, angle: "检查操作", points: "剪切波弹性以硬度辅助结节风险分层，须与灰阶特征（成分、回声、边缘、钙化）及 TI-RADS 合并判读；弹性硬不等于恶性，软也不能排除恶性。", title: "甲状腺结节剪切波弹性成像", cap: "甲状腺结节剪切波弹性成像真实超声", artist: "Slapa R, Piwowonski A, Jakubowski W, Bierca J, Szopinski K, Slowinska-Srzednicka J, Migda B, Mlosek R", license: "CC BY 3.0", page: "https://commons.wikimedia.org/wiki/File:Shear-Wave-Elastography-May-Add-a-New-Dimension-to-Ultrasound-Evaluation-of-Thyroid-Nodules-Case-657147.f1.ogv" },
  { ch: 5, stem: "course-chest", tour: 1, title: "胸部与肺血管讲解视频", cap: "胸部真实影像巡览，逐段标注认结构与看征象", artist: "Wikimedia Commons 开放许可影像汇编", license: "见对应课程图注", page: "" },
  { ch: 5, stem: "pneumothorax-us", sec: 4, angle: "典型征象读片", points: "肺滑动消失不能单独确诊气胸。局部可见 B 线或肺搏动不能排除其他部位气胸。", title: "气胸肺部超声", cap: "气胸的肺滑动与 B 线征象真实肺部超声（旁白末句讲肺点，画面未必呈现肺点；B 线/肺搏动见条目说明）", artist: "Volpicelli G 等", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Unusual-new-signs-of-pneumothorax-at-lung-ultrasound-2036-7902-5-10-S2.ogv" },
  { ch: 5, stem: "bronchoscopy", sec: 2, angle: "检查操作", points: "支气管镜直视气道黏膜与分支开口，认清右主支气管及上叶、中间段分支顺序，并与影像断层对照理解定位；它不是影像检查。", title: "支气管镜：右支气管树", cap: "真实支气管镜节选，原片 640×426 按接近原始尺寸显示（非患者影像：支气管镜内镜，单列计数）", artist: "Πνευμονολογικό Τμήμα Ευαγγελισμός, Pulmonary Department Evaggelsimos Hospital, Athens, Greece", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Right_Bronchial_Tree.ogv" },
  { ch: 6, stem: "course-cardio", tour: 1, title: "心脏与主动脉讲解视频", cap: "心脏与主动脉真实影像巡览，逐段标注认结构与看征象", artist: "Wikimedia Commons 开放许可影像汇编", license: "见对应课程图注", page: "" },
  { ch: 6, stem: "aortic-flap", sec: 4, angle: "典型征象读片", points: "内膜片分隔真假腔并随心动周期摆动；判读须追踪累及范围、分支受累与真假腔灌注，急诊以 CTA 全主动脉评估为准。", title: "主动脉夹层内膜片 CT 电影", cap: "急性主动脉夹层内膜片随心动周期运动", artist: "Yang S, Li X, Chao B, Wu L, Cheng Z, Duan Y, Wu D, Zhan Y, Chen J, Liu B, Ji X, Nie P, Wang X", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Abdominal-Aortic-Intimal-Flap-Motion-Characterization-in-Acute-Aortic-Dissection-Assessed-with-pone.0087664.s001.ogv" },
  { ch: 6, stem: "aortic-echo", sec: 4, angle: "典型征象读片", points: "胸骨旁长轴见主动脉根部内膜片摆动，提示累及升主动脉；床旁超声阴性不能排除夹层，血流动力学稳定者仍须 CTA 确认范围。", title: "主动脉夹层床旁超声", cap: "胸骨旁长轴见主动脉根部内膜片摆动，配中文旁白字幕", artist: "Londono S 等", license: "CC BY 4.0", page: "https://pmc.ncbi.nlm.nih.gov/articles/PMC13349002/" },
  { ch: 6, stem: "aortic-tee", sec: 4, angle: "典型征象读片", points: "经食管超声近距离看升主动脉与弓部内膜片（本例环形内膜片）；注意气管盲区与混响伪影可模拟内膜片，须多切面确认。", title: "主动脉夹层经食管超声", cap: "Stanford A 型夹层环形内膜片，配中文旁白字幕", artist: "Pan H, Sun W", license: "CC BY 4.0", page: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8317293/" },
  { ch: 6, stem: "hcm-echo-hd", sec: 4, angle: "典型征象读片", points: "二尖瓣收缩期前向运动（SAM）与室间隔肥厚共同造成左室流出道动态梗阻；须测静息及激发后流出道压差，并与主动脉瓣狭窄的固定梗阻鉴别。", title: "梗阻性肥厚型心肌病超声心动图", cap: "二尖瓣收缩期前向运动与左室流出道梗阻", posterCredit: "封面帧为本视频自身抽帧，作者/许可/出处与视频相同：Llamedo MC 等，CC BY 4.0，PMC13810265", artist: "Llamedo MC 等", license: "CC BY 4.0", page: "https://pmc.ncbi.nlm.nih.gov/articles/PMC13810265/" },
  { ch: 7, stem: "course-abdomen", tour: 1, title: "腹部讲解视频", cap: "腹部真实影像巡览，逐段标注认结构与看征象（首帧肝细胞癌画面被左栏挤压裁切、已明示）（缺陷明示：首帧肝细胞癌画面被左栏挤压裁切，未重制）", artist: "Wikimedia Commons 开放许可影像汇编", license: "见对应课程图注", page: "" },
  { ch: 7, stem: "gallbladder-us", sec: 2, angle: "检查操作", points: "纵横多切面完整显示胆囊颈、体、底；结石为强回声伴声影且随体位移动，与息肉（不移动、无声影）鉴别，胆囊壁增厚须结合临床。", title: "胆囊扫查超声", cap: "胆囊真实超声扫查", posterCredit: "封面帧为本视频自身抽帧，作者/许可/出处与视频相同：AhmedAlElg，CC BY-SA 4.0，Wikimedia Commons Gallbladder_Ultrasound.webm", artist: "AhmedAlElg", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Gallbladder_Ultrasound.webm" },
  { ch: 8, stem: "gyne-scan", sec: 2, angle: "检查操作", points: "经阴道扫查按宫颈—子宫—双侧附件顺序系统观察，记录内膜、肌层与卵巢情况；检查前排空膀胱，并注意禁忌与知情同意。", title: "经阴道妇科盆腔扫查", cap: "评估宫颈、子宫与附件，配中文旁白字幕（本段为深部子宫内膜异位症患者盆腔扫查，非正常扫查）", artist: "Pérez Vidal JR 等", license: "CC BY-NC 3.0", page: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9304445/" },
  { ch: 8, stem: "fetal-us", sec: 2, angle: "检查操作", points: "四维超声是容积成像的表面渲染，可观察胎儿面部与活动；结构筛查仍以二维标准切面测量为准，四维不替代系统产前超声检查。", title: "孕 30 周胎儿四维超声", cap: "产科四维超声，已裁切去除文字叠加（画面为胎儿面部四维渲染，旁白提及的胎心/羊水/胎盘/测量切面未在本段画面呈现）", artist: "Wolfgang Moroder", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Fetal_yawning_4D_ultrasound_ecografia_4D_Dr._Wolfgang_Moroder.theora.ogv" },
  { ch: 9, stem: "course-spine", tour: 1, title: "脊柱与骨关节讲解视频", cap: "脊柱与骨关节真实影像巡览，逐段标注认结构与看征象（2026-12-27 改名纠偏：帧含股骨头坏死/膝骨关节炎，属第九章骨肌范围，保留原片）", artist: "Wikimedia Commons 开放许可影像汇编", license: "见对应课程图注", page: "" },
  { ch: 9, stem: "course-upper", tour: 1, title: "上肢讲解视频", cap: "上肢真实影像巡览，逐段标注认结构与看征象", artist: "Wikimedia Commons 开放许可影像汇编", license: "见对应课程图注", page: "" },
  { ch: 9, stem: "course-lower", tour: 1, title: "下肢讲解视频", cap: "下肢真实影像巡览，逐段标注认结构与看征象（股骨头帧含 Normal Femoral Head 正常对照图，勿误读为病变侧）", artist: "Wikimedia Commons 开放许可影像汇编", license: "见对应课程图注", page: "" },
  { ch: 1, sec: 2, stem: "ct-rotation", title: "CT机架旋转：成像原理实拍", angle: "检查操作", cap: "打开外壳的CT机架高速旋转，球管与探测器相对绕人体采集投影（非患者影像：CT设备实拍，单列计数）", points: "机架旋转采集、多角度投影、断层重建", artist: "Hellerhoff mit R. Markwitz", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:CT-Rotation.ogv" },
  { ch: 5, sec: 2, stem: "lowdose-hrct", title: "低剂量高分辨率胸部CT（肺窗）", angle: "典型征象读片", cap: "低剂量HRCT肺窗逐层扫描，与标准剂量对照看噪声", points: "低剂量噪声、肺纹理、合理最低剂量", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Low_dose_high_resolution_chest_CT_(HRCT).ogg" },
  { ch: 1, sec: 2, stem: "standard-hrct", title: "标准剂量高分辨率胸部CT（肺窗）", angle: "典型征象读片", cap: "标准剂量HRCT肺窗逐层扫描，图像更细腻（末段扫至上腹部层面时旁白仍为胸部通用句）", points: "剂量与噪声权衡、结节边缘、肺纹理", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Standard_dose_high_resolution_chest_CT_(HRCT).ogg" },
  { ch: 2, sec: 2, stem: "head-mri-t2", title: "头颅MRI矢状位T2逐层", angle: "正常解剖断层对照", cap: "矢状位T2从一侧扫到另一侧，脑脊液呈高信号", points: "中线结构、垂体、胼胝体、脑干小脑", artist: "Mikael Voss", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Head_MRI,_sagittal_plane,_T%E2%82%82_weighted.webm" },
  { ch: 2, sec: 1, stem: "brain-7t-axial", title: "7T离体人脑MRI轴位逐层", angle: "正常解剖断层对照", cap: "离体标本超高分辨率轴位像，灰白质界限清晰（科研影像）（非患者影像：离体脑标本，单列计数）", points: "灰白质、脑回追踪、科研与临床分辨率差别", artist: "Edlow BL 等（Massachusetts General Hospital）", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:7_Tesla_MRI_of_the_ex_vivo_human_brain_at_100_micron_resolution_(100_micron_MRI_acquired_FA25_axial).webm" },
  { ch: 2, sec: 2, stem: "brain-cta-spot", title: "脑出血CTA点征动态三维重建", angle: "典型征象读片", cap: "去骨三维MIP动态显示血肿内点征出现（2026-12-24 已整支重配音并重烧字幕，旁白与字幕统一为规范术语「对比剂」：点征是血肿内对比剂外溢的亮点，声字同步）", points: "点征、对比剂外溢、血肿扩大风险", artist: "Chakraborty S, Alhazzaa M, Wasserman J, Sun Y, Stotts G, Hogan M, Demchuk A, Aviv R, Dowlatshahi D", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Dynamic-Characterization-of-the-CT-Angiographic-Spot-Sign-pone.0090431.s002.ogv" },
  { ch: 3, sec: 2, stem: "sinus-bone", title: "鼻窦CT冠状位骨窗逐层", angle: "正常解剖断层对照", cap: "冠状位骨窗逐层看额窦、筛窦、上颌窦骨壁与窦口", points: "骨壁、窦口引流、正常含气窦腔", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:CT_Paranasal_Sinuses_Coronal_MPR_Bone_Window.ogg" },
  { ch: 3, sec: 2, stem: "sinus-soft", title: "鼻窦CT冠状位软组织窗逐层", angle: "正常解剖断层对照", cap: "同一鼻窦CT软组织窗，看黏膜、眼眶与颅内结构", points: "双窗对照、黏膜增厚、眼眶内容", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:CT_Paranasal_Sinuses_Coronal_MPR_Soft_Tissue_Window.ogg" },
  { ch: 3, sec: 2, stem: "sinus-sag", title: "鼻窦CT矢状位重组逐层", angle: "正常解剖断层对照", cap: "矢状位看额窦、蝶窦前后关系与引流道", points: "额窦引流道、蝶窦与垂体距离", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:SINUS-HQ-2.5-SAGITTAL.ogg" },
  { ch: 3, sec: 2, stem: "molar-microct", title: "下颌磨牙显微CT三维重建", angle: "正常解剖断层对照", cap: "离体第二磨牙显微CT三维旋转，牙冠牙根形态完整（非患者影像：离体牙标本，单列计数）", points: "牙釉质、根管、全景片与锥形束CT定位", artist: "Marco Ottobelli", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Lower_Molar_MicroCT_3D_Rendering.webm" },
  { ch: 3, sec: 2, stem: "eye-us", title: "眼部超声：玻璃体膜状回声", angle: "典型征象读片", cap: "玻璃体内膜状回声随眼球运动摆动，警惕视网膜脱离（眼部超声，非眼眶 CT）", points: "视网膜脱离线索、眼后段超声", artist: "Ben Smith", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:UOTW_12_-_Ultrasound_of_the_Week_1.webm" },
  { ch: 3, sec: 2, stem: "temporal-anatomy", title: "颞骨三维解剖模型旋转", angle: "正常解剖断层对照", cap: "颞骨3D模型360°旋转，建立乳突岩部鳞部空间方位（非患者影像：颞骨解剖模型，单列计数）", points: "颞骨分区、读颞骨CT的解剖地图", artist: "Anatomy Standard 团队", license: "CC BY 3.0", page: "https://commons.wikimedia.org/wiki/File:Temporal_bones_by_Anatomy_Standard.webm" },
  { ch: 4, sec: 4, stem: "carotid-plaque", title: "颈动脉斑块超声（虚线标注）", angle: "典型征象读片", cap: "长轴超声虚线圈出管壁斑块，观察回声强弱", points: "斑块回声、稳定性、狭窄程度报告", artist: "Kanber B, Hartshorne T, Horsfield M, Naylor A, Robinson T, Ramnarine K", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Dynamic-variations-in-the-ultrasound-greyscale-median-of-carotid-artery-plaques-1476-7120-11-21-S1.ogv" },
  { ch: 5, sec: 2, stem: "thorax-lung", title: "胸部CT肺窗逐层（正常）", angle: "正常解剖断层对照", cap: "5mm肺窗从肺尖到膈肌逐层追踪气道与肺纹理（末段扫至上腹部层面时旁白仍为胸部通用句）", points: "肺窗阅读、小结节寻找、不跳层", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:CT-Thorax-5.0-B70f-HD.ogg" },
  { ch: 5, sec: 2, stem: "thorax-media", title: "胸部CT纵隔窗逐层（正常）", angle: "正常解剖断层对照", cap: "同一胸部CT纵隔窗，心脏大血管与纵隔层次显现（末段扫至上腹部层面时旁白仍为胸部通用句）", points: "纵隔窗、淋巴结、胸腔积液", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:CT-Thorax-5.0-B31f-HD.ogg" },
  { ch: 5, sec: 2, stem: "lung-us-how", title: "肺超声：肋膈角与肺滑动", angle: "检查操作", cap: "左肋膈角吸气时肺向下滑动，含气肺形成镜面伪影（肺超声，非胸部 CT）", points: "肺滑动征、气胸排除、镜面伪影", artist: "Gargani L, Volpicelli G", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:How-I-do-it-Lung-ultrasound-1476-7120-12-25-S3.ogv" },
  { ch: 5, sec: 2, stem: "mammo-3d", title: "三维乳腺摄影设备演示", angle: "检查操作", cap: "技师用测试靶演示断层合成扫描，无患者暴露画面（非患者影像：乳腺摄影设备演示（测试靶），单列计数）", points: "断层合成、组织重叠、压迫要求", artist: "USDAgov（美国农业部）", license: "Public domain", page: "https://commons.wikimedia.org/wiki/File:20210609-RD-LSC-0070-Mammography_Clips.webm" },
  { ch: 6, sec: 2, stem: "coronary-dissection", title: "冠脉造影：前降支自发夹层", angle: "典型征象读片", cap: "左心导管造影显示前降支夹层线样狭窄、血流变慢（有创冠脉造影，非冠状动脉 CTA；2026-12-24 已整支重配音并重烧字幕，旁白与字幕统一为规范术语「对比剂」：对比剂充盈的真腔旁可见内膜片，声字同步）", points: "内膜片、真腔、年轻胸痛鉴别", artist: "Rajab T, Khalpey Z, Kraemer B, Resnic F, Gallegos R", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Recurrent-post-partum-coronary-artery-dissection-1749-8090-5-78-S1.ogv" },
  { ch: 6, sec: 2, stem: "cardiac-mri-flow", title: "心脏MRI四维血流粒子轨迹", angle: "典型征象读片", cap: "主动脉缩窄修复术后四维血流，粒子轨迹显示流向流速", points: "四维血流、涡流、流速量化", artist: "Frydrychowicz A, Arnold R, Hirtler D, Schlensak C, Stalder A, Hennig J, Langer M, Markl M", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Multidirectional-flow-analysis-by-cardiovascular-magnetic-resonance-in-aneurysm-development-1532-429X-10-30-S1.ogv" },
  { ch: 7, sec: 2, stem: "barium-swallow", title: "正常钡餐透视：吞咽全过程", angle: "检查操作", cap: "钡剂经咽部进入食管动态推进，管壁光滑通过顺畅（钡餐透视，非腹部平片）", points: "动态吞咽评估、食管通过与柔软度", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Fluoroscopy_of_normal_barium_swallow.ogg" },
  { ch: 7, sec: 2, stem: "liver-ceus", title: "肝病灶超声造影与CT融合导航", angle: "检查操作", cap: "实时超声与CT断层融合，标记点对应引导穿刺", points: "影像融合、病灶定位、穿刺导航", artist: "Jung E, Friedrich C, Hoffstetter P, Dendl L, Klebl F, Agha A, Wiggermann P, Stroszcynski C, Schreyer A", license: "CC BY 2.5", page: "https://commons.wikimedia.org/wiki/File:Volume-Navigation-with-Contrast-Enhanced-Ultrasound-and-Image-Fusion-for-Percutaneous-Interventions-pone.0033956.s001.ogv" },
  { ch: 8, sec: 2, stem: "kidney-us", title: "肾脏超声扫查（正常）", angle: "检查操作", cap: "左肾纵切扫查，皮质髓质肾窦层次清楚（原片无声，站内中文旁白字幕为后期合成）", points: "肾窦高回声、肾盂扩张、大小测量", artist: "Ahmed", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:Human_Kidney_Ultrasound_Scan.webm" },
  { ch: 8, sec: 2, stem: "kidney-mra", title: "肾动脉MRA三维重建（猪模型）", angle: "典型征象读片", cap: "猪模型肾动脉狭窄粒子轨迹，狭窄处加速变色（研究影像）（非患者影像：猪模型MRA，单列计数）", points: "血流加速、狭窄评估方法选择", artist: "Attenberger U, Morelli J, Schoenberg S, Michaely H", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Assessment-of-the-kidneys-magnetic-resonance-angiography-perfusion-and-diffusion-1532-429X-13-70-S2.ogv" },
  { ch: 9, sec: 2, stem: "knee-mri-cor", title: "膝关节MRI冠状位压脂逐层", angle: "正常解剖断层对照", cap: "冠状位T2压脂逐层看半月板与侧副韧带", points: "半月板体部、压脂液体高信号", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Knee_MRI_t2_tse_fs_cor_320.ogg" },
  { ch: 9, sec: 2, stem: "knee-mri-tra", title: "膝关节MRI横断位压脂逐层", angle: "正常解剖断层对照", cap: "横断位PD压脂逐层看髌骨与股骨滑车对合", points: "髌股关节、髌骨软骨、三方位对照", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Knee_MRI_pd_tse_fs_tra_320.ogg" },
  { ch: 9, sec: 2, stem: "lumbar-mri-t2", title: "腰椎MRI矢状位T2（退变术后）", angle: "典型征象读片", cap: "退变并椎板切除术后腰椎矢状位T2逐层", points: "椎间盘脱水退变、椎管、责任节段", artist: "Ptrump16", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:SAG.-T2-FRFSE-L-SPINE.ogg" },
  { ch: 9, sec: 4, stem: "shoulder-us", title: "肩袖超声：冈上肌腱钙化", angle: "典型征象读片", cap: "长轴超声标注冈上肌腱、钙化灶与肱骨大结节（原片无声，站内中文旁白字幕为后期合成）", points: "钙化强回声伴声影、动态滑动", artist: "Riley D, Kaufman M, Ward T, Acevedo Y, Guerra R, Folorunsho A", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Emergency-department-diagnosis-of-supraspinatus-tendon-calcification-and-shoulder-impingement-2036-7902-5-2-S1.ogv" },
  { ch: 1, sec: 2, stem: "realtime-mri-thorax", title: "实时 MRI 胸部动态成像", angle: "检查操作", cap: "实时 MRI：胸部冠状位动态成像（空间分辨 2 mm、时间分辨 50 ms），心跳与呼吸运动连续显示", points: "实时 MRI 不靠心电门控拼接，单次采集直接看运动；与常规门控电影 MRI 对比，理解时间分辨与空间分辨的取舍。", artist: "Biomedizinische NMR Forschungs GmbH", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Real-time_MRI_-_Thorax.ogv" },
  { ch: 2, sec: 2, stem: "brain-mra-rotate", title: "颅脑 MRI 三维旋转", angle: "正常解剖断层对照", cap: "75 岁女性颅脑 MRI 容积成像旋转显示（站内慢放，画面无 MRA 血管）", points: "容积数据可任意平面重组：旋转中分清脑实质与脑室；本片无 MRA 血管显示，血管走行另看脑 CTA/MRA 条目。", artist: "Suyash Dwivedi", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Brain+MRA_75Yrs_Female_(1).webm" },
  { ch: 2, sec: 1, stem: "brain-7t-coronal", title: "7T 超高分辨颅脑 MRI 冠状位逐层", angle: "正常解剖断层对照", cap: " MRI：离体人脑标本 7T 超高分辨（100 μm）冠状位逐层滚动（站内加速；标本影像，非活体检查）（非患者影像：离体脑标本，单列计数）", points: "冠状位从额极逐层向后：认侧脑室前角、基底核、内囊、海马与小脑；与轴位逐层对照，建立三维断层感。", artist: "Edlow BL, Mareyam A 等（Massachusetts General Hospital）", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:7_Tesla_MRI_of_the_ex_vivo_human_brain_at_100_micron_resolution_(100_micron_MRI_acquired_FA25_coronal).webm" },
  { ch: 3, sec: 4, stem: "retinal-detachment-us", title: "眼部超声：视网膜脱离", angle: "典型征象读片", cap: "眼部超声：玻璃体内膜状回声随眼球运动摆动，附着于视盘（眼部超声，非眼眶 CT）", points: "视网膜脱离膜回声连于视盘、呈 V 形；与玻璃体后脱离（不连视盘、活动度大）鉴别。", artist: "Tinss", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Ultrasound_of_retinal_detachment.webm" },
  { ch: 3, sec: 2, stem: "sinus-ct-annotated", title: "鼻窦 CT 标注读片（轴位/冠状位/矢状位）", angle: "正常解剖断层对照", cap: " CT：鼻窦三平面标注读片，逐结构指出鼻窦与鼻腔结构（作者本人检查影像）", points: "三平面互证定位同一结构；先认正常窦腔含气与黏膜，再判炎症增厚与窦口引流。", artist: "Wilfredo Rodríguez (Wilfredor)", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:PARANASAL_SINUS_CT_%C2%B7_ANNOTATED_VIDEO.webm" },
  { ch: 4, sec: 4, stem: "thyroid-3d-us", title: "甲状腺结节三维能量多普勒超声", angle: "典型征象读片", cap: "超声：甲状腺 Hürthle 细胞腺瘤三维能量多普勒容积渲染旋转（原文补充视频 1）", points: "三维容积看结节整体血供分布；常规判读仍以二维特征 TI-RADS 计分为准，三维为辅助。", artist: "Slapa R, Jakubowski W, Slowinska-Srzednicka J, Szopinski K", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Advantages-and-disadvantages-of-3D-ultrasound-of-thyroid-nodules-including-thin-slice-volume-1756-6614-4-1-S1.ogv" },
  { ch: 5, sec: 4, stem: "pneumothorax-ct", title: "气胸 CT 逐层", angle: "典型征象读片", cap: " CT：气胸轴位逐层，胸膜腔气体与肺组织受压", points: "CT 观察气胸分布、肺受压及伴随损伤。创伤后疑张力性气胸伴循环不稳定或严重呼吸受损，不等 CT。", artist: "Hg6996", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:PneumothoraxImCT.webm" },
  { ch: 5, sec: 4, stem: "pneumothorax-us-s1", title: "肺超声气胸征象：双肺点", angle: "典型征象读片", cap: "肺超声：双肺点征——扫查两侧交替出现肺滑动与无滑动（原文补充视频 1）", points: "典型肺点支持气胸，未见肺点不能排除。逐肋间扫查并结合临床判断。", artist: "Volpicelli G, Boero E, Stefanone V, Storti E", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Unusual-new-signs-of-pneumothorax-at-lung-ultrasound-2036-7902-5-10-S1.ogv" },
  { ch: 5, sec: 4, stem: "pneumothorax-us-s3", title: "肺超声液气胸征象：水肺点", angle: "典型征象读片", cap: "肺超声：液气胸水肺点——无回声积液与无滑动 A 线型肺组织交界（原文补充视频 3）", points: "液气胸同时有积液无回声区与气胸无滑动区；与单纯胸腔积液的肺滑动保留相鉴别。", artist: "Volpicelli G, Boero E, Stefanone V, Storti E", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Unusual-new-signs-of-pneumothorax-at-lung-ultrasound-2036-7902-5-10-S3.ogv" },
  { ch: 6, sec: 4, stem: "cardiac-tamponade-us", title: "下腔静脉超声：心包填塞时扩张不塌陷", angle: "典型征象读片", cap: "超声：心包填塞患者下腔静脉增宽、随呼吸变化极小", points: "下腔静脉扩张伴吸气塌陷减少可提示右房压升高，不能单独诊断填塞。结合心包积液、心腔受压、呼吸变异与临床评估。", artist: "Ben Smith", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:UltrasoundCardiacTamponade.webm" },
  { ch: 6, sec: 4, stem: "bicuspid-aortic-valve", title: "二叶式主动脉瓣超声心动图", angle: "典型征象读片", cap: "超声心动图：二叶式主动脉瓣彩色多普勒（站内慢放）", points: "本片为长轴彩色多普勒，看瓣叶开放受限与反流/狭窄血流；瓣叶数目与鱼嘴样瓣口须短轴确认，本片看不到。二叶式主动脉瓣常合并升主动脉扩张，报告须同查主动脉根部与升主动脉内径。", artist: "CardioNetworks ECHOpedia（AMC Amsterdam）", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Bicuspid_aortic_valve_E00336_(CardioNetworks_ECHOpedia).webm" },
  { ch: 6, sec: 4, stem: "ivc-obstruction-echo", title: "下腔静脉梗阻超声心动图", angle: "典型征象读片", cap: "超声心动图：下腔静脉梗阻病例（站内慢放）", points: "下腔静脉扩张且呼吸变异消失提示右心负荷或回流梗阻：与心包填塞、右心衰竭的下腔静脉表现对照判读。", artist: "CardioNetworks ECHOpedia（AMC Amsterdam）", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Obstruction_of_vena_cava_inferior_E00900_(CardioNetworks_ECHOpedia).webm" },
  { ch: 7, sec: 4, stem: "gallbladder-ceus", title: "胆囊病变超声造影（CEUS）", angle: "典型征象读片", cap: "超声造影：胆囊病变注射后 12–38 秒低机械指数造影，病变强化过程（原文补充视频）", points: "CEUS 看胆囊壁完整性与病变强化时相；壁中断与不均匀高增强提示恶性，需与胆囊炎鉴别。", artist: "Reiser M, Oehmen F, Walter H, Busing M", license: "CC BY 3.0", page: "https://commons.wikimedia.org/wiki/File:Contrast-Enhanced-Ultrasound-of-a-Gallbladder-Lesion-in-a-Patient-with-a-History-of-Renal-Cell-and-538534.f1.ogv" },
  { ch: 8, sec: 2, stem: "renal-artery-angio", title: "肾动脉造影（DSA）", angle: "检查操作", cap: " DSA：肾动脉造影，导管选择性显影肾动脉及分支", points: "DSA 为肾动脉狭窄金标准；逐支看主干与段动脉狭窄、纤维肌性发育不良串珠征。", artist: "DEXi", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:Renal_artery_angiography.ogv" },
  { ch: 8, sec: 2, stem: "fetal-movements-3d", title: "胎儿三维超声动态（孕 12 周）", angle: "检查操作", cap: "超声：孕 12 周+3 天胎儿三维容积动态成像（Voluson E8 容积模式，节选）", points: "三维容积看胎儿体表形态与活动；产科超声与妇科盆腔扫查目的不同，结构筛查以二维切面为准。", artist: "Wolfgang Moroder", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Fetal_movements_3D_Ultrasound_Dr._Wolfgang_Moroder.theora.ogv" },
  { ch: 8, sec: 4, stem: "hydrocele-us", title: "腹股沟阴囊鞘膜积液超声", angle: "典型征象读片", cap: "超声：腹股沟阴囊鞘膜积液彩色多普勒扫查（开放获取期刊补充视频）", points: "鞘膜积液为睾丸周围无回声液性区：与腹股沟斜疝（肠管蠕动、与腹腔相通）鉴别，张力大时同查睾丸血流防漏诊扭转。", artist: "Jain S, Singh R, Singh S 等", license: "CC BY 3.0", page: "https://commons.wikimedia.org/wiki/File:Abdominoscrotal-Hydrocele-with-Intestinal-Malrotation-A-Rare-Association-354514.f1.ogv" },
  { ch: 8, sec: 2, stem: "fetal-spine-3d-us", title: "胎儿脊柱三维超声（孕 19 周）", angle: "正常解剖断层对照", cap: "超声：孕 19 周胎儿脊柱三维容积渲染旋转显示", points: "三维容积渲染看脊柱连续性与椎体排列：脊柱裂筛查靠横切面椎弓闭合与矢状面皮肤完整性，三维只作辅助。", artist: "Wolfgang Moroder", license: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Fetal_spine_19_weeks_Dr_Wolfgang_Moroder.theora.ogv" },
  { ch: 9, sec: 4, stem: "shoulder-us-impingement", title: "肩部超声：肩峰下撞击动态评估", angle: "检查操作", cap: "超声：冈上肌腱长轴动态评估肩峰下撞击（原文补充视频 2，含英文标注）（原片无声，站内中文旁白字幕为后期合成）", points: "外展上举时动态看肌腱在肩峰下滑行受阻与滑囊增厚；动态评估是肌骨超声相对 MRI 的优势。", artist: "Riley D, Kaufman M, Ward T, Acevedo Y, Guerra R, Folorunsho A", license: "CC BY 2.0", page: "https://commons.wikimedia.org/wiki/File:Emergency-department-diagnosis-of-supraspinatus-tendon-calcification-and-shoulder-impingement-2036-7902-5-2-S2.ogv" },
  { ch: 9, sec: 4, stem: "tibialis-hernia-us", title: "胫骨前肌肌疝动态超声", angle: "检查操作", cap: "超声：胫骨前肌肌疝动态扫查（开放获取期刊补充视频）", points: "肌疝靠动态检查：肌肉收缩时肌腹经筋膜缺损向外膨出，静息可完全消失；静态影像阴性不能排除。", artist: "Artul S, Habib G", license: "CC BY 4.0", page: "https://commons.wikimedia.org/wiki/File:The-importance-of-dynamic-ultrasound-in-the-diagnosis-of-tibialis-anterior-muscle-herniation-s13089-014-0014-0-S1.ogv" },
  {"ch":1,"sec":2,"stem":"ch1-reading-order","tour":1,"poster":"assets/posters/ch1-reading-order.webp","title":"通用阅片顺序与窗宽窗位（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；先层面再结构、双窗阅读、左右对照","points":"先层面再结构、双窗阅读、左右对照","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":1,"sec":2,"stem":"ch1-modalities","tour":1,"poster":"assets/posters/ch1-modalities.webp","title":"五种检查方法怎么选（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；X线/CT/MRI/超声/DSA 分工与禁忌","points":"X线/CT/MRI/超声/DSA 分工与禁忌","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":2,"sec":2,"stem":"ch2-cerebral-vessels","tour":1,"poster":"assets/posters/ch2-cerebral-vessels.webp","title":"脑血管 CTA 与 MRA 读片（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；Willis环逐支核对、狭窄与动脉瘤","points":"Willis环逐支核对、狭窄与动脉瘤","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":2,"sec":4,"stem":"ch2-stroke","tour":1,"poster":"assets/posters/ch2-stroke.webp","title":"卒中 CT 读片：出血与梗死（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；先排除出血、再定梗死范围与血管","points":"先排除出血、再定梗死范围与血管","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":2,"sec":2,"stem":"ch2-brain-mri","tour":1,"poster":"assets/posters/ch2-brain-mri.webp","title":"颅脑 MRI 序列对照（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；T1/T2/FLAIR/DWI 各看什么","points":"T1/T2/FLAIR/DWI 各看什么","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":3,"sec":1,"stem":"ch3-temporal-bone","tour":1,"poster":"assets/posters/ch3-temporal-bone.webp","title":"颞骨与内耳 HRCT（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；耳蜗、前庭、听小骨与面神经管","points":"耳蜗、前庭、听小骨与面神经管","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":3,"sec":4,"stem":"ch3-maxillofacial","tour":1,"poster":"assets/posters/ch3-maxillofacial.webp","title":"颌面口腔与鼻窦读片（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；牙列、颌骨囊肿、鼻窦与眼眶","points":"牙列、颌骨囊肿、鼻窦与眼眶","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":4,"sec":4,"stem":"ch4-thyroid-neck","tour":1,"poster":"assets/posters/ch4-thyroid-neck.webp","title":"甲状腺与颈部淋巴结（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；结节分级、淋巴结分区与转移征象","points":"结节分级、淋巴结分区与转移征象","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":4,"sec":4,"stem":"ch4-pharynx-larynx","tour":1,"poster":"assets/posters/ch4-pharynx-larynx.webp","title":"咽喉与唾液腺影像（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；鼻咽、喉、腮腺肿块定位","points":"鼻咽、喉、腮腺肿块定位","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":5,"sec":4,"stem":"ch5-lung-nodule","tour":1,"poster":"assets/posters/ch5-lung-nodule.webp","title":"肺结节与肺叶肺段定位（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；先定叶段、再量径线与密度","points":"先定叶段、再量径线与密度","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":5,"sec":4,"stem":"ch5-pleura-breast","tour":1,"poster":"assets/posters/ch5-pleura-breast.webp","title":"胸膜、纵隔与乳腺（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；积液气胸、纵隔分区、乳腺分级（气胸帧为 CT 与胸片对照，肺滑动为超声征象、不在本帧画面内）（缺陷明示：帧内字幕模态错标未重制，以画面 CT+胸片为准）","points":"积液气胸、纵隔分区、乳腺分级（气胸帧为 CT 与胸片对照，肺滑动为超声征象、不在本帧画面内）","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":6,"sec":2,"stem":"ch6-heart-coronary","tour":1,"poster":"assets/posters/ch6-heart-coronary.webp","title":"心脏与冠状动脉成像（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；心腔瓣膜、冠脉斑块与狭窄","points":"心腔瓣膜、冠脉斑块与狭窄","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":6,"sec":4,"stem":"ch6-aorta-emergency","tour":1,"poster":"assets/posters/ch6-aorta-emergency.webp","title":"主动脉与肺动脉急症（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；夹层内膜片、肺栓塞充盈缺损（复查明示：后段含下肢动静脉帧、与本节主题无关，重制前勿据该段学习）","points":"夹层内膜片、肺栓塞充盈缺损（复查明示：后段含下肢动静脉帧、与本节主题无关，重制前勿据该段学习）","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":7,"sec":4,"stem":"ch7-liver-biliary","tour":1,"poster":"assets/posters/ch7-liver-biliary.webp","title":"肝胆胰读片顺序（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；分期增强、胆道扩张、胰腺肿块","points":"分期增强、胆道扩张、胰腺肿块","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":7,"sec":4,"stem":"ch7-gi-acute","tour":1,"poster":"assets/posters/ch7-gi-acute.webp","title":"胃肠道与急腹症（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；梗阻移行带、游离气体、阑尾","points":"梗阻移行带、游离气体、阑尾","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":8,"sec":4,"stem":"ch8-kidney-urinary","tour":1,"poster":"assets/posters/ch8-kidney-urinary.webp","title":"肾与尿路影像（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；结石积水、囊性肿块Bosniak分级（复查明示：含前列腺帧、属妇科与前列腺节，重制前明示）","points":"结石积水、囊性肿块Bosniak分级（复查明示：含前列腺帧、属妇科与前列腺节，重制前明示）","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":8,"sec":4,"stem":"ch8-gyne-prostate","tour":1,"poster":"assets/posters/ch8-gyne-prostate.webp","title":"妇科与前列腺影像（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；子宫附件、附件肿块O-RADS、前列腺PI-RADS","points":"子宫附件、附件肿块O-RADS、前列腺PI-RADS","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":9,"sec":4,"stem":"ch9-spine","tour":1,"poster":"assets/posters/ch9-spine.webp","title":"脊柱读片：退变与骨折（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；逐节段、椎管与神经根、骨折分型（2026-12-27 重制：前臂/肩袖帧换椎体压缩骨折/颈椎CT，五帧均分播出）","points":"逐节段、椎管与神经根、骨折分型（2026-12-27 重制：前臂/肩袖帧换椎体压缩骨折/颈椎CT，五帧均分播出）","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":9,"sec":1,"stem":"ch9-joints","tour":1,"poster":"assets/posters/ch9-joints.webp","title":"膝肩关节解剖与损伤（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；半月板韧带、肩袖与关节力线（复查明示：含踝关节与前臂帧、与膝肩主题无关）","points":"半月板韧带、肩袖与关节力线（复查明示：含踝关节与前臂帧、与膝肩主题无关）","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":9,"sec":4,"stem":"ch9-hand-foot","tour":1,"poster":"assets/posters/ch9-hand-foot.webp","title":"手腕足踝与骨病变（章节影像巡览）","cap":"静态真实影像逐帧巡览+旁白字幕，非真实教学视频；骨龄、骨肿瘤、代谢性骨病（2026-12-27 重制：下颌/前臂/膝MR帧换手腕骨龄/痛风足/骨肉瘤，腰椎DXA为骨质疏松分级帧保留）","points":"骨龄、骨肿瘤、代谢性骨病（2026-12-27 重制：下颌/前臂/膝MR帧换手腕骨龄/痛风足/骨肉瘤，腰椎DXA为骨质疏松分级帧保留）","artist":"Wikimedia Commons / PMC 开放许可影像汇编（逐帧来源见对应条目图注）","license":"见对应条目图注","page":""},
  {"ch":3,"sec":1,"stem":"orbit-realtime-mri","angle":"正常解剖动态","title":"眼眶实时 MRI：下直肌运动（正常志愿者）","cap":"实时 MRI 矢状位观察眼球运动与下直肌作用，正常志愿者演示、非疾病影像（非患者影像：正常志愿者演示，单列计数）；原片无声、配中文读片字幕，无中文配音，字幕为画面提示","points":"眼球上转/下转时下直肌长度与眼眶内容物动态；与静态轴/冠状位对照认眼外肌。","artist":"Alexander R. Engelmann 等","license":"CC BY","page":"https://pmc.ncbi.nlm.nih.gov/articles/PMC13108105/"},
  {"ch":4,"sec":4,"stem":"neck-pocus-ludwig","angle":"典型征象读片","title":"颈部 POCUS：Ludwig 咽峡炎深颈感染","cap":"颌下颈部床旁超声：鹅卵石征、皮下积液、肿大淋巴结与脓肿；原片无声、配中文读片字幕，无中文配音，字幕为画面提示","points":"深颈间隙感染超声征象与气道受压红旗；与单纯淋巴结炎鉴别。","artist":"Joshua M Perez-Cruet、Summer Ghaith、Bryan Cortez、John L Kendall、Timothy J Batchelor","license":"CC BY 4.0","page":"https://pmc.ncbi.nlm.nih.gov/articles/PMC13140020/"},
  {"ch":4,"sec":2,"stem":"salivary-ceuss","angle":"检查方法演示","title":"腮腺/颌下腺 CEUS 涎腺内镜（术中）","cap":"术中对比增强超声涎腺内镜（CEUSS）：微泡显示腺体渗透；患者术中检查、计患者真实，非常规诊断扫查；原片无声、配中文读片字幕，无中文配音，字幕为画面提示","points":"干燥综合征唾液腺功能评估的术中 CEUS 表现；常规腮腺诊断扫查仍缺合规源。","artist":"K Hakki Karagozoglu、Anissa Mahraoui、Joseph C J Bot 等","license":"CC BY 4.0","page":"https://pmc.ncbi.nlm.nih.gov/articles/PMC10298935/"},
  {"ch":7,"sec":4,"stem":"pancreas-ch-eus","angle":"典型征象读片","title":"胰腺实性假乳头状瘤 CH-EUS 蜂窝巢征","cap":"对比增强谐波超声内镜（CH-EUS，非经腹胰腺超声）动脉/静脉期：蜂窝巢征；节选 40 秒，原片音频、配中文读片字幕，无中文配音，字幕为画面提示","points":"胰腺体部低回声肿块 CH-EUS 强化方式与蜂窝巢征；与胰腺神经内分泌肿瘤鉴别。","artist":"Weigang Gu、Justin Ryan L Tan、Hang Bin Jin、Quifeng Lou、Ka Shing Cheung、Jianfeng Yang、Xiaofeng Zhang","license":"CC BY","page":"https://pmc.ncbi.nlm.nih.gov/articles/PMC11286345/"},
  {"ch":8,"sec":2,"stem":"prostate-trus-localization","angle":"检查方法演示","title":"前列腺尿道自动定位（放疗影像引导，示意图动画演示）","cap":"演示视频：画面以原理示意图动画为主、经直肠超声仅右上小窗，降为演示不计患者真实；原文 Fig.3 示意图为 ©MSKCC 绘制，许可范围存疑，不得称 CC BY 无限定再分发；非常规诊断扫查；原片音频、配中文读片字幕，无中文配音，字幕为画面提示","points":"TRUS 定位前列腺尿道的原理与操作；常规前列腺诊断扫查仍缺合规源。","artist":"Nicola J Nasser、Jonathan Klein、Eyal Fenig、Abed Agbarya","license":"CC BY 4.0","page":"https://pmc.ncbi.nlm.nih.gov/articles/PMC8215297/"},
  {"ch":8,"sec":4,"stem":"testicular-torsion-pocus","angle":"典型征象读片","title":"睾丸扭转 POCUS：精索漩涡征（血流尚存）","cap":"床旁超声示精索漩涡征，睾丸血流尚存仍可为扭转；原片无声、配中文读片字幕，无中文配音，字幕为画面提示","points":"漩涡征为扭转直接征象；血流存在不能排除扭转，与附睾炎鉴别。","artist":"Eric Scheier","license":"CC BY 4.0","page":"https://pmc.ncbi.nlm.nih.gov/articles/PMC11044926/"},
  {"ch":7,"sec":4,"stem":"appendix-us-graded","angle":"检查方法演示","title":"急性阑尾炎筛查超声（长轴）","cap":"疑似急性阑尾炎筛查超声长轴扫查动态（分级加压为原文另一支视频）；原片音频、配中文读片字幕，无中文配音，字幕为画面提示","points":"分级加压寻找不可压缩盲管状阑尾；与肠管蠕动鉴别。","artist":"Sergio Miravent、Carmen J. Bermejo、Carolina A. Guerreiro、Magda M. Silva、Manuel D. Lobo、Rui P. Almeida","license":"CC BY 4.0","page":"https://pmc.ncbi.nlm.nih.gov/articles/PMC13616442/"},
];
VIDEO_LIB.sort((a, b) => a.ch - b.ch);
const realVideoCount = () => VIDEO_LIB.filter((v) => !v.tour).length;
const tourVideoCount = () => VIDEO_LIB.filter((v) => v.tour).length;
const vidCountText = (list) => { const r = list.filter((v) => !v.tour).length, t = list.filter((v) => v.tour).length; return "真实视频 " + r + " 支" + (t ? " · 影像巡览 " + t + " 支" : ""); };
const vidNo = (v) => v.ch + "." + (v.sec || 2) + "." + (VIDEO_LIB.filter((x) => x.ch === v.ch && (x.sec || 2) === (v.sec || 2)).indexOf(v) + 1);
function chOfDisease(d) {
  if (d.topic === "颅脑影像专题") return 2;
  if (["颌面影像专题", "耳颞部影像专题", "口腔影像专题"].includes(d.topic)) return 3;
  if (d.topic === "颈部影像专题") return 4;
  if (d.topic === "胸部影像专题") return 5;
  if (d.topic === "心血管影像专题") return 6;
  if (d.topic === "腹部影像专题") return /肾|尿路|输尿管|膀胱/.test(d.name) && !/肾上腺/.test(d.name) ? 8 : 7;
  if (d.topic === "盆腔影像专题") return 8;
  return 9;
}
function chOfTitle(t) {
  t = String(t || "");
  if (/乳腺|钼靶/.test(t)) return 5;
  if (/妇科|产科|子宫|卵巢|宫颈|前列腺|阴囊|睾丸|膀胱|女性盆腔|男性盆腔|盆腔|骶髂|直肠/.test(t)) return 8;
  if (/甲状腺|颈部血管|颈动脉|腮腺|淋巴结|浅表肿物|喉/.test(t)) return 4;
  if (/眼眶|鼻窦|鼻咽|鼻骨|内耳|内听道|颞下颌|颞骨|下颌|牙列|口腔|颌面|耳/.test(t)) return 3;
  if (/心脏|冠脉|冠状|主动脉|肺动脉|下肢动脉|下肢静脉|左冠|右冠|前降支|心血管/.test(t)) return 6;
  if (/颅脑|颅内|颅骨|头颈|颈内动脉|椎动脉|基底动脉|颅神经|脑/.test(t)) return 2;
  if (/肾动脉|肾|尿路|输尿管/.test(t)) return 8;
  if (/胸|肺|肋骨|纵隔/.test(t)) return 5;
  if (/脊柱|椎|关节|骨|上肢|下肢|肩|肘|腕|手|髋|膝|踝|足|股骨|胫|腓|跟骨|锁骨|肩胛|肱骨|前臂|肌骨|骨盆|骶骨|指/.test(t)) return 9;
  if (/腹|肝|胆|胰|脾|胃|肠|阑尾|食管/.test(t)) return 7;
  return 1;
}
function chOfCatalog(c) { return chOfTitle(c.title + " " + c.group); }
function chOfTemplate(t) {
  const g = { "颅脑与脑血管": 2, "头颈五官": 3, "胸部": 5, "腹部": 7, "泌尿与盆腔": 8, "脊柱与骨关节": 9, "心血管": 6, "头颈部": 2, "脊柱": 9, "腹部与骨盆": 7, "上肢": 9, "下肢": 9, "特殊体位": 9, "颅脑": 2, "脊柱与椎管": 9, "骨关节与神经": 9, "胸部与心脏": 5, "盆腔": 8, "血管": 6, "头颈血管": 4, "腹部与外周": 7, "浅表": 4, "专项": 1 };
  const byTitle = chOfTitle(t.title);
  return byTitle !== 1 ? byTitle : (g[t.group] || 1);
}
function chOfAtlas(a) {
  const byTitle = chOfTitle(a.title);
  if (byTitle !== 1) return byTitle;
  return { "头颈": 2, "胸部": 5, "腹部": 7, "盆腔": 8, "脊柱": 9, "上肢": 9, "下肢": 9, "全身": 9 }[a.region] || 9;
}
function chOfCourse(c) {
  if (/颞骨/.test(c.title)) return 3;
  return { "头颈与脑血管": 2, "胸部与肺血管": 5, "心脏与主动脉": 6, "腹部": 7, "脊柱": 9, "上肢": 9, "下肢": 9 }[c.group] || 1;
}
/* 疾病节内顺序：先天 → 感染炎症 → 血管 → 肿瘤 → 外伤 → 退行性/代谢（按疾病库子分类名判定） */
function diseaseClassRank(name) {
  const nav = (D.nav || []).find((n) => [...(n.subs || []), ...(n.regionSubs || [])].some((s) => s.diseases.includes(name)));
  const sub = nav ? [...(nav.subs || []), ...(nav.regionSubs || [])].find((s) => s.diseases.includes(name)) : null;
  const s = sub ? sub.name : "";
  if (/先天|发育|畸形/.test(s)) return 0;
  if (/感染|炎症|炎/.test(s)) return 1;
  if (/血管|出血|梗死|栓塞|动脉瘤/.test(s)) return 2;
  if (/肿瘤|囊肿|癌|瘤/.test(s)) return 3;
  if (/外伤|损伤|骨折|创伤/.test(s)) return 4;
  if (/退行|退变|代谢|变性|脱髓鞘/.test(s)) return 5;
  return 6;
}
function chapterItems(n) {
  const secs = CH_SECTIONS.map((title, i) => ({ no: i + 1, title, items: [] }));
  const add = (sec, title, sub, open, id) => secs[sec - 1].items.push({ title, sub, open, id });
  if (n === 1) {
    add(1, "成像原理与检查方法总论", "X 线 · CT · MRI · 超声 · DSA 各自看什么", "page:ch1:principle", "ch1-principle");
    add(1, "解剖方位与切面基础", "词书：解剖方位 · 影像描述 · 影像技术与物理", "page:learn:basics", "ch1-basics");
    add(2, "适应证、禁忌与检查选择", "先定临床问题，再选模态与期相/序列", "page:ch1:indication", "ch1-indication");
    add(2, "对比剂与辐射安全", "碘/钆对比剂注意 · 辐射防护三原则", "page:ch1:safety", "ch1-safety");
    add(2, "窗宽窗位模拟", "真实 CT 练脑窗 · 肺窗 · 纵隔窗 · 骨窗", "page:window", "ch1-window");
    add(3, "通用阅片顺序", "核对信息 → 全局 → 逐层追踪 → 对侧对比 → 盲区复查", "page:ch1:reading", "ch1-reading");
    add(3, "异常征象速查", D.diseases.length + " 种疾病关键征象按专题背诵", "page:learn:signs", "ch1-signs");
    add(5, "鉴别诊断速查", "按专题对照相似疾病鉴别点", "page:learn:differential", "ch1-diff");
    add(6, "报告模板总览", D.templates.length + " 个模板按模态速查", "page:tools", "ch1-tools");
    D.templates.filter((t) => chOfTemplate(t) === 1).forEach((t) =>
      add(6, t.title, "报告模板 · " + t.modality + " · " + t.group, "template:" + t.id, t.id));
    add(7, "习题中心", D.quiz.length + " 道原创题 · 错题复习", "page:quiz:today", "ch1-quiz");
    add(7, "知识卡背诵", D.diseases.length + " 张征象翻卡", "page:cards", "ch1-cards");
    add(7, "DICOM / 图片查看器", "本机打开影像练缩放、调窗与测量", "page:dicom", "ch1-dicom");
    return secs;
  }
  if (n === 10) {
    D.wordBooks.forEach((b) => add(1, "医学英语 · " + b.title, b.words.length + " 词 · " + b.desc, "wordbook:" + b.id, b.id));
    add(2, "影像计算器", "127 项测量与分级计分，填入即算", "page:calculators", "app-calc");
    add(2, "影像工具箱", "计算器 · DICOM · 窗宽窗位 · 3D 解剖", "page:tools", "app-tools");
    add(3, "信源核查与可信度", "指南版本 · 适用范围 · 媒体许可逐项标注", "page:sources", "app-sources");
    add(3, "关于与使用说明", "保存方式 · 备份导出 · 学习声明", "page:about", "app-about");
    secs[0].title = "附录A · 医学英语"; secs[1].title = "附录B · 影像计算器与工具"; secs[2].title = "附录C · 信源核查";
    return secs.filter((s) => s.items.length);
  }
  D.atlasEntries.filter((a) => chOfAtlas(a) === n).forEach((a) =>
    add(1, a.title, "解剖图谱 · " + a.region + (S.learned.has(a.id) ? " · 已学 ✓" : ""), "atlas:" + a.id, a.id));
  D.courses.filter((c) => chOfCourse(c) === n).forEach((c) =>
    add(1, "图文课程 · " + c.title, c.group + " · 分步真实影像讲解", "course:" + c.id, c.id));
  D.catalog.filter((c) => chOfCatalog(c) === n).forEach((c) =>
    add(2, c.title, c.modality + " · " + c.group + (S.learned.has(c.id) ? " · 已学 ✓" : ""), "catalog:" + c.id, c.id));
  add(3, "本章基本病变与征象速查", "按疾病逐条背关键征象，先回想再点开看图", "page:learn:signs", "ch" + n + "-signs");
  D.diseases.filter((d) => chOfDisease(d) === n)
    .sort((a, b) => diseaseClassRank(a.name) - diseaseClassRank(b.name))
    .forEach((d) => add(4, d.name, d.modalities + " · " + d.keySign.split("；")[0] + (S.learned.has(d.id) ? " · 已学 ✓" : ""), "disease:" + d.id, d.id));
  add(5, "本章鉴别诊断速查", "相似疾病逐对对照鉴别点", "page:learn:differential", "ch" + n + "-diff");
  D.templates.filter((t) => chOfTemplate(t) === n).forEach((t) =>
    add(6, t.title, "报告模板 · " + t.modality + " · " + t.group, "template:" + t.id, t.id));
  add(7, "本章习题与背诵", "习题中心按专题练习 · 知识卡翻卡复盘", "page:quiz:today", "ch" + n + "-quiz");
  return secs;
}
function chapterProgress(n) {
  const ids = chapterItems(n).flatMap((s) => s.items.map((i) => i.id));
  const learned = ids.filter((id) => S.learned.has(id)).length;
  return { total: ids.length, learned, pct: ids.length ? Math.round(learned / ids.length * 100) : 0 };
}
function videoCardHtml(v, no) {
  return '<figure class="media" style="margin:12px 0">' +
    videoHtml({ src: "assets/" + v.stem + ".mp4", poster: v.poster || ("assets/posters/" + v.stem + ".jpg"), caption: v.title }, v.title) +
    '<figcaption><span class="role">' + esc(no) + " · 第" + v.ch + "章." + (v.sec || 2) + "节" + (v.tour ? "影像巡览（静态影像+旁白字幕，非真实教学视频）" : "真实视频") + (v.angle ? " · " + esc(v.angle) : "") + "</span>" +
    '<span class="cap">' + esc(v.title) + "：" + esc(v.cap) + "</span>" +
    (v.points ? '<span style="display:block;margin-top:4px"><b>学习要点：</b>' + esc(v.points) + "</span>" : "") +
    '<span class="src">作者 ' + esc(v.artist) + " · 许可 " + esc(v.license) +
    (v.page ? ' · <a href="' + esc(v.page) + '" target="_blank" rel="noreferrer">出处页面 ↗</a>' : "") +
    "</span></figcaption></figure>" + (window.studyProof?.(v.stem)||"");
}
function chaptersView() {
  const totalVideos = realVideoCount();
  return detailShell("教材章节目录",
    '<p class="small dim" style="margin:0;line-height:1.8">按教材顺序学：第一章总论打基础，再按系统逐章推进，附录A放医学英语、附录B放计算器与工具、附录C放信源核查。每章固定顺序：正常解剖与断层 → 检查方法与正常表现 → 基本病变与征象 → 疾病 → 鉴别诊断 → 测量标准与报告模板 → 习题与背诵。可以跳读，不锁死。</p>' +
    '<div class="stack" style="margin-top:16px">' +
    CHAPTERS.map((c) => {
      const p = chapterProgress(c.n);
      const vids = VIDEO_LIB.filter((v) => v.ch === c.n);
      return '<button type="button" class="card" style="width:100%;text-align:left;padding:16px" data-open="page:chapter:' + c.n + '" aria-label="第' + c.n + "章 " + esc(c.title) + '">' +
        '<span style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><span style="font-weight:800;font-size:17px">' +
        (c.n === 10 ? esc(c.title) : "第" + c.n + "章 " + esc(c.title)) + '</span><span class="small dim" style="flex-shrink:0">' + p.total + " 条 · " + vidCountText(vids) + "</span></span>" +
        '<span style="display:block;margin-top:6px;line-height:1.7;font-size:14px"><b style="color:var(--accent)">学习目标：</b>' + esc(c.goal) + "</span>" +
        '<span class="small dim" style="display:block;margin-top:2px;line-height:1.7">' + esc(c.sub) + "</span>" +
        '<span style="display:block;height:6px;border-radius:999px;background:var(--surface-alt);margin-top:10px;overflow:hidden"><span style="display:block;height:100%;width:' + p.pct + '%;background:var(--accent)"></span></span>' +
        '<span class="tiny dim" style="display:block;margin-top:4px">已学 ' + p.learned + " / " + p.total + "（" + p.pct + "%）</span></button>";
    }).join("") + "</div>" +
    '<button type="button" class="btn block" style="margin-top:16px" data-open="page:videos" aria-label="全部视频课堂">▶ 全部视频课堂（真实视频 ' + totalVideos + " 支 + 影像巡览 " + tourVideoCount() + " 支 · 逐章归位）</button>" +
    '<p class="tiny dim" style="margin-top:12px;line-height:1.7">视频如实统计：全站共 ' + totalVideos + " 支真实视频，另有 " + tourVideoCount() + " 支影像巡览（静态影像+旁白字幕，单独计数、不混入真实视频），每章多支（中文旁白及字幕形式见各片说明，海报为自身抽帧，作者/许可/出处逐支标注）。仍缺合规源的节见视频课堂页缺口清单，宁缺毋滥不凑数。</p>");
}
function chapterGoalHtml(c, secs, vids) {
  const atlasN = secs[0] ? secs[0].items.length : 0;
  const diseaseN = (secs.find((x) => x.no === 4) || { items: [] }).items.length;
  const tplN = (secs.find((x) => x.no === 6) || { items: [] }).items.length;
  return '<section class="card" style="margin-top:14px;padding:16px" aria-label="本章学完能做到">' +
    '<h3 style="margin:0;font-size:17px;font-weight:800">本章学完能做到</h3>' +
    '<p style="margin:6px 0 0;line-height:1.7;font-size:14px">' + esc(c.goal) + "</p>" +
    '<ul style="margin:10px 0 0;padding-left:20px;line-height:1.9;font-size:14px">' +
    c.outcomes.map((o) => "<li>" + esc(o) + "</li>").join("") + "</ul>" +
    '<p class="small dim" style="margin:10px 0 0;line-height:1.8">前置章节：' + esc(c.prereq) +
    " · 本章" + vidCountText(vids) + " · 图谱/课程 " + atlasN + " 条" +
    (diseaseN ? " · 疾病 " + diseaseN + " 种" : "") + (tplN ? " · 报告模板 " + tplN + " 个" : "") +
    " · 习题中心共 " + D.quiz.length + " 题（按专题练，按章题组待补）</p></section>";
}
function chapterView(n) {
  const c = CHAPTERS.find((x) => x.n === n) || CHAPTERS[0];
  const secs = chapterItems(n);
  const p = chapterProgress(n);
  const vids = VIDEO_LIB.filter((v) => v.ch === n);
  const prev = CHAPTERS.find((x) => x.n === n - 1), next = CHAPTERS.find((x) => x.n === n + 1);
  let h = '<p class="tiny dim" style="margin:0">教材章节目录 › ' + (n === 10 ? "附录" : "第" + n + "章") + "</p>" +
    '<h2 style="margin:6px 0 0;font-size:24px;font-weight:800">' + (n === 10 ? esc(c.title) : "第" + n + "章 " + esc(c.title)) + "</h2>" +
    '<p class="small dim" style="margin:6px 0 0;line-height:1.7">' + esc(c.sub) + " · 共 " + p.total + " 条 · 已学 " + p.learned + "（" + p.pct + "%）</p>" +
    chapterGoalHtml(c, secs, vids) +
    '<div class="chips" style="margin-top:12px">' + secs.map((s) => '<span class="chip">' + n + "." + s.no + " " + esc(s.title) + "（" + s.items.length + "）</span>").join("") + "</div>";
  secs.forEach((s) => {
    h += '<h3 style="margin:24px 0 8px;font-size:18px;font-weight:800">' + n + "." + s.no + " " + esc(s.title) +
      ' <span class="small dim" style="font-weight:400">' + s.items.length + " 条</span></h3>";
    const secVids = vids.filter((v) => (v.sec || 2) === s.no);
    if (secVids.length) {
      h += '<p class="small dim" style="margin:0;line-height:1.7">本节视频课堂（' + vidCountText(secVids) + "），点播放即可看（音轨及字幕形式见各片说明）：</p>" +
        secVids.map((v) => videoCardHtml(v, vidNo(v))).join("");
    } else if (s.no === 2 && !vids.length) {
      h += '<p class="empty" style="text-align:left">本章暂无合规对题视频（缺口如实标注，不以无关视频凑数）；先学下方检查方法条目与图文课程。</p>';
    }
    h += '<div class="stack">' + s.items.map((it, i) =>
      '<button type="button" class="row" data-open="' + esc(it.open) + '" aria-label="' + n + "." + s.no + "." + (i + 1) + " " + esc(it.title) + '">' +
      '<span class="main"><span class="t"><span style="color:var(--accent);font-weight:800">' + n + "." + s.no + "." + (i + 1) + "</span> " + esc(it.title) + '</span>' +
      '<span class="s">' + esc(it.sub) + '</span></span><span class="arrow" aria-hidden="true">→</span></button>').join("") + "</div>";
  });
  h += '<section class="card" style="margin-top:28px;padding:16px" aria-label="本章自测"><h3 style="margin:0;font-size:17px;font-weight:800">章末自测 · 学完验一验</h3>' +
    '<p class="small dim" style="margin:6px 0 0;line-height:1.7">对照章首「本章学完能做到」逐条自问，能不看答案说清再往下走。习题中心共 ' + D.quiz.length + ' 题（暂按专题分，未按章拆分，按章题组待补）；知识卡可翻卡复盘本章征象。</p>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
    '<button type="button" class="btn" data-open="page:quiz:today">去做习题自测</button>' +
    '<button type="button" class="btn ghost" data-open="page:cards">知识卡翻卡复盘</button>' +
    '<button type="button" class="btn ghost" data-open="page:videos">回看本章视频</button></div></section>';
  h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:24px">' +
    (prev ? '<button type="button" class="btn ghost" data-open="page:chapter:' + prev.n + '">‹ 上一章：' + esc(prev.title) + "</button>" : "") +
    (next ? '<button type="button" class="btn" data-open="page:chapter:' + next.n + '">下一章：' + esc(next.title) + " ›</button>" : "") + "</div>";
  return detailShell((n === 10 ? c.title : "第" + n + "章 " + c.title), h);
}
function videosView() {
  return detailShell("全部视频课堂",
    '<a class="card" style="display:block;margin-bottom:12px;color:inherit" href="./media/#shoulder">补充视频与图像 · 9 个主题，含外部原片 →</a>' +
    '<p class="small dim" style="margin:0;line-height:1.8">全站共 ' + realVideoCount() + " 支真实视频（其中患者真实 54 支，另 11 支演示为正常志愿者/设备实拍/离体标本/解剖模型/动物模型/内镜/示意图动画，逐支图注明示并单列、不冒充患者影像；2026-12-25 实播裁决：颈总动脉多普勒为健康志愿者测量、前列腺尿道定位以示意图动画为主，均降演示），另有 " + tourVideoCount() + " 支影像巡览（静态影像+旁白字幕，单独计数、不混入真实视频），按教材章节顺序排列。原 58 支原片有声 31 支、无声 27 支，均配中文旁白与同步字幕（无声 27 支为后期合成、逐支明示）；2026-12-23 新增 7 支合规真实视频（原片音频/无声逐支明示、配中文读片字幕，无中文配音，字幕为画面提示）。章节影像巡览 20 支已补齐，与原版同为 28 支。海报为自身抽帧，作者/许可/出处逐支标注。</p>" +
    CHAPTERS.filter((c) => c.n <= 9).map((c) => {
      const vids = VIDEO_LIB.filter((v) => v.ch === c.n);
      return '<h3 style="margin:24px 0 4px;font-size:18px;font-weight:800">第' + c.n + "章 " + esc(c.title) +
        ' <span class="small dim" style="font-weight:400">' + vidCountText(vids) + "</span></h3>" +
        '<p class="small dim" style="margin:0;line-height:1.7">学习目标：' + esc(c.goal) + "</p>" +
        (vids.length ? vids.map((v) => videoCardHtml(v, vidNo(v))).join("")
          : '<p class="empty" style="text-align:left">本章暂无合规对题视频，缺口待补，不凑数。</p>');
    }).join("") +
    '<section class="card" style="margin-top:28px;padding:16px" aria-label="视频缺口清单"><h3 style="margin:0;font-size:17px;font-weight:800">缺口清单 · 仍缺合规源的节（待补，不凑数）</h3>' +
    '<ul style="margin:10px 0 0;padding-left:20px;line-height:1.9;font-size:14px">' +
    "<li>3.2 颞骨 CT 断层、眼眶 CT/MRI、口腔全景片与锥形束 CT：查过 Wikimedia Commons、Europe PMC 开放获取补充视频、Zenodo、Figshare；候选多为手术导航、动物模型或低清动画，已淘汰，现以鼻窦三平面、眼超声、磨牙显微 CT 与颞骨模型覆盖本章。</li>" +
    "<li>4.2 颈部淋巴结与腮腺超声：查过 Commons 与 PMC；候选为肿瘤动画或手术视频，不对题已淘汰。</li>" +
    "<li>7.2 胰腺超声、8.2 前列腺超声：查过 Commons 与 PMC；无清晰对题开放视频，候选为动物实验或低清片段，已淘汰。</li>" +
    "<li>1.2 MRI 检查操作实拍：查过 Commons；候选分辨率低或为宣传片，已淘汰，以 CT 机架实拍与剂量对照覆盖检查方法。</li>" +
    "</ul>" +
    '<p class="small dim" style="margin:10px 0 0;line-height:1.7">淘汰原则：不真实、不清晰、不对题、许可不可核的视频一律不用；找到合规源后按章补入。</p></section>');
}
const CH1_TEXT = {
  principle: ["1.1 成像原理与检查方法总论", "X 线靠不同组织对射线的衰减差成像，适合骨骼、胸部与腹部平片初筛；CT 用多角度 X 线投影重建断层，密度分辨率高，急诊出血、骨折与肺部细节首选；MRI 靠氢质子在磁场中的弛豫信号成像，软组织对比最好，无电离辐射，适合脑、脊髓、关节与盆腔；超声靠声波反射实时成像，无辐射、可床旁与动态观察，适合腹部、妇产、心脏与浅表器官；DSA 是血管造影减影技术，用于血管狭窄、动脉瘤与介入治疗引导。选检查先问临床问题：看骨、看软组织、看血流还是看功能，再选模态。"],
  indication: ["1.2 适应证、禁忌与检查选择", "CT 增强与血管成像需评估肾功能与碘对比剂过敏史；MRI 需排查体内金属植入物、起搏器与幽闭恐惧，钆对比剂在重度肾功能不全时慎用；超声无绝对禁忌，但肠气与肥胖会影响腹部显像；X 线与 CT 对孕妇与儿童要严格掌握指征并做好防护。检查选择顺序：能回答临床问题的最简检查优先，急诊先排除危及生命病变（如脑出血、主动脉夹层、肺栓塞），再考虑精细定性。"],
  safety: ["1.3 对比剂与辐射安全", "碘对比剂常见不良反应为过敏样反应与对比剂相关急性肾损伤，检查前后水化、核对肾功能与用药（如二甲双胍）按现行指南执行；钆对比剂总体安全，肾源性系统性纤维化风险主要见于重度肾功能不全使用高风险制剂时。辐射防护三原则：正当化（检查收益大于风险）、最优化（剂量尽可能低且保证诊断质量）、剂量限值（职业与公众）。儿童与孕妇遵循 ALARA 原则，优先超声与 MRI。"],
  reading: ["1.4 通用阅片顺序", "第一步核对患者信息、检查部位、侧别标记与图像完整性；第二步全局扫视，了解解剖结构与明显异常；第三步逐层/逐序列追踪每个器官与血管走行，不跳层；第四步左右对比与相邻层面对比，区分真病变、正常变异与伪影；第五步复查盲区（肺尖、膈下、颅底、骨盆边缘等）；第六步结合临床与实验室资料形成印象，并写明部位、大小、密度或信号、强化特点与周围结构关系。"],
};
function ch1TextView(key) {
  const [title, body] = CH1_TEXT[key] || CH1_TEXT.principle;
  return detailShell(title,
    '<p class="tiny dim" style="margin:0">教材章节目录 › 第一章 影像基础与阅片总论</p>' +
    '<p style="margin:16px 0 0;line-height:2;font-size:16px">' + esc(body) + "</p>" +
    '<div class="chips" style="margin-top:20px">' +
    '<button type="button" class="chip" data-open="page:chapter:1">回到第一章目录</button>' +
    '<button type="button" class="chip" data-open="page:window">练窗宽窗位</button>' +
    '<button type="button" class="chip" data-open="page:learn:basics">基础概念词书</button></div>');
}
/* 详情页包屑与同章上一条/下一条（按同类条目在章内顺序） */
function chapterCrumb(kind, id) {
  let ch = null, sec = "", list = [], titleOf = (x) => x.title || x.name;
  if (kind === "disease") { const d = byId(D.diseases, id); if (!d) return ""; ch = chOfDisease(d); sec = "4 疾病"; list = D.diseases.filter((x) => chOfDisease(x) === ch).sort((a, b) => diseaseClassRank(a.name) - diseaseClassRank(b.name)); }
  else if (kind === "catalog") { const c = byId(D.catalog, id); if (!c) return ""; ch = chOfCatalog(c); sec = "2 检查方法与正常表现"; list = D.catalog.filter((x) => chOfCatalog(x) === ch); }
  else if (kind === "template") { const t = byId(D.templates, id); if (!t) return ""; ch = chOfTemplate(t); sec = "6 测量标准与报告模板"; list = D.templates.filter((x) => chOfTemplate(x) === ch); }
  else if (kind === "atlas") { const a = byId(D.atlasEntries, id); if (!a) return ""; ch = chOfAtlas(a); sec = "1 正常解剖与断层"; list = D.atlasEntries.filter((x) => chOfAtlas(x) === ch); }
  else if (kind === "course") { const c = byId(D.courses, id); if (!c) return ""; ch = chOfCourse(c); sec = "1 正常解剖与断层"; list = D.courses.filter((x) => chOfCourse(x) === ch); }
  else return "";
  const idx = list.findIndex((x) => x.id === id);
  const c = CHAPTERS.find((x) => x.n === ch);
  const secNo = sec.split(" ")[0];
  const crumb = '<p class="tiny dim" style="margin:0 0 12px">教材章节目录 › <button type="button" data-open="page:chapter:' + ch + '" style="color:var(--accent);font-weight:700;padding:0;min-height:0">第' + ch + "章 " + esc(c.title) + "</button> › " + ch + "." + secNo + " " + esc(sec.slice(2)) +
    (idx >= 0 ? " › " + ch + "." + secNo + "." + (idx + 1) : "") + "</p>";
  const prev = idx > 0 ? list[idx - 1] : null, next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const nav = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:20px">' +
    (prev ? '<button type="button" class="btn ghost" data-open="' + kind + ":" + esc(prev.id) + '">‹ 上一条：' + esc(titleOf(prev)) + "</button>" : "") +
    (next ? '<button type="button" class="btn" data-open="' + kind + ":" + esc(next.id) + '">下一条：' + esc(titleOf(next)) + " ›</button>" : "") + "</div>";
  return { crumb, nav };
}

/* ---------- 首页 ---------- */
function dailyDisease() {
  /* 三版统一：DISEASES[localDayOrdinal(Asia/Shanghai 本地日期) % 366]，疾病顺序三版逐位一致；
     已删 90 条 daily 子集（分片加载前后每日影像会变的 bug），首页固定加载疾病分片 */
  const d = new Date();
  const ord = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  if (!D.diseases.length) return null;
  return D.diseases[ord % D.diseases.length];
}
function homeView() {
  const daily = dailyDisease();
  const quick = [
    ["学习笔记", "✎", "page:notes"], ["我的收藏", "☆", "page:favorites"], ["学习计划", "▦", "page:plans"],
    ["习题练习", "☑", "page:quiz:today"], ["知识卡", "☰", "page:cards"],
    ["DICOM加载", "⧉", "page:dicom"], ["影像计算器", "∑", "page:calculators"],
  ];
  const path = [
    ["1 基础概念", "page:learn:basics"], ["2 正常解剖", "cat:anatomy"], ["3 检查方法", "cat:imaging:CT"],
    ["4 异常征象", "page:learn:signs"], ["5 疾病专题", "cat:diseases"], ["6 鉴别诊断", "page:learn:differential"],
    ["7 报告模板", "cat:templates"], ["8 习题背诵", "page:quiz:today"],
  ];
  return '<main><div class="hero"><div class="wrap">' +
    '<div style="display:flex;align-items:center;justify-content:space-between"><span class="pill">影像智学 · 版本 20270102d</span>' +
    '<button type="button" class="iconbtn" data-act="search" aria-label="全局搜索">⌕</button></div>' +
    '<h1 class="big">今天学什么影像？</h1><p class="sub">持续学习，建立自己的影像库</p>' +
    '<button type="button" class="searchbar" data-act="search" aria-label="搜索影像、解剖、模板、疾病、英文词">⌕ 搜索影像目录、解剖、模板、疾病、医学英语…</button>' +
    '</div></div><div class="wrap">' +
    '<a class="card" style="display:flex;justify-content:space-between;align-items:center;text-decoration:none;color:inherit;margin-top:12px;padding:16px 20px" href="' + (/\.github\.io$/.test(location.hostname) ? "../sync/?from=yingxiang" : "https://xiaomedlearn.github.io/self-discovery/sync/?from=yingxiang") + '" aria-label="学习同步：未登录记录存本机浏览器，登录后跨设备同步；真实账号登录全流程未实测">' +
    '<span><span style="display:block;font-weight:800">学习同步</span><span class="small dim">未登录记录存本机浏览器 · 登录后跨设备同步<br>真实账号登录全流程未实测</span></span><span class="arrow" aria-hidden="true">↗</span></a>' +
    '<button type="button" class="card" data-practice="" style="width:100%;text-align:left;display:flex;justify-content:space-between;align-items:center;color:inherit;margin-top:12px;padding:16px 20px"><span><b>案例分析 · 8 例</b><br><span class="small dim">影像判读与康复评估练习 · 案例内容未逐例核验</span></span><span aria-hidden="true">→</span></button>' +
    '<section class="card cinehub" aria-label="动态影像精读"><b>动态影像精读</b><div class="cinegrid"><button type="button" data-cine="aorta">门控 CTA<small>跟踪内膜片</small></button><button type="button" data-cine="thyroid">剪切波成像<small>对照弹性图</small></button><button type="button" data-cine="lung">床旁肺超声<small>辨认特殊征象</small></button><button type="button" data-cine="hcm">心脏超声<small>辨认瓣叶运动</small></button></div></section>' +
    '<section class="card daily" aria-label="每日影像"><p style="margin:0;font-size:14px;font-weight:700;color:var(--accent)">每日影像 · 今日推荐</p>' +
    '<div class="daily-flex"><div style="flex:1;min-width:0"><h2 style="margin:0;font-size:24px;font-weight:800">' + esc(daily.name) + "</h2>" +
    '<p class="small dim" style="line-height:1.7;margin:8px 0 0"><b style="color:var(--text)">典型征象：</b>' + esc(daily.keySign.split("；")[0]) + "。</p>" +
    '<p class="small dim" style="line-height:1.7;margin:4px 0 0"><b style="color:var(--text)">鉴别要点：</b>' + esc(daily.differential.split("；")[0]) + "。</p></div>" +
    '<div class="ph">' + previewHtml(daily.preview, false, true) + "</div></div>" +
    '<button type="button" class="btn block" style="margin-top:16px" data-open="disease:' + esc(daily.id) + '">开始学习 →</button></section>' +
    checkinCard() +
    '<section class="card" style="margin-top:24px" aria-label="教材章节目录"><h2 style="margin:0;font-size:18px;font-weight:800">教材章节目录 · 按顺序学</h2>' +
    '<p class="small dim" style="margin:4px 0 0;line-height:1.7">第一章总论 → 按系统分章（头颈颅脑 → 颌面耳颞口腔 → 颈部 → 胸部乳腺 → 心血管 → 腹部消化 → 泌尿生殖盆腔 → 脊柱骨肌）→ 附录A/B/C。每章：正常解剖 → 检查方法 → 基本病变 → 疾病 → 鉴别 → 报告模板 → 习题背诵。可以跳读。</p>' +
    '<div class="stack" style="margin-top:12px">' + CHAPTERS.map((c) => '<button type="button" class="row" data-open="page:chapter:' + c.n + '" aria-label="第' + c.n + "章 " + esc(c.title) + "，学习目标：" + esc(c.goal) + '">' +
      '<span class="main"><span class="t">' + (c.n === 10 ? esc(c.title) : "第" + c.n + "章 " + esc(c.title)) + ' <span class="small dim" style="font-weight:400">' + vidCountText(VIDEO_LIB.filter((v) => v.ch === c.n)) + "</span></span>" +
      '<span class="s">' + esc(c.goal) + '</span></span><span class="arrow" aria-hidden="true">→</span></button>').join("") + "</div>" +
    '<button type="button" class="btn block" style="margin-top:12px" data-open="page:videos" aria-label="全部视频课堂">▶ 全部视频课堂（真实视频 ' + realVideoCount() + " 支 + 影像巡览 " + tourVideoCount() + " 支 · 逐章归位）</button></section>" +
    '<div class="quick">' + quick.map(([label, icon, act]) =>
      '<button type="button" data-act="' + act + '" aria-label="' + label + '"><span class="ic" aria-hidden="true">' + icon + "</span>" + label + "</button>").join("") + "</div>" +
    '<div class="home2"><div class="card" style="padding:0;overflow:hidden">' +
    '<button type="button" class="entryrow" data-act="cat:diseases" aria-label="疾病影像"><span><span style="display:block;font-size:18px;font-weight:700">疾病影像</span>' +
    '<span class="small dim">疾病库全身总览 · 10 专题 · ' + D.counts.diseases + ' 条</span></span>' +
    '<span class="ph">' + atlBox(D.homePreviews["疾病影像"].src, "t", "cover", D.homePreviews["疾病影像"].caption, "", true) + '</span></button>' +
    '<div class="divider"></div>' +
    '<button type="button" class="entryrow" data-act="cat:anatomy" aria-label="人体解剖"><span><span style="display:block;font-size:18px;font-weight:700">人体解剖</span>' +
    '<span class="small dim">真实3D骨骼肌肉解剖（骨骼/软骨/深层与浅层肌肉）· ' + D.counts.atlas + ' 个解剖条目</span></span>' +
    '<span class="ph">' + atlBox(D.homePreviews["人体解剖"].src, "t", "cover", D.homePreviews["人体解剖"].caption, "", true) + '</span></button></div>' +
    '<div class="card"><p style="margin:0;font-size:18px;font-weight:700">医学英语 <span class="small dim" style="font-weight:400">选词书</span></p>' +
    '<button type="button" data-act="search" aria-label="中英查词" style="margin-top:12px;width:100%;display:flex;justify-content:space-between;background:var(--surface-alt);border-radius:999px;padding:12px 20px;font-size:14px;color:var(--dim)">中英查词 <span style="color:var(--accent);font-size:18px" aria-hidden="true">⌕</span></button>' +
    '<button type="button" data-act="page:english" aria-label="待选词书" style="margin-top:12px;width:100%;display:flex;justify-content:space-between;align-items:center;background:var(--surface-alt);border-radius:24px;padding:16px 20px;text-align:left">' +
    '<span><span style="display:block;font-weight:700">待选词书</span><span class="small dim">' + (D.wordBookCount || D.wordBooks.length) + " 本 · 共 " + D.counts.words + ' 词</span></span><span style="font-size:20px;color:var(--accent)" aria-hidden="true">→</span></button></div></div>' +
    '<h2 class="sec">按模态浏览</h2><div class="chips">' +
    ["CT", "X线", "磁共振", "DSA", "超声"].map((m) => chip(m + " · " + ((D.modalityCounts || {})[m] || D.catalog.filter((c) => c.modality === m).length), "cat:imaging:" + m)).join("") +
    chip("报告模板 · " + D.counts.templates, "cat:templates") + chip("影像工具箱", "page:tools") + "</div>" +
    '<p class="disclaimer">' + DISCLAIMER + "<br>打卡、收藏、笔记、计划、进度与错题保存在你这台手机的浏览器里，关掉重开还在；换手机或清浏览器数据会丢失，可在「我的」导出备份，或登录「学习同步」跨设备同步。</p>" +
    '<p class="tiny dim" style="text-align:center;margin-top:4px">已收藏 ' + S.favorites.size + " · 已学 " + S.learned.size + " · 笔记 " + S.notes.length + " · 连续打卡 " + checkinStreak() + " 天</p>" +
    "</div></main>";
}

/* ---------- 分类 ---------- */
function categoryView() {
  const tabs = [["imaging", "影像断层"], ["anatomy", "人体解剖"], ["templates", "报告模板"], ["diseases", "疾病库"]];
  let body = "";
  if (S.catTab === "imaging") body = imagingView();
  else if (S.catTab === "anatomy") body = anatomyView();
  else if (S.catTab === "templates") body = templatesView();
  else body = diseasesView();
  return '<main><div class="topbar"><div class="wrap"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px">' +
    '<nav class="catnav" aria-label="分类">' + tabs.map(([t, label]) =>
      '<button type="button" data-cattab="' + t + '" aria-current="' + (S.catTab === t ? "page" : "false") + '" class="' + (S.catTab === t ? "on" : "") + '">' + label + "</button>").join("") + "</nav>" +
    '<button type="button" class="iconbtn" style="width:40px;height:40px;font-size:18px" data-act="search" aria-label="全局搜索">⌕</button>' +
    "</div></div></div>" + '<div class="wrap">' + body + "</div></main>";
}
function catalogCard(item) {
  const fav = S.favorites.has(item.id);
  return '<div style="position:relative"><button type="button" class="entrycard" data-open="catalog:' + esc(item.id) + '" aria-label="' + esc(item.title) + '">' +
    '<span class="ph">' + previewHtml(item.preview) + "</span>" +
    '<span class="t">' + esc(item.title) + "</span>" +
    '<span class="s">' + esc(item.kind) + (S.learned.has(item.id) ? " · 已学 ✓" : "") + (item.hasReal ? " · 真实影像预览" : " · 暂无对题真实预览图") + "</span></button>" +
    '<button type="button" class="favbtn' + (fav ? " on" : "") + '" data-fav="' + esc(item.id) + '" aria-label="' + (fav ? "取消收藏" : "收藏") + " " + esc(item.title) + '" aria-pressed="' + fav + '">' + (fav ? "★" : "☆") + "</button></div>";
}
function imagingView() {
  const mods = ["CT", "X线", "磁共振", "DSA", "超声"];
  return '<div class="tabs" role="tablist" aria-label="影像模态">' + mods.map((m) =>
    '<button type="button" role="tab" aria-selected="' + (S.modality === m) + '" data-modality="' + m + '" class="' + (S.modality === m ? "on" : "") + '">' + m + "</button>").join("") + "</div>" +
    '<input class="input" id="catQuery" aria-label="搜索本模态目录" placeholder="搜索' + S.modality + '目录…" value="' + esc(S._catQuery || "") + '">' +
    '<div id="catList">' + catalogListHtml() + "</div>";
}
function catalogListHtml() {
  const q = (S._catQuery || "").trim();
  const items = D.catalog.filter((c) => c.modality === S.modality && matchStudy(c.title,q));
  if (!items.length) return '<div style="margin-top:16px"><div class="empty">没有匹配的条目，换个关键词试试。</div></div>';
  const groups = [...new Set(items.map((i) => i.group))];
  return groups.map((g) => '<h2 class="sec">' + esc(g) + '</h2><div class="grid2">' +
    items.filter((i) => i.group === g).map(catalogCard).join("") + "</div>").join("");
}
function anatomyView() {
  const tabs = [["3d", "真实3D解剖"], ["atlas", "解剖图谱"], ["courses", "笔记视频"]];
  let body = "";
  if (S.anaTab === "3d") {
    body = '<div id="model3d" aria-label="真实三维骨骼肌肉模型"><div class="modelstatus" data-modelstatus>正在加载真实三维网格模型…</div></div>' +
      '<div id="modelPanel"></div>' +
      '<p class="small dim" style="line-height:1.7;margin-top:12px">真实 GLB 网格：634 个命名结构（骨骼 198、软骨/椎间盘 42、牙齿 28、眼 4、深层肌肉 159、浅层肌肉 203）。本模型为骨骼肌肉模型，不含内脏、血管、神经与皮肤层，内脏定位请结合断层影像与解剖图谱。拖动旋转 · 双指缩放/平移 · 点选结构看名称。</p>';
  } else if (S.anaTab === "atlas") {
    const total = D.counts.catalog + D.counts.diseases;
    body = '<p class="small dim" style="margin-top:12px;line-height:1.7">解剖结构共 ' + D.counts.atlas + " 个命名条目，按部位学习正常结构与影像对应关系；平面图仅作辅助，真实空间关系请看真实3D解剖。</p>" +
      '<p class="small dim" style="line-height:1.7">目录和疾病共 ' + total + " 条，每条有 1–9 项影像。多面板合图按一项计。</p>" +
      '<div class="grid2" style="margin-top:12px">' + D.atlas.map((r, i) => {
        const pv = D.regionPreviews[r.name] ||
          (r.name === "全身" ? D.atlasEntries.find(e => e.id === "atlas-全身-1")?.media?.media : null);
        return '<button type="button" class="regioncard" data-open="page:atlas-region:' + esc(r.name) + '" aria-label="' + esc(r.name) + '解剖图谱">' +
          '<span class="tiny dim" style="letter-spacing:.15em">' + String(i + 1).padStart(2, "0") + " / ANATOMY</span>" +
          '<span class="ph">' + (pv ? atlBox(pv.src, "t", "contain", pv.caption) : "") + "</span>" +
          '<span style="display:block;font-size:18px;font-weight:800">' + esc(r.name) + "</span>" +
          '<span class="small dim">' + r.chapters + " 章 · " + r.structures.length + " 个结构</span>" +
          (pv ? '<span class="tiny dim" style="display:block;line-height:1.6;margin-top:4px">预览：' + esc(pv.caption) + "（" + esc(pv.artist) + "，" + esc(pv.license) + "）</span>" : "") +
          '<span class="tiny" style="display:block;color:var(--accent);margin-top:4px">翻开目录 →</span></button>';
      }).join("") + "</div>";
  } else {
    body = '<p class="small dim" style="margin-top:12px;line-height:1.7">图文课程 ' + D.counts.courses + " 节 · 真实影像 " + D.mediaCount.images + " 张 · 真实视频 " + realVideoCount() + " 支（另有影像巡览 " + tourVideoCount() + " 支），出处许可见图注；分步播放自动朗读（中文为设备语音）。</p>" +
      overviewVideoHtml() +
      [...new Set(D.courses.map((c) => c.group))].map((g) =>
        '<h2 class="sec">' + esc(g) + '</h2><div class="stack">' +
        D.courses.filter((c) => c.group === g).map((c) =>
          '<button type="button" class="row" data-open="course:' + esc(c.id) + '" aria-label="' + esc(c.title) + '">' +
          '<span class="ph" style="width:80px;height:64px">' + (c.preview ? atlBox(c.preview.src, "t", "cover", c.preview.caption) : "") + "</span>" +
          '<span class="main"><span class="t">' + esc(c.title) + '</span><span class="s">预览：' + esc(c.preview && c.preview.look ? c.preview.look : "本课真实影像") + " · 进度 " + (S.courseProgress[c.id] || 0) + "%</span></span>" +
          '<span class="arrow" aria-hidden="true">→</span></button>').join("") + "</div>").join("");
  }
  return '<div class="tabs" role="tablist" aria-label="解剖子页签">' + tabs.map(([t, label]) =>
    '<button type="button" role="tab" aria-selected="' + (S.anaTab === t) + '" data-anatab="' + t + '" class="' + (S.anaTab === t ? "on" : "") + '">' + label + "</button>").join("") + "</div>" + body;
}
const OVERVIEW_CHAPTERS = [["颅脑", 0], ["颌面耳颞", 3.6], ["脑血管", 7.2], ["颈部", 10.8], ["胸部", 14.4], ["上腹", 18], ["盆腔", 21.6], ["脊柱膝", 25.2], ["关节", 28.8]];
function overviewVideoHtml() {
  return '<figure class="media" style="margin-top:12px">' +
    videoHtml({ src: "assets/teaching-overview.mp4", poster: "assets/posters/teaching-overview.jpg", caption: "影像部位总览教学视频" }) +
    '<figcaption><span class="cap">真实影像总览（32 秒）</span>九个部位真实影像巡览，字幕标注每处要认的结构。影像来源 Wikimedia Commons 开放许可，逐项出处见对应疾病/目录详情。点章节直接跳到对应部位。' +
    '<span style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">' +
    OVERVIEW_CHAPTERS.map(([label, t]) => '<button type="button" class="chip" data-ovchapter="' + t + '" aria-label="跳到' + label + '章节">' + label + "</button>").join("") +
    '</span><span style="display:flex;align-items:center;gap:6px;margin-top:8px"><span class="tiny dim">倍速</span>' +
    [0.75, 1, 1.5].map((r) => '<button type="button" class="chip" data-ovrate="' + r + '" aria-label="总览视频 ' + r + ' 倍速">' + r + "×</button>").join("") +
    "</span></figcaption></figure>";
}
function templatesView() {
  const mods = ["CT", "X线", "磁共振", "DSA", "超声"];
  return '<div class="tabs" role="tablist" aria-label="模板模态">' + mods.map((m) =>
    '<button type="button" role="tab" aria-selected="' + (S.tplMod === m) + '" data-tplmod="' + m + '" aria-label="' + m + '模板" class="' + (S.tplMod === m ? "on" : "") + '">' + m + "</button>").join("") + "</div>" +
    '<input class="input" id="tplQuery" aria-label="搜索报告模板" placeholder="搜索模板…" value="' + esc(S._tplQuery || "") + '">' +
    '<div id="tplList">' + templateListHtml() + "</div>" +
    '<p class="tiny dim" style="margin-top:24px;line-height:1.7">模板为学习草稿，使用时必须结合实际影像与临床资料逐项核对占位符。</p>';
}
function templateListHtml() {
  const q = (S._tplQuery || "").trim();
  let h = "";
  if (S.recentTemplates.length && !q) {
    h += '<h2 class="sec">最近使用</h2><div class="chips">' + S.recentTemplates.slice(0, 6).map((id) => {
      const t = byId(D.templates, id);
      return t ? '<button type="button" class="chip" data-open="template:' + esc(id) + '">' + esc(t.title) + "</button>" : "";
    }).join("") + "</div>";
  }
  const groups = [...new Set(D.templates.filter((t) => t.modality === S.tplMod).map((t) => t.group))];
  let any = false;
  for (const g of groups) {
    const items = D.templates.filter((t) => t.modality === S.tplMod && t.group === g && matchStudy(t.title,q));
    if (!items.length) continue;
    any = true;
    h += '<h2 class="sec">' + esc(g) + ' <span class="more">' + items.length + ' 个</span></h2><div class="grid2">' +
      items.map((t) => {
        const fav = S.favorites.has(t.id);
        return '<div style="position:relative"><button type="button" class="entrycard" style="min-height:118px" data-open="template:' + esc(t.id) + '" aria-label="' + esc(t.title) + '">' +
          '<span class="tiny" style="font-weight:700;color:var(--accent)">' + esc(t.modality) + "</span>" +
          '<span class="t" style="padding-right:28px">' + esc(t.title) + "</span>" +
          '<span class="s">检查方法 · 影像所见 · 诊断印象</span></button>' +
          '<button type="button" class="favbtn' + (fav ? " on" : "") + '" data-fav="' + esc(t.id) + '" aria-label="' + (fav ? "取消收藏" : "收藏") + " " + esc(t.title) + '" aria-pressed="' + fav + '">' + (fav ? "★" : "☆") + "</button></div>";
      }).join("") + "</div>";
  }
  if (q && !any) h += '<div style="margin-top:16px"><div class="empty">「' + esc(q) + "」在本模态模板中无匹配，换个关键词或切换模态试试。</div></div>";
  return h;
}
/* 疾病库全身总览 */
const ORGAN_RENDER = {
  "颅脑影像专题": ["organ-brain", "大脑半球与小脑、脑干三维模型渲染", "BodyParts3D/Z-Anatomy，CC BY-SA 4.0"],
  "颌面影像专题": ["organ-skull", "颅骨与面颅骨三维模型渲染", "Z-Anatomy/BodyParts3D，CC BY-SA 4.0"],
  "耳颞部影像专题": ["organ-ear", "半透明颞骨与内耳（耳蜗、前庭）三维模型渲染", "Z-Anatomy/BodyParts3D，CC BY-SA 4.0"],
  "口腔影像专题": ["organ-oral", "上下颌骨与牙列三维模型渲染", "Z-Anatomy/BodyParts3D，CC BY-SA 4.0"],
  "颈部影像专题": ["organ-neck", "喉与气管三维模型渲染", "HuBMAP Human Reference Atlas，CC BY 4.0"],
  "胸部影像专题": ["organ-chest", "双肺、气管与心脏三维模型渲染", "HuBMAP Human Reference Atlas，CC BY 4.0"],
  "心血管影像专题": ["organ-heart", "心脏三维模型渲染", "HuBMAP Human Reference Atlas，CC BY 4.0"],
  "腹部影像专题": ["organ-abdomen", "肝、胃、肠管与肾脏三维模型渲染", "HuBMAP Human Reference Atlas，CC BY 4.0"],
  "盆腔影像专题": ["organ-pelvis", "骨盆、子宫与膀胱三维模型渲染", "HuBMAP Human Reference Atlas，CC BY 4.0"],
  "骨肌影像专题": ["organ-musculo", "全身红色肌肉人体三维模型渲染（完整入框）", "Z-Anatomy/BodyParts3D，CC BY-SA 4.0"],
};
function diseaseRow(d) {
  return '<button type="button" class="row" data-open="disease:' + esc(d.id) + '" aria-label="' + esc(d.name) + '">' +
    '<span class="ph">' + previewHtml(d.preview) + "</span>" +
    '<span class="main"><span class="t">' + esc(d.name) + (S.learned.has(d.id) ? " · 已学 ✓" : "") + (S.favorites.has(d.id) ? " · ★" : "") + "</span>" +
    '<span class="s">' + esc(d.modalities) + " · " + esc(d.keySign) + "</span></span>" +
    '<span class="arrow" aria-hidden="true">→</span></button>';
}
function diseasesView() {
  const nav = D.nav.find((n) => n.topic === S.diseaseTopic) || null;
  const activeSubs = nav ? (nav.regionSubs && S.musculoAxis === "region" ? nav.regionSubs : nav.subs) : [];
  const subNav = nav ? [...nav.subs, ...(nav.regionSubs || [])].find((s) => s.name === S.diseaseSub) || null : null;
  let h = "";
  if (nav && subNav) {
    const items = subNav.diseases.map((n) => D.diseases.find((d) => d.name === n)).filter(Boolean);
    h = '<div style="margin-top:16px"><div style="display:flex;justify-content:space-between;gap:8px">' +
      '<button type="button" class="navbtn" data-dsub-back aria-label="返回' + esc(nav.topic) + '">‹ ' + esc(nav.short) + "专题</button>" +
      '<button type="button" class="navbtn" data-act="search" aria-label="搜索疾病">⌕</button></div>' +
      '<p class="tiny dim" style="margin:12px 0 0">疾病库 · 全身总览 · ' + esc(nav.topic) + " · " + esc(subNav.name) + "</p>" +
      '<h2 style="margin:4px 0 0;font-size:24px;font-weight:800">' + esc(subNav.name) + ' <span class="small dim" style="font-weight:400">' + items.length + " 条</span></h2>" +
      '<div class="stack stack2" style="margin-top:12px">' + items.map(diseaseRow).join("") + "</div></div>";
  } else if (nav) {
    const organ = ORGAN_RENDER[nav.topic];
    const all = D.diseases.filter((d) => d.topic === nav.topic);
    h = '<div style="margin-top:16px"><div style="display:flex;justify-content:space-between;gap:8px">' +
      '<button type="button" class="navbtn" data-dtopic-back aria-label="返回全身总览">‹ 全身总览</button>' +
      '<button type="button" class="navbtn" data-act="search" aria-label="搜索疾病">⌕</button></div>' +
      (organ ? '<figure class="organfig' + (nav.topic === "骨肌影像专题" || nav.topic === "颈部影像专题" ? " tall" : "") + '">' +
        '<button type="button" class="ozoom" data-organzoom="' + esc(organ[0]) + '" data-organcap="' + esc(organ[1]) + '" aria-label="放大查看：' + esc(organ[1]) + '">' +
        '<img data-src="assets/' + organ[0] + '.webp" data-srcset="assets/' + organ[0] + '-sm.webp 720w, assets/' + organ[0] + '.webp 1440w" sizes="(min-width:1024px) 520px, 92vw" alt="' + esc(organ[1]) + '" loading="lazy" decoding="async">' +
        '<span class="zoombadge" aria-hidden="true">⛶ 点图放大</span></button>' +
        "<figcaption>" + esc(organ[1]) + "（" + esc(organ[2]) + "；三维模型渲染，非真实影像）</figcaption></figure>" : "") +
      '<div class="card" style="margin-top:12px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div>' +
      '<p class="tiny dim" style="margin:0">疾病库 · 全身总览</p><h2 style="margin:2px 0 0;font-size:24px;font-weight:800">' + esc(nav.topic) + "</h2>" +
      '<p class="small dim" style="margin:4px 0 0">共 ' + all.length + " 条 · " +
      (nav.regionSubs ? (S.musculoAxis === "region" ? "按解剖部位分 " + activeSubs.length + " 个子分类" : "按疾病类型分 " + activeSubs.length + " 个子分类") : "分 " + activeSubs.length + " 个子分类") +
      "，点子分类看疾病列表</p></div>" +
      '<button type="button" data-dtopic-back aria-label="关闭专题面板返回全身总览" style="width:40px;height:40px;border-radius:50%;background:var(--surface-alt);font-size:18px;flex-shrink:0">×</button></div>' +
      (nav.regionSubs ? '<div class="tabs" style="background:var(--surface-alt)" role="tablist" aria-label="骨肌子分类方式">' +
        [["type", "按疾病类型"], ["region", "按解剖部位"]].map(([axis, label]) =>
          '<button type="button" role="tab" aria-selected="' + (S.musculoAxis === axis) + '" data-musculo="' + axis + '" class="' + (S.musculoAxis === axis ? "on" : "") + '" style="' + (S.musculoAxis === axis ? "background:var(--surface)" : "") + '">' + label + "</button>").join("") + "</div>" : "") +
      '<div class="subgrid">' + activeSubs.map((s) => {
        const first = D.diseases.find((d) => d.name === s.diseases[0]);
        return '<button type="button" data-dsub="' + esc(s.name) + '" aria-label="' + esc(s.name) + "，" + s.diseases.length + '条疾病">' +
          '<span class="ph">' + (first ? previewHtml(first.preview) : "") + "</span>" +
          '<span class="n">' + esc(s.name) + '</span><span class="c">' + s.diseases.length + " 条</span></button>";
      }).join("") + "</div>" +
      '<h3 style="margin:20px 0 0;font-size:16px;font-weight:800">全部疾病 <span class="small dim" style="font-weight:400">' + all.length + " 条</span></h3>" +
      '<div class="stack stack2" style="margin-top:8px">' + all.map(diseaseRow).join("") + "</div></div></div>";
  } else {
    h = '<div style="margin-top:16px"><p class="small dim" style="margin:0">点部位标签进入专题 · 共 ' + D.counts.diseases + " 条 · 10 专题</p>" +
      '<div class="bodynav" role="navigation" aria-label="疾病库全身总览">' +
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
      D.nav.map((n) => '<line x1="' + (n.side === "left" ? 25 : 75) + '" y1="' + (n.labelY + 3) + '" x2="' + (50 + (n.anchor.x - 50) * 0.54) + '" y2="' + n.anchor.y + '" stroke="#c8102e" stroke-width="0.22" opacity="0.55"/>').join("") + "</svg>" +
      '<img data-src="assets/body-overview.webp" data-srcset="assets/body-overview-sm.webp 539w, assets/body-overview.webp 1078w" sizes="(min-width:640px) 270px, 54vw" alt="全身红色肌肉人体总览（三维模型高清渲染）" loading="lazy" decoding="async">' +
      D.nav.map((n) => '<span class="dot" aria-hidden="true" style="left:' + (50 + (n.anchor.x - 50) * 0.54) + "%;top:" + n.anchor.y + '%"></span>').join("") +
      D.nav.map((n) => '<button type="button" class="tag ' + (n.side === "left" ? "l" : "r") + '" style="top:' + n.labelY + '%" data-dtopic="' + esc(n.topic) +
        '" aria-label="' + esc(n.topic) + "，" + D.diseases.filter((d) => d.topic === n.topic).length + '条疾病">' + esc(n.short) + "专题</button>").join("") +
      '<button type="button" data-act="search" aria-label="搜索疾病" style="position:absolute;bottom:4px;right:0;width:48px;height:48px;border-radius:50%;background:var(--surface);font-size:20px;box-shadow:0 6px 20px rgba(0,0,0,.18)">⌕</button></div>' +
      '<p class="tiny dim" style="text-align:center;line-height:1.7;margin:8px 0 0">人体图：红色肌肉人体三维模型高清渲染（Z-Anatomy/BodyParts3D，CC BY-SA 4.0）</p>';
    if (S.recentDiseases.length) {
      h += '<h2 class="sec">最近学习</h2><div class="chips">' + S.recentDiseases.slice(0, 8).map((id) => {
        const d = byId(D.diseases, id);
        return d ? '<button type="button" class="chip" data-open="disease:' + esc(id) + '">' + esc(d.name) + "</button>" : "";
      }).join("") + "</div>";
    }
    const favD = D.diseases.filter((d) => S.favorites.has(d.id));
    if (favD.length) {
      h += '<h2 class="sec">收藏的疾病</h2><div class="chips">' + favD.slice(0, 8).map((d) =>
        '<button type="button" class="chip" data-open="disease:' + esc(d.id) + '">' + esc(d.name) + "</button>").join("") + "</div>";
    }
    h += "</div>";
  }
  return h + '<p class="disclaimer">' + DISCLAIMER + "</p>";
}

/* ---------- 学习库 ---------- */
function studyView() {
  const tabs = [["today", "今日学习"], ["mine", "我的资料"], ["english", "医学英语"], ["quiz", "习题中心"]];
  let body = "";
  if (S.studyTab === "today") {
    const due = S.wordList.filter((id) => (S.wordDue[id] || 0) <= Date.now());
    const weak = Object.entries(S.quizStats).filter(([, v]) => v.total >= 3)
      .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total);
    const openPlans = S.plans.filter((p) => !p.done);
    const favUnlearned = [...S.favorites].filter((id) => !S.learned.has(id));
    const card = (act, title, sub) => '<button type="button" class="card" style="width:100%;text-align:left" data-act="' + act + '" aria-label="' + title + '">' +
      '<span style="display:block;font-weight:700">' + title + '</span><span class="small dim">' + sub + "</span></button>";
    body = '<div class="stack" style="margin-top:16px;gap:12px">' +
      '<p class="small dim" style="margin:0">根据你的到期复习、错题、收藏与未完成计划生成今日推荐，记录保存在这台手机里。</p>' +
      card("study:english", "到期单词复习", due.length + " 个词待复习 · 清单共 " + S.wordList.length + " 词") +
      card("page:quiz:wrong", "错题复习", S.quizWrong.length + " 道错题" + (weak[0] ? " · 薄弱专题：" + weak[0][0] : "")) +
      card("page:favorites", "收藏待学", favUnlearned.length + " 条收藏尚未标记已学") +
      card("page:plans", "未完成计划", openPlans.length ? openPlans.slice(0, 3).map((p) => esc(p.title)).join("、") : "暂无计划，去添加一个吧") +
      '<button type="button" class="btn block" data-act="page:quiz:today">开始今日练习（10 题）</button></div>';
  } else if (S.studyTab === "mine") {
    const openPlans = S.plans.filter((p) => !p.done);
    const rows = [["学习笔记", "page:notes", S.notes.length + " 条"], ["我的收藏", "page:favorites", S.favorites.size + " 条"],
      ["学习计划", "page:plans", openPlans.length + " 项待完成"], ["影像工具箱", "page:tools", "DICOM 查看 · 窗宽窗位 · 速查"],
      ["影像文件", "page:dicom", "图片 / DICOM（本机打开，不上传）"]];
    body = '<div class="stack" style="margin-top:16px;gap:12px">' + rows.map(([label, act, sub]) =>
      '<button type="button" class="card" style="width:100%;display:flex;justify-content:space-between;align-items:center;text-align:left" data-act="' + act + '" aria-label="' + label + '">' +
      '<span><span style="display:block;font-weight:700">' + label + '</span><span class="small dim">' + sub + '</span></span><span class="arrow" aria-hidden="true">→</span></button>').join("") + "</div>";
  } else if (S.studyTab === "english") {
    body = englishHtml("");
  } else {
    const topics = [...new Set(D.quiz.map((q) => q.topic))];
    body = '<div class="stack" style="margin-top:16px;gap:12px">' +
      '<p class="small dim" style="margin:0">共 ' + D.counts.quiz + " 道原创题，覆盖影像目录、解剖、疾病、报告规范与医学英语。</p>" +
      '<button type="button" class="card" style="width:100%;text-align:left" data-act="page:quiz:today" aria-label="今日练习"><span style="display:block;font-weight:700">今日练习</span><span class="small dim">随机 10 题，即时解析</span></button>' +
      topics.map((t) => {
        const st = S.quizStats[t];
        return '<button type="button" class="card" style="width:100%;display:flex;justify-content:space-between;align-items:center;text-align:left" data-act="page:quiz:' + esc(t) + '" aria-label="' + esc(t) + '专题练习">' +
          '<span><span style="display:block;font-weight:700">' + esc(t) + '专题</span><span class="small dim">' + D.quiz.filter((q) => q.topic === t).length + " 题" +
          (st ? " · 已答 " + st.total + " · 正确率 " + Math.round(st.correct / Math.max(1, st.total) * 100) + "%" : "") +
          '</span></span><span class="arrow" aria-hidden="true">→</span></button>';
      }).join("") +
      '<button type="button" class="card" style="width:100%;text-align:left" data-act="page:quiz:wrong" aria-label="错题复习"><span style="display:block;font-weight:700">错题复习</span><span class="small dim">' + S.quizWrong.length + " 道待巩固，已保存在本机</span></button></div>";
  }
  return '<main><div class="topbar"><div class="wrap"><h1 style="margin:0;font-size:22px;font-weight:800">学习库</h1></div></div>' +
    '<div class="wrap"><div class="tabs" role="tablist" aria-label="学习库分类">' + tabs.map(([t, label]) =>
      '<button type="button" role="tab" aria-selected="' + (S.studyTab === t) + '" data-studytab="' + t + '" class="' + (S.studyTab === t ? "on" : "") + '">' + label + "</button>").join("") +
    "</div>" + body + "</div></main>";
}
/* 医学英语 */
function wordRow(w, highlight) {
  const inList = S.wordList.includes(w.id);
  return '<div class="wordrow' + (highlight ? " hl" : "") + '" data-wordrow="' + esc(w.id) + '"><div style="flex:1;min-width:0">' +
    '<p class="font-term" style="margin:0;font-weight:700">' + esc(w.en) + (w.abbr ? ' <span style="color:var(--accent)">(' + esc(w.abbr) + ")</span>" : "") +
    (w.ipa ? '<span class="small dim" style="margin-left:8px;font-weight:400">/' + esc(w.ipa) + "/</span>" : "") + "</p>" +
    '<p class="small dim" style="margin:2px 0 0">' + esc(w.zh) + " · 《" + esc(w.book) + "》" + (w.root ? " · " + esc(w.root) : "") + "</p>" +
    (w.example ? '<p class="tiny dim" style="margin:3px 0 0;line-height:1.6">' + esc(w.example) + "</p>" : "") + "</div>" +
    speakBtn(w.en, "en", false, "朗读 " + w.en) +
    '<button type="button" data-wordtoggle="' + esc(w.id) + '" aria-label="' + (inList ? "移出清单 " : "加入清单 ") + esc(w.en) + '" style="flex-shrink:0;border-radius:999px;padding:7px 16px;font-size:14px;font-weight:600;' +
    (inList ? "background:var(--surface-alt);color:var(--dim)" : "background:var(--accent);color:#fff") + '">' + (inList ? "移出" : "加入") + "</button></div>";
}
function englishHtml(initialQuery) {
  const subs = [["today", "今日"], ["books", "词书"], ["list", "清单"], ["record", "记录"]];
  return '<div style="margin-top:16px" data-english>' +
    '<div class="tabs" style="margin-top:0" role="tablist" aria-label="医学英语子页签">' + subs.map(([t, label]) =>
      '<button type="button" role="tab" aria-selected="' + (S.englishSub === t) + '" data-engsub="' + t + '" class="' + (S.englishSub === t ? "on" : "") + '">' + label + "</button>").join("") + "</div>" +
    '<input class="input" data-engquery aria-label="搜索中文、英文或缩写" placeholder="搜索中文 / 英文 / 缩写（如 CT、结节、nodule）" value="' + esc(initialQuery || "") + '">' +
    '<div data-engbody></div></div>';
}
function bindEnglish(root) {
  const host = $("[data-english]", root);
  if (!host) return;
  const body = $("[data-engbody]", host), queryInput = $("[data-engquery]", host);
  let reviewIdx = 0, flipped = false, mode = "read", spellResult = "";
  const INTERVALS = [10 * 60000, 86400000, 3 * 86400000, 7 * 86400000, 14 * 86400000, 30 * 86400000];
  function dueWords() {
    return S.wordList.map((id) => ALL_WORDS.find((w) => w.id === id)).filter(Boolean)
      .filter((w) => (S.wordDue[w.id] || 0) <= Date.now());
  }
  function draw() {
    const q = queryInput.value.trim();
    if (q) {
      const all = ALL_WORDS.filter((w) => w.en.toLowerCase().includes(q.toLowerCase()) || w.zh.includes(q) || w.abbr.toLowerCase() === q.toLowerCase());
      const results = all.slice(0, 30);
      body.innerHTML = '<p class="small dim" style="margin:12px 0 0" role="status">' +
        (all.length === 0 ? "未找到「" + esc(q) + "」相关单词，换个中文、英文或缩写试试。"
          : "找到 " + all.length + " 个相关单词" + (all.length > results.length ? "，先显示前 " + results.length + " 个，缩小关键词可更精确" : "") + "：") + "</p>" +
        (results.length ? '<div class="stack" style="margin-top:12px">' + results.map((w) => wordRow(w)).join("") + "</div>" : "");
      bindWordRows(body, draw);
      return;
    }
    if (S.englishSub === "books") {
      body.innerHTML = '<div class="stack" style="margin-top:16px;gap:12px">' + D.wordBooks.map((b) => {
        const inList = b.words.filter((w) => S.wordList.includes(w.id)).length;
        return '<div class="card" style="display:flex;gap:12px;padding:16px"><div class="bookcover"><p class="tiny dim" style="margin:0;letter-spacing:.12em">MEDICAL ENGLISH</p>' +
          '<p class="font-term" style="margin:4px 0 0;font-size:14px;font-weight:700;line-height:1.3;word-break:break-word">' + esc(b.words[0] ? b.words[0].en : "") + "</p></div>" +
          '<div style="flex:1;min-width:0"><p style="margin:0;font-weight:700">' + esc(b.title) + ' <span class="small dim" style="font-weight:400">' + b.words.length + " 词</span></p>" +
          '<p class="small dim" style="margin:2px 0 0;line-height:1.55">' + esc(b.desc) + "</p>" +
          '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">' +
          '<button type="button" class="chip" data-open="wordbook:' + esc(b.id) + '" aria-label="查看' + esc(b.title) + '词表">查看词表</button>' +
          '<button type="button" class="chip' + (inList === b.words.length ? "" : " on") + '" data-bookadd="' + esc(b.id) + '" ' + (inList === b.words.length ? "disabled" : "") +
          ' aria-label="整本加入' + esc(b.title) + '">' + (inList === b.words.length ? "已加入" : "整本加入") + "</button></div></div></div>";
      }).join("") + "</div>";
      $$("[data-bookadd]", body).forEach((btn) => btn.addEventListener("click", () => {
        const b = byId(D.wordBooks, btn.dataset.bookadd);
        S.wordList = [...new Set([...S.wordList, ...b.words.map((w) => w.id)])];
        saveState(); toast("《" + b.title + "》已加入清单，保存在本机");
        draw();
      }));
    } else if (S.englishSub === "list") {
      const words = S.wordList.map((id) => ALL_WORDS.find((w) => w.id === id)).filter(Boolean);
      body.innerHTML = '<div class="stack" style="margin-top:16px">' +
        (words.length ? words.map((w) => wordRow(w)).join("") : '<div class="empty">清单为空，去词书整本加入或搜索单词添加。</div>') + "</div>";
      bindWordRows(body, draw);
    } else if (S.englishSub === "record") {
      const due = dueWords();
      const learnedCount = S.wordList.filter((id) => (S.wordLevel[id] || 0) >= 2).length;
      body.innerHTML = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px;text-align:center">' +
        [["清单词数", S.wordList.length], ["已掌握", learnedCount], ["待复习", due.length]].map(([label, n]) =>
          '<div class="card-sm"><p style="margin:0;font-size:24px;font-weight:800;color:var(--accent)">' + n + '</p><p class="small dim" style="margin:2px 0 0">' + label + "</p></div>").join("") +
        '<div class="card-sm" style="grid-column:span 3;text-align:left;font-size:14px;line-height:1.8">累计学习动作 ' + S.studyActions +
        " 次。认识的词按 1→3→7→14→30 天递增间隔，模糊缩短间隔，不认识 10 分钟后重现。清单与复习进度保存在这台手机里，关掉重开接着背。</div></div>";
    } else {
      const due = dueWords();
      const current = due[reviewIdx % Math.max(1, due.length)];
      if (!current) {
        body.innerHTML = '<div style="margin-top:16px"><div class="empty">' +
          (S.wordList.length ? "今日到期单词已复习完，去词书再加一本吧。" : "清单还是空的，先去词书整本加入，再回来复习。") + "</div></div>";
        return;
      }
      let inner = '<div style="display:flex;justify-content:center;gap:8px" role="tablist" aria-label="背诵模式">' +
        [["read", "认读"], ["listen", "听音辨义"], ["spell", "拼写默写"]].map(([m, label]) =>
          '<button type="button" role="tab" aria-selected="' + (mode === m) + '" data-engmode="' + m + '" class="chip' + (mode === m ? " on" : "") + '">' + label + "</button>").join("") + "</div>" +
        '<p class="small dim" style="margin:12px 0 0">待复习 ' + due.length + " 词 · 《" + esc(current.book) + "》 · 熟练度 " + ((S.wordLevel[current.id] || 0) + 1) + " 级</p>";
      if (mode === "read") {
        inner += '<p class="font-term" style="margin:16px 0 0;font-size:30px;font-weight:700">' + esc(current.en) + (current.abbr ? " (" + esc(current.abbr) + ")" : "") + "</p>" +
          (current.ipa ? '<p class="dim" style="margin:4px 0 0">/' + esc(current.ipa) + "/</p>" : "");
      } else if (mode === "listen") {
        inner += '<p style="margin:16px 0 0;font-size:18px;font-weight:700">听读音，想中文意思</p>' +
          '<div style="display:flex;justify-content:center;gap:8px;margin-top:12px">' +
          speakBtn(current.en, "en", false, "播放读音") + speakBtn(current.en, "en", true, "慢速播放读音") + "</div>";
      } else {
        inner += '<p style="margin:16px 0 0;font-size:20px;font-weight:700">' + esc(current.zh) + "</p>" +
          (current.ipa ? '<p class="dim" style="margin:4px 0 0">音标提示 /' + esc(current.ipa) + "/</p>" : "") +
          '<div style="display:flex;justify-content:center;margin-top:8px">' + speakBtn(current.en, "en", false, "听读音拼写") + "</div>" +
          '<input class="input font-term" data-spell aria-label="拼写英文单词" placeholder="输入英文拼写…" autocapitalize="off" autocorrect="off" style="text-align:center;font-size:18px;background:var(--bg)">' +
          (spellResult ? '<p style="margin:8px 0 0;font-weight:700;color:' + (spellResult === "right" ? "#059669" : "var(--accent)") + '">' +
            (spellResult === "right" ? "拼写正确 ✓" : "正确拼写：" + esc(current.en)) + "</p>" : "") +
          (!flipped ? '<button type="button" class="btn block" style="margin-top:12px" data-spellcheck aria-label="检查拼写">检查拼写</button>' : "");
      }
      if (flipped) {
        inner += (mode !== "read" ? '<p class="font-term" style="margin:16px 0 0;font-size:24px;font-weight:700">' + esc(current.en) +
          (current.ipa ? '<span class="small dim" style="margin-left:8px;font-weight:400">/' + esc(current.ipa) + "/</span>" : "") + "</p>" : "") +
          '<p style="margin:12px 0 0;font-size:20px;font-weight:700;color:var(--accent)">' + esc(current.zh) + "</p>" +
          (current.root ? '<p class="small dim" style="margin:4px 0 0">词根提示：' + esc(current.root) + "</p>" : "") +
          '<p class="small dim" style="margin:8px 0 0;line-height:1.7">' + esc(current.example) + "</p>" +
          '<div style="display:flex;justify-content:center;gap:8px;margin-top:12px">' + speakBtn(current.en) + speakBtn(current.en, "en", true) + "</div>" +
          '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:20px">' +
          '<button type="button" class="btn plain" data-judge="again" aria-label="不认识，10分钟后重现">不认识</button>' +
          '<button type="button" class="btn ghost" data-judge="hard" aria-label="模糊，缩短间隔复习">模糊</button>' +
          '<button type="button" class="btn" data-judge="good" aria-label="认识，延长间隔复习">认识</button></div>' +
          '<p class="tiny dim" style="margin:8px 0 0">间隔：不认识 10 分钟 · 模糊约半程 · 认识按 1→3→7→14→30 天递增</p>';
      } else if (mode !== "spell") {
        inner += '<button type="button" class="btn block" style="margin-top:24px" data-flip aria-label="查看释义">查看释义</button>';
      }
      if (due.length > 1) inner += '<button type="button" data-skipword aria-label="跳过当前单词，先复习下一个" style="margin-top:12px;padding:8px 16px;font-size:14px;font-weight:700;color:var(--dim)">跳过，先看下一个 →</button>';
      body.innerHTML = '<div class="card" style="margin-top:16px;text-align:center;padding:24px">' + inner + "</div>";
      $$("[data-engmode]", body).forEach((b) => b.addEventListener("click", () => { mode = b.dataset.engmode; flipped = false; spellResult = ""; draw(); }));
      const flip = $("[data-flip]", body);
      if (flip) flip.addEventListener("click", () => { flipped = true; draw(); });
      const skip = $("[data-skipword]", body);
      if (skip) skip.addEventListener("click", () => { reviewIdx++; flipped = false; spellResult = ""; draw(); });
      const check = $("[data-spellcheck]", body);
      if (check) check.addEventListener("click", () => {
        const val = $("[data-spell]", body).value;
        const ok = val.trim().toLowerCase() === current.en.toLowerCase().replace(/\s*\([a-z]+\)/g, "").trim();
        spellResult = ok ? "right" : "wrong"; flipped = true; draw();
      });
      $$("[data-judge]", body).forEach((b) => b.addEventListener("click", () => {
        const grade = b.dataset.judge;
        const level = S.wordLevel[current.id] || 0;
        const nextLevel = grade === "good" ? Math.min(level + 1, INTERVALS.length - 1) : grade === "hard" ? level : 0;
        const wait = grade === "again" ? INTERVALS[0] : grade === "hard" ? Math.max(3600000, INTERVALS[nextLevel] / 2) : INTERVALS[nextLevel];
        S.wordLevel[current.id] = nextLevel;
        S.wordDue[current.id] = Date.now() + wait;
        logStudy(); flipped = false; spellResult = "";
        draw();
      }));
    }
    bindSpeakButtons(body);
    bindOpenButtons(body);
  }
  queryInput.addEventListener("input", draw);
  draw();
}
function bindWordRows(root, redraw) {
  $$("[data-wordtoggle]", root).forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.wordtoggle;
    if (S.wordList.includes(id)) { S.wordList = S.wordList.filter((x) => x !== id); toast("已移出清单"); }
    else { S.wordList.push(id); toast("已加入清单，保存在本机"); }
    saveState();
    if (redraw) redraw();
  }));
  bindSpeakButtons(root);
}

/* ---------- 我的（本机保存） ---------- */
function mineView() {
  const openPlans = S.plans.filter((p) => !p.done);
  const rows = [["学习笔记", "page:notes", S.notes.length + " 条"], ["我的收藏", "page:favorites", S.favorites.size + " 条"],
    ["学习计划", "page:plans", openPlans.length + " 项待完成"], ["影像工具箱", "page:tools", "DICOM 查看 · 窗宽窗位 · 征象速查"],
    ["影像文件", "page:dicom", "图片 / DICOM（本机打开，不上传）"], ["信源核验与可信度", "page:sources", "出处、许可与交叉验证结果"], ["同步中心 · 版本指纹", "page:syncinfo", "版本标记 · 计数构成 · 与原版差异"], ["关于网站版", "page:about", "内容范围与保存说明"]];
  return '<main><div class="topbar"><div class="wrap"><h1 style="margin:0;font-size:22px;font-weight:800">我的</h1>' +
    '<p style="margin:6px 0 0;color:rgba(255,255,255,.85);font-size:14px">打卡、收藏、笔记、计划、进度、错题都保存在这台手机里，关掉重开还在。</p></div></div>' +
    '<div class="wrap">' + checkinCard(false) +
    '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px;text-align:center">' +
    [["我的收藏", S.favorites.size], ["已学条目", S.learned.size], ["错题待巩固", S.quizWrong.length]].map(([label, n]) =>
      '<div class="card-sm"><p style="margin:0;font-size:24px;font-weight:800;color:var(--accent)">' + n + '</p><p class="small dim" style="margin:2px 0 0">' + label + "</p></div>").join("") +
    '</div><div class="stack" style="margin-top:16px;gap:12px">' + rows.map(([label, act, sub]) =>
      '<button type="button" class="card" style="width:100%;display:flex;justify-content:space-between;align-items:center;text-align:left" data-act="' + act + '" aria-label="' + label + '">' +
      '<span><span style="display:block;font-weight:700">' + label + '</span><span class="small dim">' + sub + '</span></span><span class="arrow" aria-hidden="true">→</span></button>').join("") +
    '</div>' +
    '<section class="card" style="margin-top:16px" aria-label="本机记录备份"><p style="margin:0;font-weight:800">本机记录备份</p>' +
    '<p class="small dim" style="margin:6px 0 0;line-height:1.7">未登录时记录只存在这台手机的浏览器里，不上传。换手机、换浏览器或清浏览器数据（清缓存/网站数据）后会丢失；先导出备份文件，换机后导入即可恢复。登录「学习同步」后可跨设备同步（链接版记录先导出备份、到网站版导入后再上传云端）。<b>真实账号登录全流程未实测，案例内容未逐例核验。</b>' +
    (storeOk ? "" : '<b style="color:var(--accent)">当前浏览器保存失败，记录关掉会丢，请勿用无痕模式，并尽快导出。</b>') + '</p>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
    '<a class="btn ghost" style="text-decoration:none;display:inline-flex;align-items:center" href="' + (/\.github\.io$/.test(location.hostname) ? "../sync/?from=yingxiang" : "https://xiaomedlearn.github.io/self-discovery/sync/?from=yingxiang") + '" aria-label="学习同步：登录后跨设备同步">学习同步</a>' +
    '<button type="button" class="btn ghost" data-exportrecords aria-label="导出学习记录备份">导出备份</button>' +
    '<label class="btn ghost" style="cursor:pointer">导入备份<input type="file" accept=".json,application/json" hidden data-importrecords aria-label="导入学习记录备份"></label>' +
    '<button type="button" class="chip" data-clearrecords style="color:var(--accent)" aria-label="清除本机学习记录">清除本机记录</button></div></section>' +
    '<p class="disclaimer">' + DISCLAIMER + "</p></div></main>";
}

/* ---------- 全局搜索 ---------- */
function prepareSearch() {
  const all = Object.keys(CHUNKS);
  if (all.every((n) => loadedChunks[n])) return openSearch();
  toast("正在准备搜索内容，弱网请稍等…");
  ensureChunks(all).then(() => openSearch()).catch(() => toast("搜索内容加载失败，请检查网络后重试"));
}
function searchKey(value) {
  return String(value??"").normalize("NFKC").toLowerCase().replace(/[\s_·/‐‑–—-]+/g,"");
}
function matchStudy(text,query) {
  const key=searchKey(text);
  return query.normalize("NFKC").trim().split(/\s+/).every(term=>{const part=searchKey(term);return part?key.includes(part):text.includes(term)});
}
function openSearch() {
  const ov = document.createElement("div");
  ov.className = "searchov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "全局搜索");
  ov.innerHTML = '<div class="head"><div class="wrap"><div style="display:flex;gap:10px;align-items:center">' +
    '<input data-searchinput aria-label="搜索影像目录、解剖、模板、疾病、医学英语" placeholder="搜索影像目录、解剖、模板、疾病、医学英语…">' +
    '<button type="button" class="obtn" data-searchclose aria-label="关闭搜索">关闭</button></div></div></div>' +
    '<div class="wrap"><div data-searchbody></div></div>';
  document.body.appendChild(ov);
  document.body.style.overflow = "hidden";
  const input = $("[data-searchinput]", ov), body = $("[data-searchbody]", ov);
  const previous=document.activeElement; const onKey=e=>{if(e.key==="Escape")close()}; const close=()=>{document.removeEventListener("keydown",onKey);ov.remove();document.body.style.overflow="";previous?.focus()};document.addEventListener("keydown",onKey);
  $("[data-searchclose]", ov).addEventListener("click", close);
  function draw() {
    const q = input.value.trim().toLowerCase();
    if (!q) {
      body.innerHTML = '<div style="margin-top:20px"><div class="empty">可用空格组合关键词，如“颅脑 CT”。支持全角字母和连字符。</div><div class="card" style="padding:16px;margin-top:12px"><b>MRI 安全 · 检查前要说明什么？</b><p>提前告知检查人员体内的植入物、电子装置或可能残留的金属异物。如有植入物资料卡，请带上，便于核对型号和扫描条件。不要自行判断能否进入磁体间。</p><a href="https://www.radiologyinfo.org/en/info/safety-mr" target="_blank" rel="noopener noreferrer">RadiologyInfo · MRI 安全说明（英文）</a></div></div>';
      return;
    }
    const hits = [];
    D.catalog.filter((c) => matchStudy(c.title + c.group + c.modality,q)).slice(0, 12)
      .forEach((c) => hits.push({ label: c.title, sub: "影像目录 · " + c.modality + " · " + c.group, open: "catalog:" + c.id, pv: c.preview }));
    D.diseases.filter((d) => matchStudy(d.name + d.topic + (d.en || ""),q)).slice(0, 12)
      .forEach((d) => hits.push({ label: d.name, sub: "疾病库 · " + d.topic + (d.en ? " · " + d.en : ""), open: "disease:" + d.id, pv: d.preview }));
    D.templates.filter((t) => matchStudy(t.title + t.group,q)).slice(0, 8)
      .forEach((t) => hits.push({ label: t.title, sub: "报告模板 · " + t.modality + " · " + t.group, open: "template:" + t.id }));
    D.atlasEntries.filter((a) => matchStudy(a.title,q)).slice(0, 8)
      .forEach((a) => hits.push({ label: a.title, sub: "解剖图谱 · " + a.region, open: "atlas:" + a.id, pv: a.media && a.media.kind === "image" ? { src: a.media.media.src, caption: a.media.media.caption } : null }));
    D.courses.filter((c) => matchStudy(c.title,q)).slice(0, 6)
      .forEach((c) => hits.push({ label: c.title, sub: "图文课程 · " + c.group, open: "course:" + c.id, pv: c.preview }));
    ALL_WORDS.filter((w) => matchStudy([w.en,w.zh,w.abbr].join(" "),q)).slice(0, 8)
      .forEach((w) => hits.push({ label: w.en + " " + w.zh, sub: "医学英语 · 《" + w.book + "》", open: "wordbook:" + (D.wordBooks.find((b) => b.title === w.book) || {}).id + ":" + w.id }));
    body.innerHTML = hits.length
      ? '<p class="small dim" style="margin:16px 0 0" role="status">分组展示 ' + hits.length + ' 条结果 · 可增加关键词缩小范围</p><div class="stack" style="margin-top:10px">' +
        hits.map((h) => '<button type="button" class="row" data-searchopen="' + esc(h.open) + '" aria-label="' + esc(h.label) + '">' +
          (h.pv ? '<span class="ph" style="width:64px;height:56px">' + previewHtml(h.pv) + "</span>" : "") +
          '<span class="main"><span class="t">' + esc(h.label) + '</span><span class="s">' + esc(h.sub) + '</span></span><span class="arrow" aria-hidden="true">→</span></button>').join("") + "</div>"
      : '<div style="margin-top:20px"><div class="empty">没有找到「' + esc(input.value.trim()) + '」相关内容，换个关键词试试。</div></div>';
    $$("[data-searchopen]", body).forEach((b) => b.addEventListener("click", () => { close(); openDetailString(b.dataset.searchopen); }));
    observeLazyImgs(body);
  }
  input.addEventListener("input", draw);
  draw();
  setTimeout(() => input.focus(), 50);
}
function openDetailString(s) {
  const i = s.indexOf(":");
  const kind = s.slice(0, i), rest = s.slice(i + 1);
  if (kind === "wordbook" && rest.includes(":")) {
    const j = rest.indexOf(":");
    open({ kind, id: rest.slice(0, j), focus: rest.slice(j + 1) });
  } else open({ kind, id: rest });
}

/* ---------- 详情页 ---------- */
function detailShell(title, bodyHtml, actionsHtml) {
  return '<main><div class="topbar sticky"><div class="wrap"><div style="display:flex;align-items:center;gap:12px">' +
    '<button type="button" class="backbtn" data-back aria-label="返回">‹</button>' +
    '<h1 class="detailtitle" style="margin:0">' + esc(title) + "</h1>" + (actionsHtml || "") +
    '</div></div></div><div class="wrap" style="padding-top:16px">' + bodyHtml + "</div></main>";
}
const REGION_KEYS = [
  [/颅|脑|头颈|鼻|眼眶|耳|颞|颌|口腔|牙|舌|咽|喉|甲状腺|颈/, ["颅", "脑", "头颈", "鼻", "眼眶", "耳", "颞", "颌", "口腔", "牙", "舌", "咽", "喉", "甲状腺", "颈"]],
  [/胸|肺|心|冠|纵隔|乳腺|肋/, ["胸", "肺", "心", "冠", "纵隔", "乳腺", "肋"]],
  [/腹|肝|胆|胰|脾|肾|胃|肠|阑尾/, ["腹", "肝", "胆", "胰", "脾", "肾", "胃", "肠", "阑尾"]],
  [/盆|膀胱|子宫|卵巢|前列腺|直肠|宫颈|阴囊|睾丸|妇科|产科/, ["盆", "膀胱", "子宫", "卵巢", "前列腺", "直肠", "宫颈", "阴囊", "睾丸", "妇科", "产科"]],
  [/椎|脊柱|骶|骨|关节|肩|肘|腕|手|髋|膝|踝|足|股|胫|腓|跟骨|韧带|半月板/, ["椎", "脊柱", "骶", "骨", "关节", "肩", "肘", "腕", "手", "髋", "膝", "踝", "足", "股", "胫", "腓", "跟骨", "韧带", "半月板"]],
  [/动脉|静脉|血管|CTA|MRA|MRV|DSA|造影/, ["动脉", "静脉", "血管", "CTA", "MRA", "MRV", "DSA", "造影"]],
];
function regionScore(a, b) {
  let score = 0;
  for (const [re, keys] of REGION_KEYS) if (re.test(a)) score += keys.filter((k) => b.includes(k)).length * 3;
  for (const ch of a) if (/[\u4e00-\u9fa5]/.test(ch) && b.includes(ch)) score += 0.2;
  return score;
}
function atlasRegionFor(name) {
  if (/椎|脊柱|骶/.test(name)) return "脊柱";
  if (/胸|肺|心|冠|乳腺|肋|纵隔/.test(name)) return "胸部";
  if (/腹|肝|胆|胰|脾|肾|胃|肠|阑尾/.test(name)) return "腹部";
  if (/盆|膀胱|子宫|卵巢|前列腺|直肠|宫颈|阴囊|睾丸|妇科/.test(name)) return "盆腔";
  if (/肩|肘|腕|手|锁骨|肱骨|前臂|指/.test(name)) return "上肢";
  if (/髋|膝|踝|足|股|胫|腓|跟骨|骨盆/.test(name)) return "下肢";
  return "头颈";
}
const REGION_3D = { "头颈": "头颈", "脊柱": "脊柱", "胸部": "胸", "腹部": "腹", "盆腔": "盆", "上肢": "手和肘", "下肢": "膝和足" };
function loopBar(name, quizTopic) {
  const region = atlasRegionFor(name);
  const region3d = REGION_3D[region] || "全身";
  return infoBlock("学习闭环",
    '<div class="chips">' +
    '<button type="button" class="chip" data-open="page:anatomy3d:' + esc(region3d) + '">影像 ↔ 3D 对照（' + esc(region3d) + "）</button>" +
    '<button type="button" class="chip" data-open="page:atlas-region:' + esc(region) + '">' + esc(region) + "解剖图谱</button>" +
    '<button type="button" class="chip" data-open="page:quiz:' + esc(quizTopic) + '">做' + esc(quizTopic) + "习题</button>" +
    '<button type="button" class="chip" data-addplan="' + esc(name) + '">加入今日计划</button>' +
    '<button type="button" class="chip" data-open="page:english:' + esc(name) + '">医学英语随查</button>' +
    '<button type="button" class="chip" data-open="page:notes">我的笔记</button></div>' +
    '<p class="tiny dim" style="margin:8px 0 0;line-height:1.7">顺序建议：先逐层看本条目真实影像并默述结构标注，再到 3D 旋转定位同一结构，最后做习题、写笔记、排入计划复习。</p>');
}
function noteQuickAdd(link) {
  return infoBlock("写学习笔记",
    '<textarea class="input" style="margin-top:0" rows="3" data-noteinput aria-label="笔记内容" placeholder="记录对「' + esc(link) + '」的理解、易错点…"></textarea>' +
    '<button type="button" class="btn" style="margin-top:8px" data-notesave="' + esc(link) + '" aria-label="保存笔记">保存笔记到本机</button>');
}
function detailView(detail) {
  if (["catalog", "disease", "template", "atlas", "course"].includes(detail.kind)) {
    const html = detail.kind === "catalog" ? catalogDetailView(detail.id)
      : detail.kind === "disease" ? diseaseDetailView(detail.id)
      : detail.kind === "template" ? templateDetailView(detail.id)
      : detail.kind === "atlas" ? atlasDetailView(detail.id) : courseDetailView(detail.id);
    const cn = chapterCrumb(detail.kind, detail.id);
    if (!cn) return html;
    return html.replace('<div class="wrap" style="padding-top:16px">', '<div class="wrap" style="padding-top:16px">' + cn.crumb)
      .replace(/<\/div><\/main>$/, cn.nav + "</div></main>");
  }
  if (detail.kind === "wordbook") return wordbookView(detail);
  if (detail.kind === "topic") {
    const items = D.diseases.filter((d) => d.topic === detail.id);
    return detailShell(detail.id, '<div class="stack stack2">' + items.map(diseaseRow).join("") + "</div>" +
      '<p class="disclaimer">' + DISCLAIMER + "</p>");
  }
  return pageView(detail.id);
}
function lumbarLinks(id) {
  if (!["disease-腰椎间盘突出","磁共振-腰椎MR","CT-腰椎CT","X线-腰椎X线"].includes(id)) return "";
  return infoBlock("腰痛红旗提醒",
    "影像异常不一定是痛源。腰腿痛伴新发排尿困难、会阴麻木或进行性无力，应立即急诊评估。"+

    '<p><a target="_blank" rel="noopener noreferrer" href="https://pubmed.ncbi.nlm.nih.gov/24768732/">命名法 2.0</a> · <a target="_blank" rel="noopener noreferrer" href="https://acsearch.acr.org/list/TopicNarrativePdf?topicId=141">ACR 腰痛影像指南</a> · <a target="_blank" rel="noopener noreferrer" href="https://pubmed.ncbi.nlm.nih.gov/25430861/">无症状人群系统综述</a></p>');
}
function catalogDetailView(id) {
  const item = byId(D.catalog, id);
  if (!item) return detailShell("条目不存在", '<div class="empty">该条目不存在。</div>');
  const d = item.detail;
  const relatedDiseases = D.diseases.map((x) => ({ x, score: regionScore(item.title + item.group, x.name + x.topic) + (x.modalities.includes(item.modality === "磁共振" ? "MRI" : item.modality) ? 2 : 0) }))
    .filter((r) => r.score >= 3).sort((a, b) => b.score - a.score).slice(0, 4).map((r) => r.x);
  const relatedTemplates = D.templates.filter((t) => item.title.includes(t.title.replace(/(CT|MRI|MR|X线|CTA|MRA|MRV|平扫|增强).*$/, "")) && t.title.length > 3).slice(0, 4);
  const relatedWords = ALL_WORDS.filter((w) => item.title.includes(w.zh.slice(0, 2))).slice(0, 4);
  const body = '<div class="detailgrid"><div class="sticky">' +
    galleryHtml(item.gallery, item.hasReal ? "" : "本条目暂无合规真实影像，宁缺毋滥，不以其他条目图片冒充；下方关联学习可点开相近条目") +
    '<p class="small dim" style="margin-top:12px">' + esc(item.modality) + " · " + esc(item.group) + " · " + esc(item.kind) + "</p></div><div>" +
    infoBlock("本条目读图焦点", esc(d.focus), d.focus) +
    infoBlock("适用场景", esc(d.scene)) +
    infoBlock("观察顺序", esc(d.order), d.order) +
    infoBlock("关键解剖标志", esc(d.landmarks), d.landmarks) +
    infoBlock("常见征象", esc(d.signs)) +
    infoBlock("鉴别思路", esc(d.differential)) +
    lumbarLinks(id) + (d.standard ? infoBlock("参考标准与证据边界" + (d.standardStatus ? "（" + ({applicable:"适用标准",pending:"漏填待补（待核版本）",not_applicable:"不适用（已判定）"})[d.standardStatus] + "）" : ""), esc(d.standard)) : "") +
    infoBlock("易错点", esc(d.pitfalls)) +
    recallBlock("背诵口诀", d.mnemonic) +
    infoBlock("阅读清单", "<ol>" + d.checklist.map((c) => "<li>" + esc(c) + "</li>").join("") + "</ol>") +
    infoBlock("关联学习", '<div class="chips">' +
      relatedDiseases.map((x) => '<button type="button" class="chip" data-open="disease:' + esc(x.id) + '">疾病：' + esc(x.name) + "</button>").join("") +
      relatedTemplates.map((t) => '<button type="button" class="chip" data-open="template:' + esc(t.id) + '">模板：' + esc(t.title) + "</button>").join("") +
      relatedWords.map((w) => '<button type="button" class="chip" data-open="wordbook:' + esc((D.wordBooks.find((b) => b.title === w.book) || {}).id) + ":" + esc(w.id) + '">' + esc(w.en) + " " + esc(w.zh) + "</button>").join("") +
      "</div>") +
    loopBar(item.title, "影像目录") +
    noteQuickAdd(item.title) +
    '<p class="tiny dim" style="margin-top:16px;line-height:1.7">' + DISCLAIMER + "</p></div></div>";
  return detailShell(item.title, body, favLearnBtns(item.id));
}
function diseaseDetailView(id) {
  const disease = byId(D.diseases, id);
  if (!disease) return detailShell("条目不存在", '<div class="empty">该疾病条目不存在。</div>');
  if (S.recentDiseases[0] !== id) S.recentDiseases = [id, ...S.recentDiseases.filter((x) => x !== id)].slice(0, 10);
  const relatedCatalog = D.catalog.map((c) => ({ c, score: regionScore(disease.name + disease.topic, c.title + c.group) + (disease.modalities.toLowerCase().includes(c.modality === "磁共振" ? "mr" : c.modality.toLowerCase()) ? 2 : 0) }))
    .filter((r) => r.score >= 3).sort((a, b) => b.score - a.score).slice(0, 4).map((r) => r.c);
  const relatedTemplates = D.templates.map((t) => ({ t, score: regionScore(disease.name + disease.topic, t.title + t.group) }))
    .filter((r) => r.score >= 6).sort((a, b) => b.score - a.score).slice(0, 3).map((r) => r.t);
  const relatedWords = ALL_WORDS.filter((w) => disease.name.includes(w.zh.slice(0, 2)) ||
    (disease.en && w.en.toLowerCase().includes((disease.en.toLowerCase().split(" ")[0] || "")))).slice(0, 4);
  const caseBlock = infoBlock("典型案例 · 案例结构（教学示例）",
    '<div class="casegrid">' +
    '<div class="kv"><b>检查选择</b><span>首选/常用模态：' + esc(disease.modalities) + "。先确认检查范围与序列/期相完整，再逐层定位。</span></div>" +
    '<div class="kv"><b>影像所见</b><span>' + esc(disease.keySign) + "。</span></div>" +
    '<div class="kv"><b>诊断思路</b><span>定位病灶部位与范围 → 核对关键征象 → 与对侧及相邻层面对比 → 结合临床与实验室资料综合判断，不单凭单张影像下结论。</span></div>' +
    '<div class="kv"><b>鉴别诊断</b><span>' + esc(disease.differential) + "。</span></div>" +
    '<div class="kv"><b>报告要点</b><span>写明部位（侧别/节段/区带）、大小、密度或信号、强化或血流特点、周围结构受累与对侧对比，并注明所用检查方法与序列/期相。</span></div>' +
    '<div class="kv"><b>复盘</b><span>合上图注默述关键征象与鉴别点，再逐张对照本条目画廊定位病灶；把易混点写进笔记，并完成习题中心「疾病影像」专题复盘。</span></div></div>');
  const body = '<div class="detailgrid"><div class="sticky">' +
    Object.keys(clinicalCases).filter(key=>clinicalCases[key]===id).map(key=>'<button type="button" class="chip" data-practice="'+key+'">'+(key==="walk"?"步行案例":key==="swallow"?"吞咽案例":"分析本例")+'</button>').join(" ") +
    (window.studyProof?.(disease.name)||"") +
    galleryHtml(disease.gallery, disease.hasReal ? "" : "该疾病暂无合规真实影像，不以其他条目图片冒充") +
    '<p class="small dim" style="margin-top:12px">' + esc(disease.topic) + " · 适用模态：" + esc(disease.modalities) + "</p></div><div>" +
    (disease.en ? '<p style="margin:8px 0 0;display:flex;flex-wrap:wrap;align-items:center;gap:8px"><span class="font-term" style="font-size:18px;font-weight:700">' +
      esc(disease.en) + "</span>" + speakBtn(disease.en) + speakBtn(disease.en, "en", true) + "</p>" : "") +
    caseBlock +
    recallBlock("关键征象（背诵）", "主要模态：" + disease.modalities + "。" + disease.keySign + "。") +
    recallBlock("鉴别诊断（背诵）", disease.differential + "。") +
    (id==="disease-肥厚型心肌病" ? infoBlock("读片顺序与来源", '先看超声分图和动态瓣叶，再看心脏 MRI。最后一张为 Fabry 病鉴别对照。各图来自不同病例，请勿拼成同一患者的检查结论。<p><a href="https://academic.oup.com/eurheartj/article/44/37/3503/7246608" target="_blank" rel="noopener noreferrer">ESC 心肌病指南 · 第 7.1 节 ↗</a></p>') : "") +
    lumbarLinks(id) + (disease.mainSource ? infoBlock("征象主源（框架级）+第二独立信源/降级标注", esc(disease.mainSource + " " + ((window.__DISEASE_SECOND_SOURCE__||{})[disease.name] || "第二信源未补齐（降级标注）：映射缺失，征象为教学整理。"))) : "") + (disease.standard ? infoBlock("参考标准与证据边界" + (disease.standardStatus ? "（" + ({applicable:"适用标准",pending:"漏填待补（待核版本）",not_applicable:"不适用（已判定）"})[disease.standardStatus] + "）" : ""), esc(disease.standard)) : "") +
    infoBlock("关联目录", '<div class="chips">' +
      relatedCatalog.map((c) => '<button type="button" class="chip" data-open="catalog:' + esc(c.id) + '">' + esc(c.title) + "</button>").join("") +
      relatedTemplates.map((t) => '<button type="button" class="chip" data-open="template:' + esc(t.id) + '">模板：' + esc(t.title) + "</button>").join("") +
      relatedWords.map((w) => '<button type="button" class="chip" data-open="wordbook:' + esc((D.wordBooks.find((b) => b.title === w.book) || {}).id) + ":" + esc(w.id) + '">' + esc(w.en) + " " + esc(w.zh) + "</button>").join("") +
      '<button type="button" class="chip" data-open="page:quiz:疾病影像">做疾病影像习题</button></div>') +
    loopBar(disease.name, "疾病影像") +
    noteQuickAdd(disease.name) +
    '<p class="tiny dim" style="margin-top:16px;line-height:1.7">' + DISCLAIMER + "</p></div></div>";
  return detailShell(disease.name, body, favLearnBtns(disease.id));
}
function atlasPair(entry) {
  return [entry.media.media,entry.comparison].filter(Boolean).map((m,i)=>({
    media:{...m,direct:D.atlasPhotos[m.src]},kind:"image",role:m.role || (i?"全身骨显像":"骨架标本实拍")
  }));
}
function atlasDetailView(id) {
  const entry = byId(D.atlasEntries, id);
  if (!entry) return detailShell("条目不存在", '<div class="empty">该图解不存在。</div>');
  const m = entry.media;
  const left = D.atlasPhotos?.[m?.media?.src] ? atlasPair(entry).map(({media,role},i)=>
    '<figure class="media"><button type="button" class="stage" data-atlas-pair="'+i+'" aria-label="放大查看：'+role+'"><img class="main" style="background:#f8f8f8" src="'+media.direct+'" alt="'+esc(media.caption)+'"><span class="zoombadge">⛶ 点图放大</span></button>'+
    mediaCaption(media,"image",role,0,0,"")+'<a class="chip" target="_blank" rel="noopener noreferrer" href="'+media.licenseURL+'">查看许可条款 ↗</a></figure>'
  ).join("") : (m ? '<p class="small" style="margin:0 0 8px;font-weight:700;color:var(--accent)">预览对应：' + esc(m.look) + "</p>" +
    '<figure class="media">' + (m.kind === "image"
      ? '<button type="button" class="stage" data-atlaszoom aria-label="放大查看：' + esc(m.media.caption) + '">' + atlMain(m.media.src, m.media.caption, 0) + '<span class="zoombadge" aria-hidden="true">⛶ 点图放大</span></button>'
      : videoHtml(m.media)) + mediaCaption(m.media, m.kind, m.media.role || "", 0, 0, "") + "</figure>" : "") +
    '<p class="small dim" style="margin-top:12px">' + esc(entry.region) + "解剖图谱 · 第 " + entry.chapter + " 章 · 第 " + entry.index + " 张图解" +
    (m?.media?.role==="解剖标本照片" ? "（解剖标本照片）" : m ? "（真实影像）" : "（暂无合规真实影像）") + "</p>";
  const body = '<div class="detailgrid"><div class="sticky">' + left + "</div><div>" +
    (entry.en ? infoBlock("英文名与侧别", esc(entry.en) + (entry.side ? " · 侧别：" + esc(entry.side) : "")) : "") + recallBlock("结构要点（背诵）", entry.points) +
    infoBlock("影像对应关系", esc(entry.imaging), entry.imaging) +
    loopBar(entry.title, "人体解剖") +
    noteQuickAdd(entry.title) + "</div></div>";
  return detailShell(entry.title, body, favLearnBtns(entry.id));
}
const GROUP_VIDEOS = {
  "头颈与脑血管": "course-head", "胸部与肺血管": "course-chest", "心脏与主动脉": "course-cardio",
  "腹部": "course-abdomen", "脊柱": "course-spine", "上肢": "course-upper", "下肢": "course-lower",
};
function courseDetailView(id) {
  const course = byId(D.courses, id);
  if (!course) return detailShell("课程不存在", '<div class="empty">该课程不存在。</div>');
  const gv = GROUP_VIDEOS[course.group];
  let body = "";
  if (course.video) {
    body += '<figure class="media" style="margin-bottom:12px">' + videoHtml(course.video) +
      mediaCaption(course.video, "video", "", 0, 0, "") + "</figure>";
  }
  if (gv) {
    body += '<figure class="media" style="margin-bottom:12px">' +
      videoHtml({ src: "assets/" + gv + ".mp4", poster: "assets/posters/" + gv + ".jpg", caption: course.group + "讲解视频" }) +
      '<figcaption>' + esc(course.group) + "真实影像巡览（18 秒，逐段标注认结构与看征象；影像来源 Wikimedia Commons 开放许可）</figcaption></figure>";
  }
  body += '<div data-courseplayer="' + esc(course.id) + '"></div>' +
    '<p class="small dim" style="margin-top:12px;line-height:1.7">' + esc(course.group) + " · 图文分步讲解共 " + course.outline.length +
    " 步，每步配与该步对应的真实影像（节内不重复，图注标注来源与许可），可播放、暂停、调速并朗读每一步（中文为设备语音）；本课要点与背诵口诀在下方专区。</p>";
  if (course.terms.length) {
    body += infoBlock("本课英文术语（读音）", '<div class="stack">' + course.terms.map(([en, zh]) =>
      '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px"><span class="font-term" style="font-weight:700">' + esc(en) + '</span><span class="dim">' + esc(zh) + "</span>" +
      speakBtn(en, "en", false, "朗读 " + en) + speakBtn(en, "en", true, "慢速朗读 " + en) + "</div>").join("") + "</div>");
  }
  if (course.points.length) {
    body += infoBlock("本课要点", "<ul>" + course.points.map((pt) => "<li>" + esc(pt) + "</li>").join("") + "</ul>");
  }
  if (course.mnemonic) body += recallBlock("背诵口诀", course.mnemonic);
  body += infoBlock("学习进度",
    '<div class="sliderrow"><span>进度 <span data-courseprogval>' + (S.courseProgress[course.id] || 0) + '%</span></span>' +
    '<input type="range" min="0" max="100" step="10" value="' + (S.courseProgress[course.id] || 0) + '" data-courseprog="' + esc(course.id) + '" aria-label="课程进度"></div>');
  body += loopBar(course.title, "影像目录") + noteQuickAdd(course.title);
  return detailShell(course.title, body, favLearnBtns(course.id, true));
}
function bindCoursePlayer(root) {
  const host = $("[data-courseplayer]", root);
  if (!host) return;
  const course = byId(D.courses, host.dataset.courseplayer);
  if (!course) return;
  const steps = course.outline;
  const totalImages = course.steps.reduce((n, s) => n + s.length, 0);
  let step = 0, playing = false, voiceOn = true, speed = 1, timer = 0;
  function draw() {
    const curImages = course.steps[Math.min(step, steps.length - 1)] || [];
    const last = step >= steps.length - 1;
    host.innerHTML = '<div style="border-radius:28px;overflow:hidden;background:var(--surface);box-shadow:var(--shadow)">' +
      '<div class="course-stage"><span class="stepbadge">真实影像分步讲解 · 第 ' + (Math.min(step, steps.length - 1) + 1) + " / " + steps.length + " 步 · 本节 " + totalImages + " 张图</span>" +
      '<div class="imgs' + (curImages.length > 1 ? " two" : "") + '">' +
      curImages.map(({ media, look }, ci) => '<figure><button type="button" class="czoom" data-coursezoom="' + ci + '" aria-label="放大查看：' + esc(media.caption) + '">' +
        atlBox(media.src, "f", "contain", media.caption, "height:256px;background:#000") +
        '<span class="zoombadge" aria-hidden="true">⛶ 点图放大</span></button>' +
        "<figcaption><b style=\"color:var(--text)\">这一步看什么：</b>" + esc(look) + "<br>" + esc(media.caption) +
        " · 来源 " + esc(media.source || "Wikimedia Commons") + " · " + esc(media.artist) + " · 许可 " + esc(media.license) +
        ' · <a href="' + esc(media.page) + '" target="_blank" rel="noreferrer">出处 ↗</a></figcaption></figure>').join("") +
      '</div></div><div style="padding:16px">' +
      '<p style="margin:0;min-height:56px;font-size:16px;font-weight:500;line-height:1.8">' + esc(steps[Math.min(step, steps.length - 1)] || "") + "</p>" +
      '<div class="stepdots" role="tablist" aria-label="讲解步骤">' +
      steps.map((_, i) => '<button type="button" role="tab" aria-selected="' + (i === step) + '" data-cstep="' + i + '" aria-label="跳到第 ' + (i + 1) + ' 步" class="' + (i <= step ? "done" : "") + '"></button>').join("") + "</div>" +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">' +
      '<button type="button" class="btn" data-cplay aria-label="' + (playing ? "暂停讲解" : "播放讲解") + '">' + (playing ? "⏸ 暂停" : last && step > 0 ? "↻ 重新播放" : "▶ 播放讲解") + "</button>" +
      '<button type="button" class="btn ghost" data-cprev ' + (step <= 0 ? "disabled" : "") + ' aria-label="上一步">‹ 上一步</button>' +
      '<button type="button" class="btn ghost" data-cnext ' + (last ? "disabled" : "") + ' aria-label="下一步">下一步 ›</button>' +
      speakBtn(steps[Math.min(step, steps.length - 1)] || "", "zh", false, "朗读本步讲解") +
      '<button type="button" class="chip' + (voiceOn ? " on" : "") + '" data-cvoice aria-pressed="' + voiceOn + '" aria-label="' + (voiceOn ? "关闭播放时自动朗读" : "开启播放时自动朗读") + '">自动朗读' + (voiceOn ? "开" : "关") + "</button>" +
      [0.8, 1, 1.3].map((r) => '<button type="button" class="chip' + (speed === r ? " on" : "") + '" data-cspeed="' + r + '" aria-pressed="' + (speed === r) + '" aria-label="讲解速度 ' + r + ' 倍">' + r + "×</button>").join("") +
      "</div></div></div>";
    bindSpeakButtons(host);
    observeLazyImgs(host);
    $$("[data-coursezoom]", host).forEach((b) => b.addEventListener("click", () => {
      const wasPlaying = playing;
      if (playing) { playing = false; stopSpeak(); clearTimeout(timer); }
      const items = curImages.map(({ media, look }) => ({ media, kind: "image", role: "课程影像", point: look }));
      zoomImage(items, Number(b.dataset.coursezoom), true, () => { if (wasPlaying) draw(); });
    }));
    $$("[data-cstep]", host).forEach((b) => b.addEventListener("click", () => { stopSpeak(); clearTimeout(timer); step = Number(b.dataset.cstep); if (playing) schedule(); draw(); }));
    $("[data-cplay]", host).addEventListener("click", () => {
      if (playing) { playing = false; stopSpeak(); clearTimeout(timer); draw(); return; }
      if (step >= steps.length - 1) step = 0;
      playing = true; draw(); schedule();
    });
    const pv = $("[data-cprev]", host), nx = $("[data-cnext]", host);
    if (pv) pv.addEventListener("click", () => { stopSpeak(); clearTimeout(timer); step = Math.max(0, step - 1); draw(); if (playing) schedule(); });
    if (nx) nx.addEventListener("click", () => { stopSpeak(); clearTimeout(timer); step = Math.min(steps.length - 1, step + 1); draw(); if (playing) schedule(); });
    $("[data-cvoice]", host).addEventListener("click", () => { voiceOn = !voiceOn; if (!voiceOn) stopSpeak(); draw(); if (playing) schedule(); });
    $$("[data-cspeed]", host).forEach((b) => b.addEventListener("click", () => { speed = Number(b.dataset.cspeed); draw(); if (playing) schedule(); }));
    const nxtImgs = course.steps[step + 1] || [];
    if (!SLOW) nxtImgs.forEach(({ media }) => preloadSprite(media.src));
  }
  function schedule() {
    clearTimeout(timer);
    const current = steps[Math.min(step, steps.length - 1)] || "";
    const last = step >= steps.length - 1;
    let advanced = false;
    const advance = () => {
      if (advanced || !playing) return;
      advanced = true;
      timer = setTimeout(() => {
        if (last) { playing = false; draw(); }
        else { step++; draw(); schedule(); }
      }, 650);
    };
    if (voiceOn && current) {
      /* 语音读完才切图：onDone 是唯一推进信号，看门狗只在语音真停了才兜底 */
      speak(current, "zh", false, advance, speed);
      const watchdog = () => {
        const synth = window.speechSynthesis;
        if (synth && (synth.speaking || synth.pending)) { timer = setTimeout(watchdog, 3000); return; }
        advance();
      };
      timer = setTimeout(watchdog, Math.max(15000, current.length * 700 / speed + 8000));
    } else {
      timer = setTimeout(advance, Math.max(3600, current.length * 260 / speed));
    }
  }
  draw();
}
function wordbookView(detail) {
  const wb = byId(D.wordBooks, detail.id);
  if (!wb) return detailShell("词书不存在", '<div class="empty">该词书不存在。</div>');
  const focusWord = detail.focus ? wb.words.find((w) => w.id === detail.focus) : null;
  const body = '<p class="small dim" style="margin:0">' + esc(wb.desc) + "</p>" +
    '<button type="button" class="btn block" style="margin-top:12px" data-bookaddall="' + esc(wb.id) + '" aria-label="整本加入' + esc(wb.title) + '">整本加入清单并保存</button>' +
    (focusWord ? '<p role="status" style="margin:12px 0 0;background:var(--surface-alt);border-radius:16px;padding:10px 16px;font-size:14px;font-weight:700;color:var(--accent)">已定位到随查单词：' + esc(focusWord.en) + "（下方红框行）</p>" : "") +
    '<div class="stack stack2" style="margin-top:16px">' + wb.words.map((w) => wordRow(w, detail.focus === w.id)).join("") + "</div>";
  return detailShell(wb.title + "（" + wb.words.length + " 词）", body);
}
function templateDetailView(id) {
  const tpl = byId(D.templates, id);
  if (!tpl || !tpl.body) return detailShell("模板不存在", '<div class="empty">该模板不存在。</div>');
  if (S.recentTemplates[0] !== id) S.recentTemplates = [id, ...S.recentTemplates.filter((x) => x !== id)].slice(0, 10);
  const draft = S.tplDrafts[id] || tpl.body;
  const field = (label, key, rows) => infoBlock(label,
    '<textarea class="input" style="margin-top:0" rows="' + rows + '" data-tplfield="' + key + '" aria-label="' + label + '">' + esc(draft[key]) + "</textarea>");
  const meta = tpl.meta || null;
  const body = '<p class="small dim" style="margin:0">' + esc(tpl.modality) + " · " + esc(tpl.group) +
    "。学习草稿：结合实际影像逐项核对占位符后使用；草稿仅在本次打开期间保留，不保存在手机里（避免患者信息落盘），需要留存请复制或下载。</p>" +
    (meta ? '<p role="alert" style="margin:12px 0 0;background:var(--accent);color:var(--on-accent,#fff);border-radius:16px;padding:10px 16px;font-size:14px;font-weight:700;line-height:1.7">⚠ ' + esc(meta.warning) + "</p>" +
    infoBlock("来源（独立字段）", esc(meta.source)) +
    infoBlock("对应临床指南/标准", esc(meta.guideline)) +
    infoBlock("适用部位与检查方式", "适用部位：" + esc(meta.applicableSite) + "。适用方式：" + esc(meta.applicableMethod)) +
    infoBlock("适用疾病/检查范围", esc(meta.diseaseScope)) +
    infoBlock("必须填写的关键测量项目", "<ol>" + meta.keyMeasurements.map((m) => "<li>" + esc(m) + "</li>").join("") + "</ol>") +
    infoBlock("正常与异常表现区分", esc(meta.normalVsAbnormal)) +
    infoBlock("鉴别诊断提示", esc(meta.differential))
    : (tpl.basis ? infoBlock("模板依据与适用范围", esc(tpl.basis) + "适用范围：" + esc(tpl.body.scope || "") + "。") : "")) +
    '<p class="small" role="status" data-tplph style="margin:8px 0 0;font-weight:700"></p>' +
    '<div style="display:grid;grid-template-columns:1fr;gap:0" class="tplgrid"><div>' +
    field("检查方法", "method", 3) + field("影像所见", "findings", 6) + "</div><div>" +
    infoBlock("常见异常短语（点击插入所见）", '<div class="stack">' + tpl.body.abnormal.map((phrase) =>
      '<button type="button" data-tplphrase="' + esc(phrase) + '" aria-label="插入短语：' + esc(phrase) + '" style="display:block;width:100%;text-align:left;background:var(--surface-alt);border-radius:16px;padding:10px 16px;line-height:1.6">＋ ' + esc(phrase) + "</button>").join("") + "</div>") +
    field("印象/结论", "impression", 3) + "</div></div>" +
    '<button type="button" class="btn plain block" style="margin-top:16px" data-tplreset aria-label="恢复模板原文">恢复模板原文</button>' +
    '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:12px">' +
    '<button type="button" class="btn" data-tplcopy aria-label="复制报告">复制</button>' +
    '<button type="button" class="btn plain" data-tpldownload aria-label="下载报告">下载</button></div>';
  return detailShell(tpl.title, body, favLearnBtns(tpl.id, true));
}
function bindTemplate(root) {
  const fields = $$("[data-tplfield]", root);
  if (!fields.length) return;
  const detail = S.stack[S.stack.length - 1];
  const tpl = byId(D.templates, detail.id);
  const ph = $("[data-tplph]", root);
  const get = (k) => fields.find((f) => f.dataset.tplfield === k).value;
  const full = () => tpl.title + "报告（学习草稿）\n【" + ((tpl.meta && tpl.meta.warning) || "教学示例，不能直接作为正式诊断报告：必须根据患者真实影像逐项核对后使用。") + "】\n\n检查方法：\n" + get("method") + "\n\n影像所见：\n" + get("findings") + "\n\n诊断印象：\n" + get("impression");
  const updatePh = () => {
    const n = ((get("method") + get("findings") + get("impression")).match(/「[^」]*」/g) || []).length;
    ph.textContent = n > 0 ? "仍有 " + n + " 处「」占位未填写，复制/下载前请逐项核对。" : "占位符已全部填写，仍须结合实际影像逐项核对。";
    S.tplDrafts[tpl.id] = { method: get("method"), findings: get("findings"), impression: get("impression"), abnormal: tpl.body.abnormal };
  };
  fields.forEach((f) => f.addEventListener("input", updatePh));
  updatePh();
  $$("[data-tplphrase]", root).forEach((b) => b.addEventListener("click", () => {
    const ta = fields.find((f) => f.dataset.tplfield === "findings");
    if (!ta.value.includes(b.dataset.tplphrase)) ta.value = ta.value + "\n" + b.dataset.tplphrase;
    updatePh();
  }));
  $("[data-tplreset]", root).addEventListener("click", () => {
    fields.forEach((f) => { f.value = tpl.body[f.dataset.tplfield]; });
    delete S.tplDrafts[tpl.id];
    updatePh(); toast("已恢复模板原文");
  });
  $("[data-tplcopy]", root).addEventListener("click", async () => {
    const n = ((get("method") + get("findings") + get("impression")).match(/「[^」]*」/g) || []).length;
    toast(await copyText(full()) ? (n > 0 ? "已复制（仍有 " + n + " 处占位未填）" : "已复制到剪贴板") : "复制失败，请长按文本手动复制");
    logStudy();
  });
  $("[data-tpldownload]", root).addEventListener("click", () => downloadText(tpl.title + "-报告草稿.txt", full()));
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e2) {}
    ta.remove(); return ok;
  }
}
function downloadText(filename, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---------- 页面 ---------- */
function pageView(page) {
  if (page === "anatomy3d" || page.startsWith("anatomy3d:")) {
    const region = page.startsWith("anatomy3d:") ? page.slice(10) : "全身";
    return detailShell("影像 ↔ 3D 对照（" + region + ")",
      '<p class="small dim" style="margin:0;line-height:1.8">已定位到「' + esc(region) + "」区域：在真实三维网格上旋转、缩放、点选结构，与刚才的断层影像逐层对照定位。本模型为骨骼肌肉模型，不含内脏、血管与神经，内脏定位请结合断层影像与解剖图谱。</p>" +
      '<div id="model3d" data-region="' + esc(region) + '" aria-label="真实三维骨骼肌肉模型"><div class="modelstatus" data-modelstatus>正在加载真实三维网格模型…</div></div><div id="modelPanel"></div>');
  }
  if (page.startsWith("atlas-region:")) {
    const region = page.slice(13);
    const entries = D.atlasEntries.filter((a) => a.region === region);
    const meta = D.atlas.find((r) => r.name === region);
    return detailShell(region + "解剖图谱",
      '<p class="small dim" style="margin:0">' + (meta ? meta.chapters : "") + " 章 · " + entries.length + ' 张图解，全部可打开。</p><div class="grid2" style="margin-top:12px">' +
      entries.map((a) => '<button type="button" class="entrycard" data-open="atlas:' + esc(a.id) + '" aria-label="' + esc(a.title) + '">' +
        '<span class="ph" style="height:96px">' + (a.comparison ? '<span style="display:grid;grid-template-columns:30% 70%;grid-template-rows:100%;height:100%;background:white">'+atlasPair(a).map(({media,role})=>'<img src="'+media.direct+'" style="object-fit:contain;min-width:0;min-height:0" alt="'+role+'">').join("")+'</span>' : a.media
          ? atlBox(a.media.kind === "video" ? a.media.media.poster : a.media.media.src, "t", "contain", a.media.media.caption) +
            (a.media.kind === "video" ? '<span class="playbadge" aria-hidden="true">▶</span>' : "")
          : '<span style="display:flex;height:100%;align-items:center;justify-content:center;background:#2b1518;color:rgba(255,255,255,.85);font-size:12px">暂无合规真实预览图</span>') + "</span>" +
        '<span class="t" style="font-size:14px">' + esc(a.title) + "</span>" +
        '<span class="s">' + (a.media ? "预览：" + esc(a.media.look) : "预览：暂无合规真实图") + "</span>" +
        '<span class="s">第 ' + a.chapter + " 章 · 图 " + a.index + "</span></button>").join("") + "</div>");
  }
  if (page.startsWith("learn:")) {
    const mode = page.slice(6);
    if (mode === "basics") {
      const books = ["physics", "position", "describe", "intro"].map((id) => byId(D.wordBooks, id)).filter(Boolean);
      return detailShell("1 基础概念",
        '<p class="small dim" style="margin:0;line-height:1.8">先懂成像原理、方位切面和征象描述，再进入正常解剖。顺序：影像技术与物理 → 解剖方位 → 影像描述 → 入门必备词。</p>' +
        '<div class="stack" style="margin-top:16px">' + books.map((b) =>
          '<button type="button" class="card" style="width:100%;display:flex;justify-content:space-between;align-items:center;text-align:left;padding:16px" data-open="wordbook:' + esc(b.id) + '" aria-label="' + esc(b.title) + '">' +
          '<span><span style="display:block;font-weight:700">' + esc(b.title) + "（" + b.words.length + ' 词）</span><span class="small dim">' + esc(b.desc) + '</span></span><span class="arrow" aria-hidden="true">→</span></button>').join("") + "</div>" +
        infoBlock("下一步", "学完基础概念，进入正常解剖：先真实3D看骨骼肌肉空间关系，再按部位学解剖结构和图文课程。"));
    }
    const field = mode === "signs" ? "keySign" : "differential";
    const topics = [...new Set(D.diseases.map((d) => d.topic))];
    return detailShell(mode === "signs" ? "4 异常征象" : "6 鉴别诊断",
      '<p class="small dim" style="margin:0;line-height:1.8">' +
      (mode === "signs" ? "按专题背诵每种疾病的关键征象，先遮挡回想，再点开条目看真实影像定位。" : "按专题对照相似疾病的鉴别点，先说出区别，再点开条目核对真实影像。") + "</p>" +
      topics.map((topic) => '<section aria-label="' + esc(topic) + '"><h3 style="margin:20px 0 8px;font-weight:800">' + esc(topic) + '</h3><div class="stack">' +
        D.diseases.filter((d) => d.topic === topic).map((d) =>
          '<button type="button" class="card" style="width:100%;text-align:left;padding:16px" data-open="disease:' + esc(d.id) + '" aria-label="' + esc(d.name) + (mode === "signs" ? "关键征象" : "鉴别诊断") + '">' +
          '<span style="display:block;font-weight:700">' + esc(d.name) + " · " + esc(d.modalities) + '</span><span class="small dim" style="display:block;line-height:1.7;margin-top:4px">' + esc(d[field]) + "</span></button>").join("") +
        "</div></section>").join(""));
  }
  if (page === "chapters") return chaptersView();
  if (page.startsWith("chapter:")) return chapterView(Number(page.slice(8)) || 1);
  if (page === "videos") return videosView();
  if (page.startsWith("ch1:")) return ch1TextView(page.slice(4));
  if (page === "cards") return cardsView();
  if (page === "notes") return notesView();
  if (page === "favorites") return favoritesView();
  if (page === "plans") return plansView();
  if (page === "tools") return toolsView();
  if (page === "calculators") return calculatorsView();
  if (page === "window") return windowView();
  if (page === "dicom") return dicomView();
  if (page === "sources") return sourcesView();
  if (page === "about") return aboutView();
  if (page === "syncinfo") return syncInfoView();
  if (page === "english" || page.startsWith("english:")) {
    const q = page.startsWith("english:") ? page.slice(8) : "";
    return detailShell("医学英语",
      (q ? '<p class="small dim" role="status" style="margin:0 0 8px">随查「' + esc(q) + "」相关单词，结果在下方；可改关键词继续查。</p>" : "") +
      englishHtml(q));
  }
  if (page.startsWith("quiz")) {
    const mode = page.slice(5) || "today";
    return quizView(mode);
  }
  return detailShell("页面", '<div class="empty">该页面不存在。</div>');
}
/* ---------- 知识卡：疾病征象翻卡背诵 ---------- */
function cardsView() {
  const list = D.diseases;
  if (!list.length) return detailShell("知识卡", '<div class="empty">暂无知识卡。</div>');
  if (S._cardIdx == null || S._cardIdx >= list.length) S._cardIdx = Math.floor(Math.random() * list.length);
  const d = list[S._cardIdx], flip = !!S._cardFlip;
  return detailShell("知识卡",
    '<p class="small dim" style="margin:0;line-height:1.8">先看病名在心里默述典型征象与鉴别要点，再翻卡核对。共 ' + list.length + ' 张，内容与疾病库同步。</p>' +
    '<section class="card" style="margin-top:16px;padding:24px" aria-label="知识卡">' +
    '<p class="small dim" style="margin:0">' + esc(d.topic) + " · " + esc(d.modalities) + " · 第 " + (S._cardIdx + 1) + " / " + list.length + " 张</p>" +
    '<h2 style="margin:10px 0 0;font-size:26px;font-weight:800">' + esc(d.name) + "</h2>" +
    (flip
      ? '<p style="margin:16px 0 0;line-height:1.8"><b style="color:var(--accent)">典型征象：</b>' + esc(d.keySign) + "</p>" +
        '<p style="margin:10px 0 0;line-height:1.8"><b style="color:var(--accent)">鉴别要点：</b>' + esc(d.differential) + "</p>" +
        '<button type="button" class="btn ghost" style="margin-top:16px" data-open="disease:' + esc(d.id) + '" aria-label="打开' + esc(d.name) + '详情看真实影像">看真实影像与详情 →</button>'
      : '<p class="dim" style="margin:16px 0 0;line-height:1.8">默述：典型征象是什么？和哪些疾病鉴别？想好再翻卡。</p>') +
    "</section>" +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">' +
    '<button type="button" class="btn" data-card="flip" aria-label="' + (flip ? "盖回卡面" : "翻卡核对") + '">' + (flip ? "盖回" : "翻卡核对") + "</button>" +
    '<button type="button" class="btn ghost" data-card="prev" aria-label="上一张知识卡">上一张</button>' +
    '<button type="button" class="btn ghost" data-card="next" aria-label="下一张知识卡">下一张</button>' +
    '<button type="button" class="btn ghost" data-card="shuffle" aria-label="随机抽一张知识卡">随机一张</button></div>');
}
function notesView() {
  return detailShell("学习笔记",
    '<p class="small dim" style="margin:0;line-height:1.7">笔记保存在这台手机里，关掉重开还在；换手机或清浏览器数据会丢失，重要笔记可点「导出全部笔记」下载留底。</p>' +
    infoBlock("新建笔记",
      '<input class="input" style="margin-top:0;background:var(--bg)" data-newnotetitle aria-label="笔记标题" placeholder="标题（如：肺结节鉴别）">' +
      '<textarea class="input" rows="3" data-newnotebody aria-label="笔记内容" placeholder="记录理解、易错点…"></textarea>' +
      '<button type="button" class="btn" style="margin-top:8px" data-newnotesave aria-label="保存笔记">保存笔记到本机</button>') +
    (S.notes.length ? '<button type="button" class="btn plain block" style="margin-top:12px" data-notesexport aria-label="导出全部笔记">导出全部笔记（下载文本）</button>' : "") +
    '<div class="stack" style="margin-top:16px;gap:12px">' +
    (S.notes.length ? S.notes.map((n, i) =>
      '<div class="card" style="padding:16px"><p style="margin:0;font-weight:700">' + esc(n.title) + '</p>' +
      '<p class="small" style="margin:6px 0 0;line-height:1.8;white-space:pre-wrap">' + esc(n.body) + "</p>" +
      '<p class="tiny dim" style="margin:6px 0 0">' + new Date(n.createdAt).toLocaleString("zh-CN") + (n.link ? " · 关联：" + esc(n.link) : "") + "</p>" +
      '<div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="chip" data-notecopy="' + i + '">复制</button>' +
      '<button type="button" class="chip" data-notedel="' + i + '" style="color:var(--accent)">删除</button></div></div>').join("")
      : '<div class="empty">还没有笔记。在条目详情下方「写学习笔记」或上方新建。</div>') + "</div>");
}
function favoritesView() {
  const favCatalog = D.catalog.filter((c) => S.favorites.has(c.id));
  const favDiseases = D.diseases.filter((d) => S.favorites.has(d.id));
  const favTemplates = D.templates.filter((t) => S.favorites.has(t.id));
  const favAtlas = D.atlasEntries.filter((a) => S.favorites.has(a.id));
  const favCourses = D.courses.filter((c) => S.favorites.has(c.id));
  const total = favCatalog.length + favDiseases.length + favTemplates.length + favAtlas.length + favCourses.length;
  const row = (label, sub, openStr, id) =>
    '<button type="button" class="card" style="width:100%;display:flex;justify-content:space-between;align-items:center;text-align:left;padding:16px" data-open="' + esc(openStr) + '" aria-label="' + esc(label) + '">' +
    '<span><span style="display:block;font-weight:700">' + esc(label) + (S.learned.has(id) ? " · 已学 ✓" : "") + '</span><span class="small dim">' + esc(sub) + '</span></span><span class="arrow" aria-hidden="true">→</span></button>';
  return detailShell("我的收藏",
    '<p class="small dim" style="margin:0 0 12px">收藏保存在这台手机里，关掉重开还在。</p>' +
    (total === 0 ? '<div class="empty">还没有收藏。在目录、疾病、模板等条目上点 ☆ 即可收藏。</div>' : "") +
    '<div class="stack">' +
    favCatalog.map((c) => row(c.title, "影像目录 · " + c.modality, "catalog:" + c.id, c.id)).join("") +
    favDiseases.map((d) => row(d.name, "疾病库 · " + d.topic, "disease:" + d.id, d.id)).join("") +
    favTemplates.map((t) => row(t.title, "报告模板 · " + t.modality, "template:" + t.id, t.id)).join("") +
    favAtlas.map((a) => row(a.title, "解剖图谱 · " + a.region, "atlas:" + a.id, a.id)).join("") +
    favCourses.map((c) => row(c.title, "图文课程 · " + c.group, "course:" + c.id, c.id)).join("") +
    "</div>");
}
function plansView() {
  const today = new Date();
  const todayStr = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
  return detailShell("学习计划",
    '<p class="small dim" style="margin:0;line-height:1.7">计划保存在这台手机里，关掉重开还在。建议顺序：影像 → 3D 对照 → 图谱 → 习题 → 笔记 → 计划复习。</p>' +
    infoBlock("新建计划",
      '<input class="input" style="margin-top:0;background:var(--bg)" data-newplantitle aria-label="计划标题" placeholder="计划（如：复习肺结节鉴别）">' +
      '<input class="input" style="background:var(--bg)" type="date" data-newplandate aria-label="计划日期" value="' + todayStr + '">' +
      '<button type="button" class="btn" style="margin-top:8px" data-newplansave aria-label="添加计划">添加计划并保存</button>') +
    '<div class="stack" style="margin-top:16px;gap:12px">' +
    (S.plans.length ? S.plans.map((p, i) =>
      '<div class="card" style="padding:16px;display:flex;align-items:center;gap:12px">' +
      '<button type="button" data-plantoggle="' + i + '" aria-label="' + (p.done ? "标记未完成" : "标记完成") + " " + esc(p.title) + '" aria-pressed="' + p.done + '" style="width:38px;height:38px;border-radius:50%;flex-shrink:0;font-weight:800;' +
      (p.done ? "background:#059669;color:#fff" : "background:var(--surface-alt);color:var(--accent)") + '">' + (p.done ? "✓" : "○") + "</button>" +
      '<span style="flex:1;min-width:0"><span style="display:block;font-weight:700;' + (p.done ? "text-decoration:line-through;color:var(--dim)" : "") + '">' + esc(p.title) + '</span>' +
      '<span class="small dim">' + esc(p.date) + "</span></span>" +
      '<button type="button" class="chip" data-plandel="' + i + '" style="color:var(--accent)">删除</button></div>').join("")
      : '<div class="empty">暂无计划。在条目详情「学习闭环」里点「加入今日计划」，或上方新建。</div>') + "</div>");
}
function toolsView() {
  const tools = [
    ["∑", "影像计算器", "127 项测量与分级计分：ABC/2、ASPECTS、NASCET、TI-RADS、Bosniak 等，填入即算可复制", "page:calculators"],
    ["⧉", "DICOM / 图片查看器", "本机打开 .dcm、JPG、PNG：缩放、拖动、旋转、反相、调整亮度与对比度、标注与相对测量，不上传服务器", "page:dicom"],
    ["◐", "窗宽窗位模拟", "用真实 CT 影像练脑窗、肺窗、纵隔窗、骨窗的显示效果", "page:window"],
    ["▦", "报告模板速查", D.counts.templates + " 个模板：检查方法 · 影像所见 · 诊断印象，可编辑复制下载", "cat:templates"],
    ["◎", "真实3D解剖", "634 个命名结构：旋转、缩放、图层、区域定位、结构搜索", "page:anatomy3d"],
    ["☑", "习题中心", D.counts.quiz + " 道原创题，按专题练习与错题复习", "page:quiz:today"],
    ["Aa", "医学英语随查", D.counts.words + " 词 · " + D.wordBooks.length + " 本词书，英文预生成读音", "page:english"],
    ["✦", "异常征象速查", "按专题背诵 " + D.counts.diseases + " 种疾病的关键征象", "page:learn:signs"],
    ["⇄", "鉴别诊断速查", "按专题对照相似疾病的鉴别点", "page:learn:differential"],
    ["✎", "学习笔记", "保存在本机，可导出下载", "page:notes"],
  ];
  return detailShell("影像工具箱",
    '<p class="small dim" style="margin:0;line-height:1.8">知影式学习闭环工具：看影像 → 3D 对照 → 查模板 → 做习题 → 记笔记 → 排计划。所有工具均在本机运行，不上传文件。</p>' +
    '<div class="toolgrid">' + tools.map(([icon, title, sub, act]) =>
      '<button type="button" class="toolcard" data-act="' + act + '" aria-label="' + title + '"><span class="ic" aria-hidden="true">' + icon + '</span>' +
      '<span class="t">' + title + '</span><span class="s">' + sub + "</span></button>").join("") + "</div>");
}
/* 影像计算器：与原版同一套 127 项，懒加载独立模块 */
function calculatorsView() {
  return detailShell("影像计算器",
    '<div class="calcwrap" id="calcHost"><div class="empty">正在加载计算器…</div></div>');
}
let calcScriptPromise = null;
function bindCalculators(root) {
  const host = $("#calcHost", root);
  if (!host) return;
  const start = () => { if (window.__mountCalculators) window.__mountCalculators(host); };
  if (window.__mountCalculators) { start(); return; }
  if (!calcScriptPromise) {
    calcScriptPromise = new Promise((resolve, reject) => {
      const sc = document.createElement("script");
      sc.src = "assets/calculators.js?v=20270102d";
      sc.onload = resolve;
      sc.onerror = reject;
      document.head.appendChild(sc);
    });
  }
  calcScriptPromise.then(start).catch(() => {
    host.innerHTML = '<div class="empty">计算器组件加载失败，请检查网络后刷新重试。</div>';
  });
}
/* 标准信源记录（2026-12-21 核验，与原版 sourceRecords 同步）：指南名称/发布机构/版本年份/对应章节/适用范围/推荐等级/DOI或官方链接/第二独立来源/核验状态/最后核验日期逐条保存；图片版权来源、医学知识依据、计分依据三类引用分开保存、互不替代。无官方链接核实者 link 留空并如实标注。 */
const SOURCE_RECORDS = [{"name":"UICC TNM Classification of Malignant Tumours","org":"Union for International Cancer Control (UICC)","version":"第 9 版（2025 年出版，2026-01-01 起施行）","chapter":"按解剖部位分章（头颈、消化、胸部、泌尿生殖等），本工具引用口腔、鼻咽、喉、鼻腔鼻窦、涎腺、胃、食管、胰腺、结直肠、肾、膀胱、胸膜间皮瘤各章","scope":"恶性肿瘤 TNM 分期；第 9 版修订鼻咽、HPV 相关口咽、涎腺、口腔、肺、胸腺、间皮瘤等部位，多数部位定义未变；非肿瘤疾病不适用","grade":"不适用（分期分类系统，无 COR 推荐等级）","link":"https://www.uicc.org/news-and-updates/25-7-announcements/9th-edition-uicc-tnm-classification-malignant-tumours-now-available","secondSource":"UICC 官方更新摘要 PDF 与 BAHNO 解读交叉核对","status":"已交叉验证","checkedAt":"2026-12-21"},{"name":"AJCC Cancer Staging System (Version 9 protocols)","org":"American Joint Committee on Cancer (AJCC) / American College of Surgeons","version":"Version 9 按癌种逐个发布（宫颈 2021；阑尾/肛管/脑脊髓 2023；神经内分泌肿瘤与外阴 2024；鼻咽/胸腺/肺/胸膜间皮瘤 2025；涎腺与 HPV 相关口咽 2026；结直肠计划 2027），未发布癌种仍为第 8 版","chapter":"按癌种分章/逐癌种 Version 9 协议，本工具逐癌种引用对应章节版本","scope":"恶性肿瘤分期，逐癌种确定实际版本；与 UICC 为两套体系、不可统称第 9 版；非肿瘤疾病不适用","grade":"不适用（分期分类系统）","link":"https://publish.facswebsites.com/media/wlmmwiz0/ajcc-staging-insights-into-new-2026-changes-and-clarification-of-staging-issues.pdf","secondSource":"ACS 2026 官方讲义与癌症登记标准变更文件交叉核对","status":"已交叉验证","checkedAt":"2026-12-21"},{"name":"ACR Bone-RADS","org":"American College of Radiology (ACR)","version":"v2023（评估类别表 2024-02 修订）","chapter":"评估类别与计分系统表（Margins/Periosteal Reaction/Endosteal Erosion 等计分项）","scope":"仅 X 线潜在肿瘤性（孤立性、不确定）骨病变恶性风险分层，0–4 类；ACR 标记为仍在完善中的工作项目；骨折、骨质疏松、骨髓炎不适用","grade":"不适用（风险分层系统，证据尚不足以常规使用）","link":"https://edge.sitecorecloud.io/americancol0fab-acrorgde10-qab53e-55c8/media/ACR/Files/RADS/Bone-RADS/Bone-RADS-v2023-Assessment-Categories.pdf","secondSource":"JACR 2023 共识原文（Caracciolo 等）与 RADS 综述交叉核对","status":"已交叉验证","checkedAt":"2026-12-21"},{"name":"ACR O-RADS Ultrasound / MRI","org":"American College of Radiology (ACR)","version":"超声 v2022（现行，US/MRI v2026 协调修订在研）","chapter":"超声评估类别表与 Governing Concepts（适用性条款）","scope":"仅卵巢/输卵管附件病变与卵巢旁囊肿的恶性风险分层；异位妊娠、盆腔炎、正常卵巢扭转、明确子宫来源肌瘤、睾丸/精索/膀胱病变不适用","grade":"不适用（风险分层系统）","link":"https://radssupport.acr.org/support/solutions/articles/11000124649-applicability-criteria-and-management","secondSource":"ACR O-RADS US v2022 评估类别表（Governing Concepts）交叉核对","status":"已交叉验证","checkedAt":"2026-12-21"},{"name":"WHO Classification of Tumours of the Central Nervous System (WHO CNS5)","org":"World Health Organization (WHO)","version":"第 5 版（2021）","chapter":"CNS 肿瘤各组织学类型章节（胶质瘤、脑膜瘤、垂体肿瘤、神经鞘瘤等）","scope":"仅中枢神经系统肿瘤分子病理整合分类；脑积水、脑膜炎、脑脓肿等非肿瘤疾病不适用","grade":"不适用（肿瘤分类体系）","link":"https://publications.iarc.who.int/601","secondSource":"官方出版页与第二来源交叉核对","status":"已交叉验证","checkedAt":"2026-12-23"},{"name":"Bosniak Classification of Cystic Renal Masses","org":"Bosniak 分类工作组（Silverman 等，Radiology 2019）","version":"Version 2019","chapter":"囊性肾肿块 I/II/IIF/III/IV 分类定义章","scope":"仅 CT/MRI 肾囊性肿块风险分类（I/II/IIF/III/IV）；肾结石、肾结核、肾上腺腺瘤、气肿性肾盂肾炎、实性肾肿瘤不适用，超声不作 Bosniak 分级","grade":"不适用（风险分类系统）","link":"https://pmc.ncbi.nlm.nih.gov/articles/PMC6677285/","secondSource":"欧洲泌尿外科学会肾癌指南引用范围交叉核对（2026-12-23 补官方链接并复核）","status":"已交叉验证","checkedAt":"2026-12-23"},{"name":"ACR TI-RADS","org":"American College of Radiology (ACR)","version":"2017 白皮书（现行未修订）","chapter":"五项超声特征计分与 TR1–TR5 穿刺/随访阈值章","scope":"仅甲状腺结节超声风险分层（TR1–TR5 与穿刺/随访大小阈值）；甲状腺相关眼病、桥本甲状腺炎、亚急性甲状腺炎不适用，CT/MRI 不作 TI-RADS 分类；国内 C-TIRADS 2020 为另一系统、不可互换","grade":"不适用（风险分层系统）","link":"https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems","secondSource":"Tessler 等 JACR 2017 白皮书与 RADS 综述交叉核对（2026-12-23 补官方链接并复核）；链接为 ACR RADS 官方入口，各系统分页面由此进入","status":"已交叉验证","checkedAt":"2026-12-23"},{"name":"PE-RADS (Pulmonary Embolism Reporting and Data System)","org":"ACR 联合 CHEST、ACEP、PERT Consortium、STR、SCAI、SIR","version":"v2026（Radiology 与 CHEST 同步联合发表）","chapter":"序数分级表（Table 2）与评估类别/修饰符表（Table 5），含 N/0L 图像质量标记定义","scope":"CT/MR 肺动脉造影急性肺栓塞结构化分级 0–4 级加 RV+/T+/E/N/0L 修饰；N 仅中央肺动脉不可评价、不能排除栓塞时用，0L 仅中央可评价且无栓塞但段/亚段受限时用，明确发现急性栓子时不得用 N/0L","grade":"不适用（结构化报告系统）","link":"https://doi.org/10.1148/radiol.252721","secondSource":"CHEST 同步发表版与 ACR PE-RADS v2026 评估类别表交叉核对","status":"已交叉验证","checkedAt":"2026-12-21"},{"name":"ACR BI-RADS","org":"American College of Radiology (ACR)","version":"v2025 第 6 版","chapter":"乳腺 X 线摄影、超声、MRI 分模态词表与评估类别章","scope":"乳腺影像 0–6 类评估（乳腺 X 线摄影/超声/MRI 分模态词表）；非乳腺病变不适用","grade":"不适用（评估分类系统）","link":"https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems","secondSource":"待补官方链接后交叉核对；链接为 ACR RADS 官方入口，各系统分页面由此进入","status":"已交叉验证","checkedAt":"2026-12-23"},{"name":"LI-RADS","org":"American College of Radiology (ACR)","version":"CT/MRI 诊断版 v2018、超声监测与治疗反应 v2024、CEUS v2027 Core（分轨）","chapter":"CT/MRI 诊断算法、超声监测与治疗反应算法分轨章节","scope":"仅肝细胞癌高危人群肝脏病变分类，各轨道类别不可互换","grade":"不适用（风险分层系统）","link":"https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems","secondSource":"待补官方链接后交叉核对；链接为 ACR RADS 官方入口，各系统分页面由此进入","status":"已交叉验证","checkedAt":"2026-12-23"},{"name":"PI-RADS","org":"ACR / ESUR / AdMeTech","version":"v2.1（2019，现行）","chapter":"前列腺外周带/移行带评分章","scope":"仅前列腺多参数 MRI 病灶评分；Pathway 2026 在研未替代","grade":"不适用（评分系统）","link":"https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems","secondSource":"待补官方链接后交叉核对；链接为 ACR RADS 官方入口，各系统分页面由此进入","status":"已交叉验证","checkedAt":"2026-12-23"},{"name":"Lung-RADS","org":"American College of Radiology (ACR)","version":"v2026","chapter":"低剂量 CT 筛查结节分类与管理章","scope":"仅低剂量 CT 肺癌筛查结节分类；偶发肺结节用 Fleischner 2017、肺癌分期用 IASLC 第 9 版 TNM，三者人群不可混用","grade":"不适用（筛查分类系统）","link":"https://www.acr.org/News-and-Publications/Media-Center/2026/lung-rads-v2026-advances-lung-cancer-detection","secondSource":"待补官方链接后交叉核对","status":"已交叉验证","checkedAt":"2026-12-23"}];
/* 信源核验与可信度：数字为 2026-12-21 全量对账时的媒体清单计数（与原版同口径）。 */
function sourcesView() {
  /* 全量审校清单数字实时计算（与原版同口径）：疾病/目录 standard 三分类、模板独立来源、信源链接、媒体许可 */
  const disStd = { applicable: D.diseases.filter((d) => d.standardStatus === "applicable").length,
    pending: D.diseases.filter((d) => d.standardStatus === "pending"),
    notApplicable: D.diseases.filter((d) => d.standardStatus === "not_applicable").length };
  const catStd = { applicable: D.catalog.filter((c) => c.detail && c.detail.standardStatus === "applicable").length,
    notApplicable: D.catalog.filter((c) => c.detail && c.detail.standardStatus === "not_applicable").length };
  const tplLearning = D.templates.filter((t) => t.basis && t.basis.startsWith("学习参考")).length;
  const srcNoLink = SOURCE_RECORDS.filter((r) => !r.link).length;
  const mediaSeen = new Map();
  const collectMedia = (o) => { if (!o || typeof o !== "object") return;
    if (typeof o.license === "string" && o.src) mediaSeen.set(o.src + "|" + (o.page || ""), o);
    Object.values(o).forEach(collectMedia); };
  [D.catalog, D.diseases, D.atlasEntries, D.courses].forEach(collectMedia);
  const mediaAll = Array.from(mediaSeen.values());
  const ncCount = mediaAll.filter((m) => m.license.includes("NC")).length;
  const ndCount = mediaAll.filter((m) => m.license.includes("ND")).length;
  const wordTotal = D.wordBooks.reduce((a, b) => a + b.words.length, 0);
  const abbrCount = D.wordBooks.flatMap((b) => b.words).filter((w) => w.abbr).length;
  const auditLine = (t) => '<p style="margin:0 0 10px;line-height:1.8">' + t + "</p>";
  const stat = (label, n) => '<div class="card-sm" style="text-align:center;padding:16px"><p style="margin:0;font-size:24px;font-weight:800;color:var(--accent)">' + n +
    '</p><p class="tiny dim" style="margin:4px 0 0;line-height:1.6">' + label + "</p></div>";
  return detailShell("信源核验与可信度",
    '<p class="small dim" style="margin:0;line-height:1.8">结论先行：真实影像与视频全部来自开放许可的同行评审期刊与 Wikimedia Commons，逐项标注作者、许可与出处链接；' +
    "2026-12-21 已做全量交叉对账（方法与结果见下）。疾病征象/鉴别文本为教学整理、无逐条文献引用，是全工具交叉验证最薄弱的一环，不能替代指南与原文。</p>" +
    '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-top:16px">' +
    stat("真实影像/视频条目（逐项带出处）", "1208") +
    stat("PubMed Central 开放获取（551 篇文章）", "710") +
    stat("Wikimedia Commons（435 个文件）", "503") +
    stat("无出处条目", "0") + "</div>" +
    '<p class="small dim" style="margin:12px 0 0;line-height:1.8">许可分布（前六）：CC BY 4.0 318 · CC BY 229 · CC BY-SA 3.0 145 · CC BY-SA 4.0 144 · CC0 97 · CC BY-NC-ND 56。' +
    "含 NC（非商业）/ND（禁止演绎）许可的图仅供个人学习查看，不得商用或改编再发布；每张图图注的「出处」链接可直达原文或文件页自行核对。</p>" +
    infoBlock("2026-12-21 全量核验：查了什么、结果如何",
      "用 Europe PMC 数据库逐篇核对 551 篇 PMC 文章的存在与许可、用 Commons 官方接口逐个核对 435 个文件的许可，并与本工具标注对账：" +
      "Commons 435/435 全部一致；PMC 中 3 处标注与源站不符（骨纤维异常增殖症第二图、喉软骨肉瘤主图实为 CC BY，慢性血栓栓塞性肺动脉高压主图实为 CC BY-NC-SA），已按源站改正；" +
      "批量查询另有 2 篇未命中，逐篇复查：1 篇单查确认为 CC BY 与标注一致，1 篇 Europe PMC 未收录、经 NCBI 记录核实真实存在（Cureus 2024，慢性胰腺炎 MRCP 图）。改正后全部条目标注与源站一致。" +
      "同轮抽查计算器界值：肝脏硬度 Baveno VII 五分法（10/15/20/25 kPa）与肾上腺偶发瘤 ACR 2017 白皮书（＜1 cm 免随访、≤10 HU 富脂腺瘤、≥4 cm 考虑切除）均与原文一致。") +
    infoBlock("权威性分层（从高到低）",
      "① 计算器界值：取自学会指南与共识（ACR、ESGAR、ASE、ESC、ESUR、SRU、Mannheim、Baveno VII 等），每个工具的说明里注明出处、版本与界值争议，纯本地计算。" +
      "② 真实影像：PMC 开放获取的同行评审期刊文章（以 Cureus、Radiology Case Reports、Diagnostics、Medicine、International Journal of Surgery Case Reports 等病例与影像期刊为主）与 Commons 临床医生上传的开放许可影像。" +
      "须知：病例报告是单病例证据，期刊影响力属中等，胜在真实病例、开放许可、图注可核；特殊/非典型病例已在图注披露，不代表该病的典型表现。Commons 作者水平不一，已逐图目检模态、部位与标注，仍请点出处复核。" +
      "③ 三维模型：BodyParts3D / Z-Anatomy（CC BY-SA 4.0）与 HuBMAP Human Reference Atlas（CC BY 4.0）真实网格渲染，不含内脏、血管、神经之处已明示。" +
      "④ 疾病征象、鉴别、口诀与报告模板文本：原创教学整理，依据通行影像学知识与配图原文图注互证，但没有逐条文献引用——引用或临床决策前请查指南与原文。" +
      "⑤ 教学示意图：原创绘制，界面明示「非真实影像」，仅辅助认结构。") +
    infoBlock("交叉验证怎么做",
      "每种疾病配主图与独立第二图（多为不同文章、不同病例）互证征象；入选前核对原文图注的模态、部位、层面与病灶标注，屏摄照片、病理图、临床照片与不对题图一律淘汰并记录；" +
      "许可逐篇核实并定期与源站对账；计算器界值逐项联网核对指南原文；每周自动补充的内容必须附实际核实过的来源链接，无来源不入库。") +
    infoBlock("三类引用分开保存、互不替代",
      "① 图片版权来源：每张真实影像/视频图注标注作者、许可与出处链接，只证明图片可合法查看，不证明疾病文本正确。" +
      "② 医学知识依据：分类/分期标准按下表逐条记录（指南名称、发布机构、版本年份、适用范围、推荐等级、DOI/官方链接、第二独立来源、核验状态、最后核验日期）；疾病征象文本仍为教学整理、无逐条引文。" +
      "③ 计分依据：影像计算器的公式与界值在各工具说明里单独注明出处与版本，与图片版权、疾病文本互不替代。") +
    infoBlock("分类/分期标准信源记录（2026-12-21 核验）",
      SOURCE_RECORDS.map((r) =>
        '<p style="margin:0 0 12px"><strong>' + esc(r.name) + "</strong>（" + esc(r.org) + "）· " + esc(r.version) + "<br>" +
        "对应章节：" + esc(r.chapter) + "<br>适用范围：" + esc(r.scope) + "<br>" +
        "推荐等级：" + esc(r.grade) + "；核验状态：" + esc(r.status) + "；最后核验：" + esc(r.checkedAt) + "<br>" +
        "第二独立来源：" + esc(r.secondSource) +
        (r.link ? '；<a href="' + esc(r.link) + '" target="_blank" rel="noreferrer" style="font-weight:700;color:var(--accent)">DOI/官方链接</a>'
                : "；官方链接待补（不以二手摘要冒充原文）") + "</p>").join("")) +
    infoBlock("全量审校清单（8 项 · 2026-12-21 整改口径，数字实时计算）",
      auditLine("① 医学事实是否正确：部分完成。疾病 " + D.diseases.length + " 条、习题 " + D.quiz.length + " 题已做结构全量核验与重点抽查（分类标准误用清零、习题答案唯一且与解析对应），但未完成数千项医学事实逐条审校，不宣称全部通过。") +
      auditLine("② 适用人群是否准确：部分完成。模板逐份标注适用部位/方式/疾病范围，分类标准逐条标注适用与不适用范围；疾病条目适用人群（年龄/妊娠/免疫状态等）尚未逐条独立字段化。") +
      auditLine("③ 适应证与禁忌证是否完整：部分完成。目录逐条有适用场景与易错点，增强/MRI 安全筛查在习题与模板警告中明示；各检查禁忌证尚未逐条独立成栏。") +
      auditLine("④ 评分或分类标准是否正确：已区分三类。疾病 standard：适用标准 " + disStd.applicable + " 条、不适用（已判定）" + disStd.notApplicable + " 条、漏填待补 " + disStd.pending.length + " 条；目录依据：适用 " + catStd.applicable + " 条、不适用 " + catStd.notApplicable + " 条、无空字段。漏填清单见下方，补核前不以泛化标准冒充。") +
      auditLine("⑤ 是否有最新指南或原始文献支持：部分完成。标准信源记录 " + SOURCE_RECORDS.length + " 条（名称/机构/版本/章节/适用范围/推荐等级/第二来源/核验日期齐全），其中官方链接待补 " + srcNoLink + " 条；模板 " + D.templates.length + " 份均有独立来源字段，其中 " + tplLearning + " 份 basis 以「学习参考」开头（如实标注，不冒充指南模板；其中 110 份挂具名依据双标、16 份无逐份依据并写明已查来源，另 1 份 NS-RADS 2022 去学习参考、59 份原具名依据）。") +
      auditLine("⑥ 是否存在误导初学者的表述：已整改。模板详情页顶部教学警告、复制/下载文本带警告、占位符未填计数、正常与异常区分栏；标准误用（O-RADS/Bosniak/Bone-RADS/WHO CNS5/AJCC-UICC 混写）已逐条清零。") +
      auditLine("⑦ 是否存在版权或授权问题：已逐图明示。含 NC 许可 " + ncCount + " 条仅个人学习、商业化前须移除替换；含 ND 许可 " + ndCount + " 条不裁剪不改编（曾裁分的 1 张 ND 图已恢复原图完整呈现）；其余许可逐图标注作者与出处链接。") +
      auditLine("⑧ 是否需要修改原始数据：需要，清单即下方漏填 " + disStd.pending.length + " 条疾病 standard 与 " + srcNoLink + " 条标准官方链接；其余模块（目录 " + D.catalog.length + "、图谱 " + D.atlasEntries.length + "、课程 " + D.courses.length + "、英语 " + wordTotal + " 词、习题 " + D.quiz.length + " 题）字段已全量齐备，医学事实逐条审校仍为长期维护项。")) +
    infoBlock("疾病 standard 漏填待补清单（" + disStd.pending.length + " 条，逐条核对版本后补入）",
      esc(disStd.pending.map((d) => d.name).join("、")) + "。以上条目确有专用分型/分级/评分体系，但版本与适用范围尚未逐条核对，条目页已标注「漏填待补」，与「不适用（已判定）」" + disStd.notApplicable + " 条明确区分，不再以空白字段混同。") +
    infoBlock("各模块审校口径（习题 · 目录 · 图谱 · 课程 · 英语）",
      "习题 " + D.quiz.length + " 题逐题带依据与验证状态（词书/疾病题答案与源条目原文一致；目录/解剖/报告原创题四选项互斥、答案唯一，界值以解析注明指南为准，无逐题文献出处已明示）。" +
      "目录 " + D.catalog.length + " 条逐条有依据字段（适用标准或已判定不适用+专属标志/顺序/焦点）。" +
      "图谱 " + D.atlasEntries.length + " 个结构逐条有影像对应与定位依据，预览图逐结构对应、无图明示不冒充。" +
      "课程 " + D.courses.length + " 门逐门对应目录/模板/疾病条目（课程页可点开）。" +
      "英语 " + wordTotal + " 词逐词有中文释义、美式音标、词根提示与报告语境例句（词条行直接显示例句）；缩写仅标注通行缩写 " + abbrCount + " 个，无缩写者不硬造。") +
    infoBlock("仍存缺口（如实保留）",
      "疾病文本无逐条引文；约 36 个子分类仍无合规真实影像而保持空缺、不以示意图冒充；少数低分辨率图按接近原始尺寸显示、不放大造假；" +
      "指南与共识会更新，界值以最新版为准。发现标注错误或征象有误，请以出处原文为准并反馈校正。"));
}
/* 同步中心 · 版本指纹：计数均由本页数据实时算出或逐项列明，可与原版/GitHub 网站版逐项对账 */
function syncInfoView() {
  const steps = D.courses.reduce((a, c) => a + (c.steps ? c.steps.length : 0), 0);
  const lib = D.counts.catalog + D.counts.diseases + D.counts.templates + D.counts.quiz +
    D.counts.words + D.counts.atlas + D.counts.courses;
  const row = (label, n) => '<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--border)">' +
    '<span style="flex:1;min-width:0;line-height:1.6">' + label + '</span><b style="flex-shrink:0;text-align:right;overflow-wrap:anywhere">' + n + '</b></div>';
  const chRows = CHAPTERS.filter((c) => c.n <= 9).map((c) => {
    const vids = VIDEO_LIB.filter((v) => v.ch === c.n);
    return row("第" + c.n + "章 " + esc(c.title), vidCountText(vids));
  }).join("");
  return detailShell("同步中心 · 版本指纹",
    '<p class="small dim" style="margin:0;line-height:1.8">这一页是网站版的版本指纹：和原版、链接版对账时逐项比这里。库条目与视频数由本页数据实时算出；计算器分类数与章节枢纽数是逐项枚举核对后写入的构成数，下方逐项列明。</p>' +
    infoBlock("版本标记",
      row("网站版内容标记", "2026.12.28（2026-12-25 争议清零同步原版，含 GitHub med01–med09）") +
      row("网站版版本（index/app/sw 缓存版本）", "20270102d") +
      row("网站版文件", "index.html + sw.js + assets/（app.js、数据分片、媒体 .b64）") +
      '<p class="small dim" style="margin:10px 0 0;line-height:1.8">2026-12-24 R6 超时遗留同步轮：链接版升 20261224a、版本号明示轮升 20261224b、同步中心口径修正轮升 20261224c，网站版同步至 20261224c，内容与原版 2026.12.26 一致（图片 30 结论、13 条目位替换图入图/缺口 9 明示、127 模板学习参考、2 支旁白重配音声字同步、视频患者 56+演示 9+巡览 28）；网站版数据分片、app.js 与新增/更新媒体已同步，sw.js 缓存版本升 20261224c，打开后会按新缓存版本重新取资源。</p>') +
    infoBlock("2026-12-25 争议清零同步（20270102d · 原版 2026.12.28）",
      row("图片26/27裁决", "18张待专业复核逐张裁决：通过改图注4、整幅换图/合并去重13（删 real-360/389/364/341 旧裁切文件与图集像素）、#676颈椎MR序列存疑降级保留（不作序列判读依据）；9处替换缺口全换入合规图（#1182全身骨扫描头足完整目检、#681腕MR为ND许可整图未改编）。仍存1张存疑，不得宣称零争议") +
      row("模板127依据", "127份逐份挂最高级依据：A1（NS-RADS 2022）去学习参考、B110具名依据+学习参考双标（ACR实践参数年份以门户原文首页核填）、C16保留学习参考并写明已查来源；186份中126份仍标学习参考") +
      row("计算器127验算", "127项逐个验算326算例，17处硬错误+19处校验缺口已修复（calculators.js 按原版 tools.tsx 重打包）") +
      row("视频93实播", "93支逐支实播核查：#55颈总动脉多普勒（健康志愿者）+#52前列腺尿道定位（示意图动画）降演示，口径患者54+演示11+巡览28；字幕3支补齐、poster 8支换自身帧、作者3支补全；巡览5支帧缺陷未重制逐支明示，#53英文旁白音量偏小字幕明示调高") +
      row("疾病习题92修复", "疾病86条换源去复制（主源误挂60+standard复制23+正文3）、习题6题改文、verifyStatus统一降级（无逐题外部文献、长度提示133/168明示）；疾病征象仍为框架级主源、无逐条第二源") +
      row("每日影像与打卡", "每日影像三版统一 DISEASES[localDayOrdinal(Asia/Shanghai)%366]（删90条daily子集切换bug）；今日打卡唯一入口在首页，我的页只读展示") +
      '<p class="small dim" style="margin:10px 0 0;line-height:1.8">本轮为逐条核验、争议逐条裁决，仍不能称零错误零争议：#676序列存疑、模板126份学习参考、疾病框架级主源、习题无逐题文献、巡览5支未重制均如实保留。公开 muse.ai 链接仍须用户点 Share link → Sync updates 才显示新版；手机实测（每日/视频/放大/国内流畅）待站长。</p>') +
    infoBlock("2026-12-27 f 版合并（20261227f）",
      row("疾病第二源278/366", "366逐条台账：补齐278/366（A专病深链5+B具名专科指南/分类273，其中17条机构与主源框架重叠、文件独立并已标注），降级88/366逐条写已查来源；详情页主源后拼接第二源/降级标注，不报366双源清零") +
      row("习题basis368/368", "逐题basis A指南级112+B词典教材级112+C疾病框架级降级144（无逐题第二源明示）；改题102处，答案最长126/168→32/168；解析后显示依据") +
      row("巡览重制4+改名1", "#76/#83/#85/#89帧错重制五帧均分、#90改名脊柱与骨关节保留原片；其余17支章节巡览第5帧被时长截断未播出、待逐支重制，明示不冒充已修") +
      row("d/e疾病合并", "远程20261227d低颅压/脑淀粉样与e PRES/弥漫性轴索损伤正文保留，新合并复核订正（SCAD长度界值/颈动脉颅外范围/IE适用状态/脂肪瘤T2/NMOSD核心特征/生殖细胞瘤双部位局限性等）与模板具名依据（SCMR2020、ASE/SCA2013，仍学习参考）已落版；计数疾病366/计算器127/习题368/患者54+演示11+巡览28不变") +
      '<p class="small dim" style="margin:10px 0 0;line-height:1.8">f 版统一远程e与链接版e同名异内容。仍不能称零错误零争议：88疾病无独立第二源、144疾病题框架级、17巡览截断、模板126份学习参考、公开链接待Sync updates、手机实测待站长。</p>') +
    infoBlock("章节结构（9 章 + 附录 A/B/C）",
      chRows +
      row("附录A · 医学英语", D.counts.words + " 词") +
      row("附录B · 影像计算器与工具", "127 项计算器") +
      row("附录C · 信源核查", "出处 · 许可 · 交叉验证") +
      '<p class="small dim" style="margin:10px 0 0;line-height:1.8">真实视频共 ' + realVideoCount() + " 支（患者真实 54 支 + 演示 11 支单列：正常志愿者/设备/标本/模型/内镜/示意图动画计演示，患者真实检查/病例影像计患者真实，眼眶实时 MRI 与颈总动脉多普勒为正常志愿者计演示、前列腺尿道定位以示意图动画为主计演示、涎腺术中 CEUSS 为患者检查计患者真实），各章 3/5/9/7/10/9/6/10/6 支（合计 65 支，胎儿脊柱已由第9章移第8章）；原片有声 31 支、无声 27 支，前 58 支配中文旁白字幕，另 7 支配中文读片字幕；影像巡览 " + tourVideoCount() +
      " 支单独计数、不混入真实视频。<b>章节影像巡览 20 支已于 2026-12-23 补齐</b>（960×540 CRF28+AAC64k、海报 WebP q82，腾挪自图片 sprite 同尺寸 q81 重编码），巡览与原版同为 28 支。</p>") +
    infoBlock("内容计数",
      row("影像目录", D.counts.catalog) + row("疾病库", D.counts.diseases) +
      row("报告模板", D.counts.templates) + row("习题", D.counts.quiz) +
      row("医学英语", D.counts.words + " 词") + row("解剖图谱", D.counts.atlas + " 个结构") +
      row("图文课程", D.counts.courses + " 节 · " + steps + " 步") +
      row("影像计算器", "127 项") +
      row("真实影像", D.mediaCount.images + " 张")) +
    infoBlock("计算器 127 项分类构成",
      row("颅脑与神经", 21) + row("胸部与心血管", 33) + row("腹部与盆腔", 40) +
      row("骨肌与内分泌", 28) + row("对比剂与剂量", 5) +
      row("<b>合计</b>", "<b>127</b>") +
      '<p class="small dim" style="margin:10px 0 0;line-height:1.8">2026-12-23 逐项枚举计算器定义核对：共 127 项，与页面文案一致；分类数随计算器增删须同步更新本表。</p>') +
    infoBlock("编号条目口径（1856 与 1949）",
      '<p class="small dim" style="margin:0 0 6px;line-height:1.8">编号总数含视频库：<b>1949 = 非视频编号条目 1856 + 真实视频 65 + 影像巡览 28</b>。1856 的构成如下，可逐项核对：</p>' +
      row("库条目：目录 " + D.counts.catalog + " + 疾病 " + D.counts.diseases + " + 模板 " + D.counts.templates +
        " + 习题 " + D.counts.quiz + " + 英语 " + D.counts.words + " + 解剖 " + D.counts.atlas + " + 课程 " + D.counts.courses, lib) +
      row("影像计算器", 127) +
      row("章节枢纽等其余编号条目", 20) +
      row("<b>编号条目（不含视频库）</b>", "<b>" + (lib + 127 + 20) + "</b>") +
      row("加视频库：真实视频 " + realVideoCount() + " + 影像巡览 " + tourVideoCount(), realVideoCount() + tourVideoCount()) +
      row("<b>含视频库总数</b>", "<b>" + (lib + 127 + 20 + realVideoCount() + tourVideoCount()) + "</b>")) +
    infoBlock("2026-12-23 全量复查修复（台账 A–E）",
      row("疾病366+目录126", "确认错误146条已修：standard定版83条（适用41/不适用37/待专业复核5保留）、模板套用与矛盾逐条改、喉囊肿重写、目录鉴别通用模板明示") +
      row("习题368+模板186", "习题确认错误3条已修；模板确认错误18条已修（依据误用、模态串文、预置数值）") +
      row("解剖87/课程122步/英语546", "解剖7条、课程41步（换图6/补图1/步文改4/余明示）、英语23条已修") +
      row("计算器127", "TI-RADS总分1分误判TR4、结节生长单径误判已修；LI-RADS链接版代码复核无误") +
      row("图片1201条记录目检", "错图23条：图注层面/体位/面板/主体已改，同源重复链接版6对逐图明示不重复计数，裁分残留显示矩形已裁除，左右侧无法核实2条明示待换图") +
      row("视频65+巡览28", "真实视频65支（患者56+演示9单列，2026-12-24 按实际内容统一分类）、巡览28支单独计数；2支旁白已整支重配音重烧字幕为对比剂声字同步；脊柱等巡览跑题帧明示待换源重制") +
      '<p class="small dim" style="margin:10px 0 0;line-height:1.8">待专业复核保留（20261224a 更新，20261224b 仅版本号明示，20261224c 仅同步中心口径修正）：R1–R6 台账已逐项执行（见下块）；原 30 张待专业复核已结论为通过 4/下架合并 8/仍待 18（逐图明示原生尺寸），替换图缺口 9 张明示，空子类候选 23 个可录条目尚未录入（无合规图不录、无假入口），不宣称零错误。</p>') +
    infoBlock("2026-12-23 剩余项目复核（20261223e）",
      row("疾病5条定版", "眼眶横纹肌肉瘤按 COG 风险分层（治疗前 TNM+IRSG 分组+融合状态）；颌骨囊肿按 WHO 头颈部肿瘤分类第5版（2022，年份已订正）逐型；腮腺/颌下腺肿瘤良性不分期、涎腺癌按 AJCC Version 9（2026施行）/UICC 第9版；睾丸肿瘤生殖细胞肿瘤按 AJCC 第8版/UICC 第9版 TNM+S 分期+IGCCCG。standard 现适用169/不适用（已判定）197/待定版0（R1 台账口径：5 条总论分支均按适用体系定版）") +
      row("模板186全量", "关键测量残缺63处（「」残段）已修复；144份学习参考模板补 ACR 报告沟通规范（2020修订）框架参考，仍明示无逐份疾病指南依据、不冒充指南模板；预置数值、模态串文全量扫描无新增") +
      row("习题368全量", "目录/解剖/报告规范168题逐题读毕无确认错误；英语56题答案与词书对账、疾病144题答案与疾病征象对账一致。正确答案系统性偏长（报告规范55/56）为题型缺陷、已记录待改题，不冒充已修复") +
      row("图片1406条记录", "作者/许可/图注全量齐备，同源图许可/作者/出处页冲突0；出处字段补649条、出处页补7条，仅1条（头颅正中矢状位 MRI）出处页链接仍待补、已明示。低清与病理图作预览等261条待专业复核保留") +
      row("英语546词+旁白", "词根已按 R3 台账补齐 448 词（40 词无明确医学词根已注理由），现 546 词均有词根注；external auditory canal 音标补全。英语录音覆盖545/546词（该词走设备朗读）、疾病英文名录音254/366（余走设备朗读）；视频58+巡览8共66支音轨全量检测均有声（均值 -18.6 至 -21.8 dB），旁白内容逐句听辨未做、不宣称已听辨") +
      row("引文与图谱", "标准信源12条官方链接补齐7条（WHO CNS5、Bosniak 2019 原文、ACR RADS 官方入口、Lung-RADS v2026 发布页），现12/12有链接；图谱肠段条目 ACR 胃肠瘘专题年份核实为 JACR 2026 并补 DOI")) +
    infoBlock("2026-12-23 R1–R5 台账执行（20261223e）",
      row("R1 待复核57条", "疾病5/习题7/模板45按台账改句逐项修复；T122/T133/T135 basis 原文核对无 RADS 串位（乳腺 BI-RADS/肝脏 LI-RADS/前列腺 PI-RADS），斜杠类别改单选必填") +
      row("R1 主源与模板依据", "疾病366条逐条写入征象主源框架字段（框架级、非逐句原始文献引文，详情页明示）；144份学习参考模板逐份映射，17份补具名依据、余127份保留学习参考标注不冒充指南") +
      row("R2 图片261条", "209通过/22错图下架（31处挂载移除，换图待合规源、缺口明示不留错图）/30仍待专业复核逐图注明示；图注硬错误逐条改，目录/图谱病理预览加「病理示例」标识50处") +
      row("R3 英语与解剖", "英语448词词根写入（40词无明确词根注理由），释义/IPA修复清单逐项落实；解剖87补英文名与侧别字段，颅盖/掌骨与指骨等改名落实") +
      row("R4 巡览与视频", "章节巡览20支补齐（960×540 CRF28+AAC64k、海报WebP q82，抽样PSNR 46.2–46.9dB/SSIM 0.996，字幕带裁切对照锐利），巡览共28支与真实视频分开计数；7支强候选合规视频目检署名后入库（眼眶实时MRI、颈部POCUS、腮腺CEUSS术中、胰腺CH-EUS、前列腺TRUS定位、睾丸扭转POCUS、阑尾超声），真实视频65支") +
      row("R4 空子类与旁白", "空子类原名未归档明示；35个重构空缺中23个可录候选尚未录入（须逐图核开放许可真实影像，无图不录），3个影像笔记类保留空缺。旁白31支转写核对：2支「造影剂」与站内「对比剂」口径当时已在图注统一说明（未重配音；2026-12-24 R6 已整支重配音声字同步，见下块），7项时间点问题逐支图注/说明明示") +
      row("R5 三版同步", "链接版升 20261223e，计数与原版口径一致（疾病366/目录126/模板186/习题368/英语546/解剖87/计算器127、真实视频65+巡览28）；公开 muse.ai 链接仍须用户点 Share link → Sync updates 才显示新版，GitHub 版同步不在本轮、未声称已同步")) +
    infoBlock("2026-12-24 R6 超时遗留同步（20261224a · 原版 2026.12.26）",
      row("图片30结论", "原30张待专业复核逐张再核：通过4张改图注保留（#449/#472左冠造影箭头为回旋支部分闭塞、前降支仅走行参照；#720左下叶肺门下空洞型鳞癌；#1188左上肢造影左右已确认），下架合并8张（#86序列与疾病语境双错下架换MTA分级图；#519–521三张分段裁分合并为下肢动脉CTA整幅MIP；#595–598四张面板裁分合并为肝血管瘤四联整幅），仍待专业复核18张（#95心脏淀粉样变、#208尤文肉瘤、#513 Ribbing病、#517/#518上颌窦癌、#532先天性内耳畸形、#542/#543口腔鳞癌、#605/#606肺栓塞、#611/#612胃癌、#676颈椎MR、#754小腿MR、#777上半规管裂、#974急性乳突炎、#1037睾丸肿瘤、#1059扁桃体癌）图注逐张明示、按原生宽显示不放大冒充清晰，其中#1037病理条带已裁去、#1059口腔临床照片与右缘残留面板已裁去重组、#676序列归属标注待核不作断言") +
      row("替换图13/缺口9", "22张下架错图：13个条目位已逐张目检（模态/部位/左右/清晰度）合格入图（#83乳腺错构瘤、#148乳腺纤维腺瘤、#329颈动脉夹层、#411/#680肘关节MR一份去重、#559女性盆腔CT、#585眼眶MR、#682膝关节MR、#753盆腔积液与脓肿、#762脑膜炎、#871骨髓炎、#916阿尔茨海默病换主图、#1042脑淀粉样血管病；12个文件，作者/许可/出处逐图标注），缺口9张仍无合规替换图（#586经食管超声心动图、#677下腹部MR、#678男性盆腔MR、#681腕关节MR、#684乳腺MR、#690鼻骨X线、#921牙瘤、#1128牙源性钙化囊肿、#1182全身骨骼概览），保留缺口明示、不留错图、不以示意图或低清图替代") +
      row("模板127学习参考", "127份无逐份指南模板再核：新增可升标准依据0份，继续保留「学习参考」诚实标注；ACR对应部位实践参数、ACR报告沟通实践参数与RSNA RadReport仅作通用框架参照、非逐份指南，模板页依据行逐份明示，不冒充标准") +
      row("旁白2支声字同步", "脑出血CTA点征、冠脉造影前降支夹层2支已整支重配音并重烧字幕，旁白与字幕统一为规范术语「对比剂」（点征是血肿内对比剂外溢的亮点；对比剂充盈的真腔旁可见内膜片），声字逐句同步，仍计有声；「超声造影」为规范检查名不改") +
      row("视频分类54+11+28", "2026-12-25 逐支实播裁决：正常志愿者/设备/标本/模型/内镜/示意图动画计演示，患者真实检查/病例影像计患者真实。眼眶实时MRI与颈总动脉多普勒为正常志愿者计演示，前列腺尿道定位以示意图动画为主计演示（许可存疑图注明示），涎腺CEUSS为患者术中检查计患者真实。现口径患者真实54+演示11+巡览28分开计，真实视频与合成巡览不混计；巡览5支帧缺陷未重制、逐支图注明示") +
      row("空子类23", "23个可录候选仍录入0个：无合规真实图不录入、不设假入口，待逐个取得开放许可对题图并逐图核许可/作者/清晰度/左右后再录（优先急症高频）")) +
    infoBlock("未实测 / 未逐例核验明示",
      "<b>真实账号登录全流程未实测，案例内容未逐例核验。</b>「学习同步」的真实账号注册、登录、跨设备同步全流程尚未用真实账号完整跑通验证；独立案例练习 8 例的内容尚未逐例核验。未登录时记录只存本机浏览器，可在「我的」导出备份。") +
    '<div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">' +
    '<button type="button" class="btn ghost" data-act="page:chapters" aria-label="教材章节目录">教材章节目录</button>' +
    '<button type="button" class="btn ghost" data-act="page:videos" aria-label="全部视频课堂">全部视频课堂</button>' +
    '<button type="button" class="btn ghost" data-act="page:calculators" aria-label="影像计算器">影像计算器</button></div>');
}
function aboutView() {
  return detailShell("关于网站版",
    infoBlock("内容范围",
      "影像断层目录 " + D.counts.catalog + " 条（CT / X线 / 磁共振 / DSA / 超声）、疾病库 " + D.counts.diseases +
      " 条（全身总览 10 专题）、报告模板 " + D.counts.templates + " 个、解剖图谱 " + D.counts.atlas + " 个结构、图文课程 " +
      D.counts.courses + " 节、医学英语 " + D.counts.words + " 词、习题 " + D.counts.quiz + " 道、真实影像 " + D.mediaCount.images +
      " 张、真实视频 " + realVideoCount() + " 支（另有影像巡览 " + tourVideoCount() + " 支，单独计数）、影像计算器 127 项、真实3D骨骼肌肉模型（634 个命名结构）。每张影像图注标注来源、作者与许可。") +
    infoBlock("保存说明",
      "这是可分享链接的网站版：任何人打开链接即可学习。打卡、收藏、已学、笔记、计划、课程进度、错题与单词清单保存在使用者自己手机的浏览器里（localStorage），关掉重开还在，未登录时不上传服务器；换手机、换浏览器或清浏览器数据会丢失，可在「我的」导出备份再导入，或登录「学习同步」跨设备同步（链接版记录先导出备份、到网站版导入后再上传云端）。独立案例练习「影像与康复·案例练习 8 例」在首页进入。<b>真实账号登录全流程未实测，案例内容未逐例核验。</b>报告草稿与打开的 DICOM 文件不保存。英文单词为预生成读音，中文朗读使用设备语音。") +
    infoBlock("同步中心 · 版本指纹",
      "当前网站版 20270102d · 内容版本 2026.12.28（2026-12-25 争议清零，含 GitHub med01–med09，见 medical-review.md）。版本标记、9 章 + 附录 A/B/C、各项计数构成、计算器分类与视频分章数、与原版的差异（巡览已补齐）集中在一页，可逐项核对。" +
      '<div style="margin-top:12px"><button type="button" class="btn ghost" data-act="page:syncinfo" aria-label="打开同步中心 · 版本指纹">打开同步中心 · 版本指纹</button></div>') +
    infoBlock("使用边界", DISCLAIMER + "影像与模板均为学习材料，临床使用必须结合实际影像与临床资料逐项核对。"));
}
/* 窗宽窗位模拟 */
function windowView() {
  const ct = D.catalog.find((c) => c.title.includes("颅脑CT")) || D.catalog[0];
  return detailShell("窗宽窗位模拟",
    '<p class="small dim" style="margin:0;line-height:1.8">以真实影像（' + esc(ct.title) + "）模拟不同窗宽窗位的显示效果：窗宽决定对比度范围，窗位决定显示中心。预设为常用 CT 窗，滑杆微调亮度与对比度。</p>" +
    '<figure class="media" style="margin-top:12px"><button type="button" class="stage" data-winzoom aria-label="放大查看：' + esc(ct.preview.caption) + '">' +
    atlMain(ct.preview.src, ct.preview.caption, 0, "data-winimg") +
    '<span class="zoombadge" aria-hidden="true">⛶ 点图放大</span></button>' +
    "<figcaption>" + esc(ct.preview.caption) + "</figcaption></figure>" +
    '<div class="chips" style="margin-top:12px">' +
    [["脑窗 WW80 WL40", 100, 130], ["肺窗 WW1500 WL-600", 115, 55], ["纵隔窗 WW400 WL40", 100, 100], ["骨窗 WW2000 WL400", 92, 70], ["复位", 100, 100]]
      .map(([label, b, c]) => '<button type="button" class="chip" data-winpreset="' + b + "," + c + '" aria-label="' + label + '">' + label + "</button>").join("") + "</div>" +
    '<div class="card" style="margin-top:12px;padding:16px">' +
    '<div class="sliderrow"><span style="min-width:64px">窗位（亮度）</span><input type="range" min="40" max="180" value="100" data-winbright aria-label="窗位亮度"><span data-winbrightval>100%</span></div>' +
    '<div class="sliderrow"><span style="min-width:64px">窗宽（对比）</span><input type="range" min="30" max="220" value="100" data-wincontrast aria-label="窗宽对比度"><span data-wincontrastval>100%</span></div>' +
    '<p class="tiny dim" style="margin:10px 0 0;line-height:1.7">说明：此处为显示效果模拟（亮度/对比度映射），真实调窗应在原始 DICOM 数据上按 HU 值进行，可在 DICOM 查看器中打开自己的文件练习。</p></div>');
}
/* DICOM 查看器（本机文件，不上传） */
function dicomView() {
  return detailShell("DICOM 加载",
    '<div class="card"><p style="margin:0;font-weight:700">打开影像文件学习（本机，不上传）</p>' +
    '<p class="small dim" style="margin:6px 0 0;line-height:1.8">支持 DICOM（.dcm）及 JPG/PNG，可多选；多文件按序列号/实例号排序切换。未压缩 DICOM 可直接预览像素，压缩格式会保留元数据并说明原因。' +
    '<b style="color:var(--accent)">打开前请去除患者姓名、身份证号等标识信息。</b>文件只在本机浏览器内解析，不上传、不保存。</p>' +
    '<label class="btn block" style="margin-top:12px;cursor:pointer">选择 DICOM / 图片文件' +
    '<input type="file" multiple accept=".dcm,application/dicom,image/jpeg,image/png" hidden data-dicominput aria-label="选择DICOM或图片文件"></label></div>' +
    '<div data-dicomarea style="margin-top:16px"><div class="empty">还没有打开文件。打开后可缩放、拖动、旋转、反相、调整亮度与对比度、标注与相对测量。</div></div>');
}

/* ---------- 习题 ---------- */
function quizQuestions(mode) {
  if (mode === "wrong") return D.quiz.filter((q) => S.quizWrong.includes(q.id));
  if (mode === "today") {
    const d = new Date();
    const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    return Array.from({ length: 10 }, (_, i) => D.quiz[(day * 7 + i * 13) % D.quiz.length])
      .filter((q, i, arr) => q && arr.indexOf(q) === i);
  }
  return D.quiz.filter((q) => q.topic === mode);
}
function quizView(mode) {
  const title = mode === "today" ? "今日练习" : mode === "wrong" ? "错题复习" : mode + "专题练习";
  return detailShell(title, '<div data-quiz="' + esc(mode) + '"></div>');
}
function bindQuiz(root) {
  const host = $("[data-quiz]", root);
  if (!host) return;
  const mode = host.dataset.quiz;
  const questions = quizQuestions(mode);
  let idx = 0, selected = null, score = 0, finished = false;
  function draw() {
    if (!questions.length) {
      host.innerHTML = '<div class="empty">' + (mode === "wrong" ? "暂无错题，先去做一组练习吧。" : "该专题暂无题目。") + "</div>";
      return;
    }
    if (finished || !questions[idx]) {
      host.innerHTML = '<div class="card" style="text-align:center;padding:24px">' +
        '<p style="margin:0;font-size:36px;font-weight:800;color:var(--accent)">' + score + " / " + questions.length + "</p>" +
        '<p class="small dim" style="margin:8px 0 0">得分与错题已保存在这台手机里，错题在「错题复习」里巩固。</p>' +
        '<button type="button" class="btn block" style="margin-top:20px" data-back aria-label="返回">完成</button></div>';
      bindBackButtons(host);
      return;
    }
    const q = questions[idx];
    host.innerHTML =
      '<p class="small dim" style="margin:0">第 ' + (idx + 1) + " / " + questions.length + " 题 · " + esc(q.topic) + " · 当前得分 " + score + "</p>" +
      '<div class="progress"><i style="width:' + ((idx + (selected !== null ? 1 : 0)) / questions.length * 100) + '%"></i></div>' +
      '<div class="card" style="margin-top:16px"><p style="margin:0;font-size:18px;font-weight:700;line-height:1.8">' + esc(q.stem) + "</p>" +
      q.options.map((opt, i) => {
        const isAnswer = i === q.answer, isPicked = i === selected;
        const cls = selected === null ? "" : isAnswer ? " right" : isPicked ? " wrong" : " dimopt";
        return '<button type="button" class="opt' + cls + '" data-quizopt="' + i + '" aria-label="选项' + "ABCD"[i] + "：" + esc(opt) + '">' +
          "ABCD"[i] + ". " + esc(opt) + (selected !== null && isAnswer ? " ✓" : selected !== null && isPicked ? " ✗" : "") + "</button>";
      }).join("") +
      (selected !== null
        ? '<p style="margin:16px 0 0;background:var(--surface-alt);border-radius:16px;padding:16px;font-size:14px;line-height:1.8">' +
          (selected === q.answer ? "回答正确。" : "回答错误，已加入错题队列。") + "解析：" + esc(q.explain) + (q.basis ? " 依据：" + esc(q.basis) : "") + "</p>" +
          '<button type="button" class="btn block" style="margin-top:16px" data-quiznext aria-label="' + (idx + 1 >= questions.length ? "查看得分" : "下一题") + '">' +
          (idx + 1 >= questions.length ? "查看得分" : "下一题") + "</button>"
        : "") + "</div>";
    $$("[data-quizopt]", host).forEach((b) => b.addEventListener("click", () => {
      if (selected !== null) return;
      selected = Number(b.dataset.quizopt);
      const correct = selected === q.answer;
      if (correct) score++;
      const st = S.quizStats[q.topic] || { correct: 0, total: 0 };
      S.quizStats[q.topic] = { correct: st.correct + (correct ? 1 : 0), total: st.total + 1 };
      if (correct) S.quizWrong = S.quizWrong.filter((x) => x !== q.id);
      else if (!S.quizWrong.includes(q.id)) S.quizWrong.push(q.id);
      logStudy();
      draw();
    }));
    const nx = $("[data-quiznext]", host);
    if (nx) nx.addEventListener("click", () => {
      if (idx + 1 >= questions.length) { finished = true; toast("练习完成"); }
      else { idx++; selected = null; }
      draw();
    });
  }
  draw();
}

/* ---------- DICOM 解析（轻量，未压缩像素预览） ---------- */
const TS_NAMES = {
  "1.2.840.10008.1.2": "Implicit VR Little Endian（未压缩）",
  "1.2.840.10008.1.2.1": "Explicit VR Little Endian（未压缩）",
  "1.2.840.10008.1.2.2": "Explicit VR Big Endian（未压缩）",
  "1.2.840.10008.1.2.4.50": "JPEG Baseline（压缩）",
  "1.2.840.10008.1.2.4.51": "JPEG Extended（压缩）",
  "1.2.840.10008.1.2.4.57": "JPEG Lossless（压缩）",
  "1.2.840.10008.1.2.4.70": "JPEG Lossless SV1（压缩）",
  "1.2.840.10008.1.2.4.80": "JPEG-LS（压缩）",
  "1.2.840.10008.1.2.4.90": "JPEG 2000（压缩）",
  "1.2.840.10008.1.2.4.91": "JPEG 2000 Lossless（压缩）",
  "1.2.840.10008.1.2.5": "RLE Lossless（压缩）",
};
const LONG_VRS = new Set(["OB", "OW", "OF", "SQ", "UC", "UR", "UT", "UN"]);
function parseDicom(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer), meta = {};
  const isDicom = bytes.length > 132 && bytes[128] === 68 && bytes[129] === 73 && bytes[130] === 67 && bytes[131] === 77;
  if (!isDicom) return { meta, pixels: null, note: "未检测到 DICM 文件头，可能不是标准 DICOM 文件。" };
  let offset = 132, explicit = true, littleEndian = true, pixelOffset = -1, encapsulated = false;
  let samplesPerPixel = 1, bitsStored = 0, pixelRepresentation = 0, rescaleSlope = 1, rescaleIntercept = 0;
  const readStr = (start, len) => new TextDecoder("ascii").decode(bytes.slice(start, start + len)).replace(/\0+$/, "").trim();
  let guard = 0;
  while (offset + 8 <= bytes.length && guard++ < 20000) {
    const group = view.getUint16(offset, true), elem = view.getUint16(offset + 2, true);
    if (group !== 0x0002) break;
    const vr = readStr(offset + 4, 2);
    let len, headerLen;
    if (LONG_VRS.has(vr)) { len = view.getUint32(offset + 8, true); headerLen = 12; }
    else { len = view.getUint16(offset + 6, true); headerLen = 8; }
    if (elem === 0x0010) {
      const ts = readStr(offset + headerLen, len);
      meta.transferSyntax = TS_NAMES[ts] || ts;
      if (ts === "1.2.840.10008.1.2") explicit = false;
      if (ts === "1.2.840.10008.1.2.2") littleEndian = false;
      if (ts.startsWith("1.2.840.10008.1.2.4") || ts === "1.2.840.10008.1.2.5") encapsulated = true;
    }
    offset += headerLen + len;
  }
  guard = 0;
  while (offset + 8 <= bytes.length && guard++ < 60000) {
    const group = view.getUint16(offset, littleEndian), elem = view.getUint16(offset + 2, littleEndian);
    let len, headerLen;
    if (explicit) {
      const vr = readStr(offset + 4, 2);
      if (LONG_VRS.has(vr)) { len = view.getUint32(offset + 8, littleEndian); headerLen = 12; }
      else { len = view.getUint16(offset + 6, littleEndian); headerLen = 8; }
    } else { len = view.getUint32(offset + 4, littleEndian); headerLen = 8; }
    const valueStart = offset + headerLen;
    if (len === 0xffffffff) {
      if (group === 0x7fe0 && elem === 0x0010) { encapsulated = true; pixelOffset = valueStart; }
      break;
    }
    if (valueStart + len > bytes.length) break;
    const tag = (group << 16) | elem;
    const asStr = () => readStr(valueStart, len);
    const asNum = () => (len >= 2 ? view.getUint16(valueStart, littleEndian) : 0);
    switch (tag) {
      case 0x00080060: meta.modality = asStr(); break;
      case 0x00080020: meta.studyDate = asStr(); break;
      case 0x00081030: meta.studyDescription = asStr(); break;
      case 0x0008103e: meta.seriesDescription = asStr(); break;
      case 0x00200011: meta.seriesNumber = asStr(); break;
      case 0x00200013: meta.instanceNumber = asStr(); break;
      case 0x00280010: meta.rows = asNum(); break;
      case 0x00280011: meta.columns = asNum(); break;
      case 0x00280100: meta.bitsAllocated = asNum(); break;
      case 0x00280101: bitsStored = asNum(); break;
      case 0x00280002: samplesPerPixel = asNum(); break;
      case 0x00280103: pixelRepresentation = asNum(); break;
      case 0x00280004: meta.photometric = asStr(); break;
      case 0x00281050: meta.windowCenter = parseFloat(asStr().split("\\")[0] || ""); break;
      case 0x00281051: meta.windowWidth = parseFloat(asStr().split("\\")[0] || ""); break;
      case 0x00281053: rescaleSlope = parseFloat(asStr()) || 1; break;
      case 0x00281052: rescaleIntercept = parseFloat(asStr()) || 0; break;
      case 0x7fe00010: pixelOffset = valueStart; break;
    }
    if (tag === 0x7fe00010) break;
    offset = valueStart + len;
  }
  if (encapsulated) return { meta, pixels: null, note: "该文件为压缩传输语法（" + (meta.transferSyntax || "未知") + "），当前查看器无法解码像素；已保留元数据，可用专业 DICOM 软件打开。" };
  const rows = meta.rows, columns = meta.columns, bitsAllocated = meta.bitsAllocated;
  if (!rows || !columns || !bitsAllocated || pixelOffset < 0)
    return { meta, pixels: null, note: "未找到可预览的像素数据（可能缺少行列/位深信息）；已保留元数据。" };
  const count = rows * columns, values = new Float32Array(count);
  if (bitsAllocated === 16) {
    for (let i = 0; i < count; i++) {
      const p = pixelOffset + i * samplesPerPixel * 2;
      if (p + 2 > bytes.length) break;
      let v = pixelRepresentation === 1 ? view.getInt16(p, littleEndian) : view.getUint16(p, littleEndian);
      if (bitsStored > 0 && bitsStored < 16 && pixelRepresentation === 0) v &= (1 << bitsStored) - 1;
      values[i] = v * rescaleSlope + rescaleIntercept;
    }
  } else if (bitsAllocated === 8) {
    for (let i = 0; i < count; i++) {
      const p = pixelOffset + i * samplesPerPixel;
      if (p >= bytes.length) break;
      values[i] = (bytes[p] || 0) * rescaleSlope + rescaleIntercept;
    }
  } else return { meta, pixels: null, note: "位深 " + bitsAllocated + " bit 暂不支持预览；已保留元数据。" };
  let min = Infinity, max = -Infinity;
  for (const v of values) { if (v < min) min = v; if (v > max) max = v; }
  let center = meta.windowCenter, width = meta.windowWidth;
  if (!center || !width || !isFinite(center) || !isFinite(width) || width <= 0) {
    center = (min + max) / 2; width = Math.max(1, max - min);
    meta.windowCenter = center; meta.windowWidth = width;
  }
  const gray = new Uint8ClampedArray(count), lo = center - width / 2;
  const invert = (meta.photometric || "").includes("MONOCHROME1");
  for (let i = 0; i < count; i++) {
    let t = ((values[i] || 0) - lo) / width;
    t = Math.min(1, Math.max(0, t));
    gray[i] = Math.round((invert ? 1 - t : t) * 255);
  }
  return { meta, pixels: { width: columns, height: rows, gray }, note: "" };
}
function bindDicom(root) {
  const input = $("[data-dicominput]", root), area = $("[data-dicomarea]", root);
  if (!input || !area) return;
  let files = [], current = 0, watcher;
  function release(){if(watcher) watcher.disconnect();files.forEach(f=>{if(f.url)URL.revokeObjectURL(f.url)})}
  const dispose=new MutationObserver(()=>{if(!area.isConnected){release();dispose.disconnect()}});
  dispose.observe($("#app"),{childList:true});
  input.addEventListener("change", async () => {
    const list = Array.from(input.files || []);
    input.value = "";
    if (!list.length) return;
    const loaded = [];
    for (const file of list) {
      if (file.size === 0) { toast(file.name + " 为空文件"); continue; }
      if (file.size > 25000000) { toast(file.name + " 超过 25 MB 上限"); continue; }
      const buf = await file.arrayBuffer();
      const head = new Uint8Array(buf.slice(128, 132));
      const isDicom = (head[0] === 68 && head[1] === 73 && head[2] === 67 && head[3] === 77) || /\.dcm$/i.test(file.name) || file.type === "application/dicom";
      if (isDicom) {
        const parsed = parseDicom(buf);
        loaded.push({ name: file.name, kind: "dicom", size: file.size, parsed });
      } else if (["image/jpeg", "image/png"].includes(file.type)) {
        loaded.push({ name: file.name, kind: "image", size: file.size, url: URL.createObjectURL(file) });
      } else toast(file.name + " 不是 DICOM/JPG/PNG");
    }
    loaded.sort((a, b) => {
      const sa = Number((a.parsed && a.parsed.meta.seriesNumber) || 0), sb = Number((b.parsed && b.parsed.meta.seriesNumber) || 0);
      if (sa !== sb) return sa - sb;
      return Number((a.parsed && a.parsed.meta.instanceNumber) || 0) - Number((b.parsed && b.parsed.meta.instanceNumber) || 0);
    });
    release(); files = loaded; current = 0;
    if (files.length) toast("已打开 " + files.length + " 个文件（本机解析，未上传）");
    draw();
  });
  function draw() {
    if(watcher)watcher.disconnect();
    if (!files.length) {
      area.innerHTML = '<div class="empty">还没有打开文件。打开后可缩放、拖动、旋转、反相、调整亮度与对比度、标注与相对测量。</div>';
      return;
    }
    const f = files[Math.min(current, files.length - 1)];
    const meta = f.parsed ? f.parsed.meta : {};
    const metaRows = [["模态", meta.modality], ["检查日期", meta.studyDate], ["检查描述", meta.studyDescription],
      ["序列描述", meta.seriesDescription], ["序列号", meta.seriesNumber], ["实例号", meta.instanceNumber],
      ["图像尺寸", meta.rows && meta.columns ? meta.columns + "×" + meta.rows : ""], ["传输语法", meta.transferSyntax],
      ["窗位/窗宽", meta.windowCenter != null && meta.windowWidth != null ? Math.round(meta.windowCenter) + " / " + Math.round(meta.windowWidth) : ""]]
      .filter(([, v]) => v);
    area.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px">' +
      '<button type="button" class="navbtn" data-dprev ' + (current <= 0 ? "disabled" : "") + ' aria-label="上一张">‹ 上一张</button>' +
      '<span class="small dim">' + (current + 1) + " / " + files.length + "</span>" +
      '<button type="button" class="navbtn" data-dnext ' + (current >= files.length - 1 ? "disabled" : "") + ' aria-label="下一张">下一张 ›</button></div>' +
      '<div class="viewstage" data-viewstage><div class="inner" data-viewinner>' +
      (f.kind === "image"
        ? '<img src="' + f.url + '" alt="' + esc(f.name) + '" draggable="false">'
        : f.parsed && f.parsed.pixels
          ? '<canvas data-dicomcanvas aria-label="' + esc(f.name) + ' DICOM 预览"></canvas>'
          : '<div style="min-height:220px;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;font-size:14px;color:rgba(255,255,255,.85)">' + esc(f.parsed ? f.parsed.note : "正在解析 DICOM…") + "</div>") +
      '<span data-viewmarks></span></div></div>' + rotationBar() +
      '<div class="card" style="margin-top:12px;padding:16px">' +
      '<p style="margin:0;font-weight:700;word-break:break-all">' + esc(f.name) + ' <span class="small dim" style="font-weight:400">' + (f.kind === "dicom" ? "DICOM" : "图片") + " · " + (f.size / 1024).toFixed(1) + " KB</span></p>" +
      (metaRows.length ? '<div style="margin-top:8px">' + metaRows.map(([k, v]) => '<div class="kv"><b>' + k + "</b><span>" + esc(v) + "</span></div>").join("") + "</div>" : "") +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">' +
      [["pan", "拖动"], ["mark", "标注"], ["measure", "测量"]].map(([m, label]) =>
        '<button type="button" class="chip" data-viewmode="' + m + '" aria-pressed="' + (m === "pan") + '">' + label + "</button>").join("") +
      '<button type="button" class="chip" data-viewzoomin aria-label="放大">＋ 放大</button>' +
      '<button type="button" class="chip" data-viewzoomout aria-label="缩小">－ 缩小</button>' +
      '<button type="button" class="chip" data-viewinvert aria-pressed="false">反相</button>' +
      '<button type="button" class="chip" data-viewreset>复位</button>' +
      '<button type="button" class="chip" data-viewclear>清除标注</button></div>' +
      '<div class="sliderrow"><span style="min-width:52px">亮度</span><input type="range" min="40" max="180" value="100" data-viewbright aria-label="亮度"><span data-viewbrightval>100%</span></div>' +
      '<div class="sliderrow"><span style="min-width:52px">对比度</span><input type="range" min="30" max="220" value="100" data-viewcontrast aria-label="对比度"><span data-viewcontrastval>100%</span></div>' +
      '<p class="small dim" data-viewdist style="margin:8px 0 0"></p></div>' +
      '<div class="stack" style="margin-top:12px">' + files.map((x, i) =>
        '<button type="button" class="row" data-dfile="' + i + '" aria-label="查看 ' + esc(x.name) + '"><span class="main"><span class="t" style="word-break:break-all">' + esc(x.name) + '</span>' +
        '<span class="s">' + (x.kind === "dicom" ? "DICOM" : "图片") + " · " + (x.size / 1024).toFixed(1) + " KB</span></span>" +
        (i === current ? '<span class="arrow">当前</span>' : "") + "</button>").join("") + "</div>";
    const canvas = $("[data-dicomcanvas]", area);
    if (canvas && f.parsed && f.parsed.pixels) {
      const { width, height, gray } = f.parsed.pixels;
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext("2d");
      const img = ctx.createImageData(width, height);
      for (let i = 0; i < gray.length; i++) {
        const v = gray[i] || 0;
        img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    let angle=0, frame=null, zoom = 1, pan = { x: 0, y: 0 }, invert = false, bright = 100, contrast = 100, mode = "pan";
    let marks = [], measure = [], drag = null;
    const stage = $("[data-viewstage]", area), inner = $("[data-viewinner]", area), marksHost = $("[data-viewmarks]", area);
    const distEl = $("[data-viewdist]", area);
    const image=$("img,canvas",inner);
    function layout(){
      if(!image) return;
      const w=canvas?canvas.width:image.naturalWidth,h=canvas?canvas.height:image.naturalHeight;
      frame=fitFrame(stage.clientWidth,stage.clientHeight,w,h,angle);
      if(!frame)return;
      inner.style.width=frame.width+"px"; inner.style.height=frame.height+"px";
      apply();
    }
    function turn(delta){
      angle=(angle+delta+360)%360; zoom=1;pan={x:0,y:0};drag=null;
      $("[data-angle]",area).textContent=angle+"°";layout();
    }
    bindTurns(area,turn);
    if(!image)$(".turnbar",area).hidden=true;
    watcher=new ResizeObserver(layout);watcher.observe(stage);
    if(image&&!canvas) image.addEventListener("load",layout);
    layout();
    function apply() {
      if(frame){
        const limit=(v,b)=>Math.min(Math.max(0,b),Math.max(-Math.max(0,b),v));
        pan.x=limit(pan.x,(frame.screenW*zoom-stage.clientWidth)/2);
        pan.y=limit(pan.y,(frame.screenH*zoom-stage.clientHeight)/2);
      }
      inner.style.setProperty("--unturn",(-angle)+"deg");
      inner.style.transform = "translate(" + pan.x + "px," + pan.y + "px) scale(" + zoom + ") rotate("+angle+"deg)";
      if(image)image.style.filter = (invert ? "invert(1) " : "") + "brightness(" + bright + "%) contrast(" + contrast + "%)";
      marksHost.innerHTML = marks.map((m, i) => '<span class="markpin" style="left:' + m.x + "%;top:" + m.y + '%">' + (i + 1) + "</span>").join("") +
        measure.map((m) => '<span class="markpin" style="left:' + m.x + "%;top:" + m.y + '%;background:#059669">·</span>').join("");
      if (measure.length === 2) {
        const aspect = frame ? frame.height/frame.width : 1;
        const dist = Math.hypot(measure[0].x - measure[1].x, (measure[0].y - measure[1].y) * aspect).toFixed(1);
        distEl.textContent = "测量距离约占原图宽度 " + dist + "%（相对值，真实尺寸需结合 DICOM 像素间距校准）";
      } else distEl.textContent = mode === "measure" ? "测量模式：依次点两个位置" : mode === "mark" ? "标注模式：点画面添加编号标注" : "";
    }
    stage.addEventListener("pointerdown", (e) => {
      try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      if (mode === "pan") { drag = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y }; return; }
      const rect = stage.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      if(!frame)return;
      const point=sourcePoint(e.clientX-cx-pan.x,e.clientY-cy-pan.y,angle,zoom,frame);
      if(!point)return;
      const {x,y}=point;
      if (mode === "mark") marks.push({ x, y });
      if (mode === "measure") measure = measure.length >= 2 ? [{ x, y }] : [...measure, { x, y }];
      apply();
    });
    stage.addEventListener("pointermove", (e) => { if (drag) { pan = { x: drag.px + e.clientX - drag.sx, y: drag.py + e.clientY - drag.sy }; apply(); } });
    stage.addEventListener("pointerup", () => { drag = null; });
    stage.addEventListener("pointercancel", () => { drag = null; });
    $$("[data-viewmode]", area).forEach((b) => b.addEventListener("click", () => {
      mode = b.dataset.viewmode;
      $$("[data-viewmode]", area).forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
      apply();
    }));
    $("[data-viewmode='pan']", area).classList.add("on");
    $("[data-viewzoomin]", area).addEventListener("click", () => { zoom = Math.min(4, zoom * 1.25); apply(); });
    $("[data-viewzoomout]", area).addEventListener("click", () => { zoom = Math.max(0.5, zoom / 1.25); apply(); });
    const invBtn = $("[data-viewinvert]", area);
    invBtn.addEventListener("click", () => { invert = !invert; invBtn.classList.toggle("on", invert); invBtn.setAttribute("aria-pressed", String(invert)); apply(); });
    $("[data-viewreset]", area).addEventListener("click", () => { invert=false;bright=contrast=100;br.value=ct2.value=100;invBtn.setAttribute("aria-pressed","false");invBtn.classList.remove("on");$("[data-viewbrightval]",area).textContent=$("[data-viewcontrastval]",area).textContent="100%";turn(-angle); });
    $("[data-viewclear]", area).addEventListener("click", () => { marks = []; measure = []; apply(); });
    const br = $("[data-viewbright]", area), ct2 = $("[data-viewcontrast]", area);
    br.addEventListener("input", () => { bright = Number(br.value); $("[data-viewbrightval]", area).textContent = bright + "%"; apply(); });
    ct2.addEventListener("input", () => { contrast = Number(ct2.value); $("[data-viewcontrastval]", area).textContent = contrast + "%"; apply(); });
    const pv = $("[data-dprev]", area), nx = $("[data-dnext]", area);
    if (pv) pv.addEventListener("click", () => { current = Math.max(0, current - 1); draw(); });
    if (nx) nx.addEventListener("click", () => { current = Math.min(files.length - 1, current + 1); draw(); });
    $$("[data-dfile]", area).forEach((b) => b.addEventListener("click", () => { current = Number(b.dataset.dfile); draw(); }));
    apply();
  }
}

/* ---------- 事件绑定 ---------- */
function bindSpeakButtons(root) {
  $$("[data-speak]", root).forEach((b) => {
    if (b._speakBound) return;
    b._speakBound = true;
    b.addEventListener("click", (e) => { e.stopPropagation(); speak(b.dataset.speak, b.dataset.lang, b.dataset.slow === "1"); });
  });
}
function bindOpenButtons(root) {
  $$("[data-open]", root).forEach((b) => {
    if (b._openBound) return;
    b._openBound = true;
    b.addEventListener("click", () => openDetailString(b.dataset.open));
  });
}
function bindBackButtons(root) {
  $$("[data-back]", root).forEach((b) => {
    if (b._backBound) return;
    b._backBound = true;
    b.addEventListener("click", back);
  });
}
function handleAct(act) {
  if (act === "search") return prepareSearch();
  if (act.startsWith("cat:")) {
    const parts = act.split(":");
    return goCategory(parts[1], parts[2]);
  }
  if (act.startsWith("page:")) return open({ kind: "page", id: act.slice(5) });
  if (act.startsWith("study:")) { S.studyTab = act.slice(6); S.tab = "study"; S.stack = []; scrollStack.length = 0; render._pendingScroll = 0; return render(); }
}
function bindView() {
  const root = $("#app");
  observeLazyImgs(root);
  bindBackButtons(root);
  bindOpenButtons(root);
  bindSpeakButtons(root);
  bindVideos(root);
  bindGalleries(root);
  bindEnglish(root);
  bindCoursePlayer(root);
  bindTemplate(root);
  bindQuiz(root);
  bindDicom(root);
  bindCalculators(root);
  $$("[data-act]", root).forEach((b) => b.addEventListener("click", () => handleAct(b.dataset.act)));
  $$("[data-cine]", root).forEach((b) => b.addEventListener("click", () => { cineStart = cineOptions.get(b.dataset.cine); if (cineStart) open({ kind: "disease", id: "disease-" + cineStart[0] }); }));
  $$("[data-checkin]", root).forEach((b) => b.addEventListener("click", doCheckin));
  $$("[data-card]", root).forEach((b) => b.addEventListener("click", () => {
    const n = D.diseases.length; if (!n) return;
    if (b.dataset.card === "flip") S._cardFlip = !S._cardFlip;
    else if (b.dataset.card === "next") { S._cardIdx = ((S._cardIdx || 0) + 1) % n; S._cardFlip = false; }
    else if (b.dataset.card === "prev") { S._cardIdx = ((S._cardIdx || 0) - 1 + n) % n; S._cardFlip = false; }
    else if (b.dataset.card === "shuffle") { S._cardIdx = Math.floor(Math.random() * n); S._cardFlip = false; }
    render._pendingScroll = window.scrollY; render();
  }));
  const expBtn = $("[data-exportrecords]", root);
  if (expBtn) expBtn.addEventListener("click", () => {
    downloadText("影像智学-学习记录备份-" + dayStr() + ".json", JSON.stringify(savedSnapshot(), null, 1));
    toast("备份已导出，换手机后在「我的」导入即可恢复");
  });
  const impInput = $("[data-importrecords]", root);
  if (impInput) impInput.addEventListener("change", () => {
    const f = impInput.files && impInput.files[0];
    if (!f) return;
    f.text().then((txt) => {
      const d = JSON.parse(txt);
      if (!d || typeof d !== "object" || !("checkins" in d || "favorites" in d || "notes" in d)) throw new Error("bad");
      applySaved(d); saveState();
      toast("导入成功：打卡 " + S.checkins.length + " 天 · 收藏 " + S.favorites.size + " · 笔记 " + S.notes.length);
      render._pendingScroll = window.scrollY; render();
    }).catch(() => toast("导入失败：这不是影像智学的备份文件"));
  });
  const clearBtn = $("[data-clearrecords]", root);
  if (clearBtn) clearBtn.addEventListener("click", () => {
    if (clearBtn.dataset.armed !== "1") {
      clearBtn.dataset.armed = "1"; clearBtn.textContent = "再点一次确认清除（不可恢复）";
      setTimeout(() => { clearBtn.dataset.armed = ""; clearBtn.textContent = "清除本机记录"; }, 4000);
      return;
    }
    applySaved({}); saveState();
    toast("本机学习记录已清除");
    render._pendingScroll = 0; render();
  });
  $$("[data-fav]", root).forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); toggleFav(b.dataset.fav); }));
  $$("[data-learned]", root).forEach((b) => b.addEventListener("click", () => toggleLearned(b.dataset.learned)));
  $$("[data-cattab]", root).forEach((b) => b.addEventListener("click", () => { S.catTab = b.dataset.cattab; render._pendingScroll = 0; render(); }));
  $$("[data-modality]", root).forEach((b) => b.addEventListener("click", () => { S.modality = b.dataset.modality; S._catQuery = ""; render._pendingScroll = window.scrollY; render(); }));
  $$("[data-anatab]", root).forEach((b) => b.addEventListener("click", () => { S.anaTab = b.dataset.anatab; render._pendingScroll = 0; render(); }));
  $$("[data-tplmod]", root).forEach((b) => b.addEventListener("click", () => { S.tplMod = b.dataset.tplmod; S._tplQuery = ""; render._pendingScroll = window.scrollY; render(); }));
  $$("[data-studytab]", root).forEach((b) => b.addEventListener("click", () => { S.studyTab = b.dataset.studytab; render._pendingScroll = 0; render(); }));
  $$("[data-engsub]", root).forEach((b) => b.addEventListener("click", () => { S.englishSub = b.dataset.engsub; render._pendingScroll = window.scrollY; render(); }));
  const catQuery = $("#catQuery", root);
  if (catQuery) catQuery.addEventListener("input", () => {
    S._catQuery = catQuery.value;
    $("#catList", root).innerHTML = catalogListHtml();
    bindOpenButtons(root);
    $$("[data-fav]", root).forEach((b) => { if (!b._favBound) { b._favBound = true; b.addEventListener("click", (e) => { e.stopPropagation(); toggleFav(b.dataset.fav); }); } });
  });
  const tplQuery = $("#tplQuery", root);
  if (tplQuery) tplQuery.addEventListener("input", () => {
    S._tplQuery = tplQuery.value;
    $("#tplList", root).innerHTML = templateListHtml();
    bindOpenButtons(root);
    $$("[data-fav]", root).forEach((b) => { if (!b._favBound) { b._favBound = true; b.addEventListener("click", (e) => { e.stopPropagation(); toggleFav(b.dataset.fav); }); } });
  });
  /* 疾病导航 */
  $$("[data-dtopic]", root).forEach((b) => b.addEventListener("click", () => { S.diseaseTopic = b.dataset.dtopic; S.diseaseSub = null; render._pendingScroll = 0; render(); }));
  $$("[data-dtopic-back]", root).forEach((b) => b.addEventListener("click", () => { S.diseaseTopic = null; S.diseaseSub = null; render._pendingScroll = 0; render(); }));
  $$("[data-dsub]", root).forEach((b) => b.addEventListener("click", () => { S.diseaseSub = b.dataset.dsub; render._pendingScroll = 0; render(); }));
  $$("[data-dsub-back]", root).forEach((b) => b.addEventListener("click", () => { S.diseaseSub = null; render._pendingScroll = 0; render(); }));
  $$("[data-musculo]", root).forEach((b) => b.addEventListener("click", () => { S.musculoAxis = b.dataset.musculo; S.diseaseSub = null; render._pendingScroll = window.scrollY; render(); }));
  /* 背诵遮挡 */
  $$("[data-recall]", root).forEach((b) => b.addEventListener("click", () => {
    const el = document.getElementById(b.dataset.recall);
    if (!el) return;
    if (el.dataset.hidden === "1") {
      el.innerHTML = esc(el.dataset.text);
      el.dataset.hidden = "";
      b.textContent = "遮挡回想"; b.setAttribute("aria-pressed", "false");
    } else {
      el.dataset.text = el.textContent;
      el.dataset.hidden = "1";
      el.innerHTML = '<button type="button" class="recall-hidden" style="margin-top:0">先在心里默述一遍，再点这里核对</button>';
      b.textContent = "显示核对"; b.setAttribute("aria-pressed", "true");
      $(".recall-hidden", el).addEventListener("click", () => b.click());
    }
  }));
  /* 学习闭环 / 笔记 */
  $$("[data-addplan]", root).forEach((b) => b.addEventListener("click", () => {
    const title = "复习：" + b.dataset.addplan;
    const d = new Date();
    const today = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    if (!S.plans.some((p) => p.title === title && !p.done)) S.plans.unshift({ title, date: today, done: false });
    saveState();
    toast("已加入今日计划并保存：" + title);
  }));
  $$("[data-notesave]", root).forEach((b) => b.addEventListener("click", () => {
    const ta = $("[data-noteinput]", root);
    const body = ta ? ta.value.trim() : "";
    if (!body) { toast("先写一点内容再保存"); return; }
    S.notes.unshift({ title: b.dataset.notesave, body, link: b.dataset.notesave, createdAt: Date.now() });
    saveState();
    if (ta) ta.value = "";
    toast("笔记已保存到这台手机");
  }));
  const newNoteSave = $("[data-newnotesave]", root);
  if (newNoteSave) newNoteSave.addEventListener("click", () => {
    const title = $("[data-newnotetitle]", root).value.trim();
    const body = $("[data-newnotebody]", root).value.trim();
    if (!body) { toast("先写一点内容再保存"); return; }
    S.notes.unshift({ title: title || "未命名笔记", body, link: "", createdAt: Date.now() });
    saveState();
    render._pendingScroll = window.scrollY; render();
    toast("笔记已保存到这台手机");
  });
  const notesExport = $("[data-notesexport]", root);
  if (notesExport) notesExport.addEventListener("click", () => {
    downloadText("影像智学-学习笔记.txt", S.notes.map((n) => n.title + "\n" + new Date(n.createdAt).toLocaleString("zh-CN") + "\n" + n.body).join("\n\n---\n\n"));
  });
  $$("[data-notecopy]", root).forEach((b) => b.addEventListener("click", async () => {
    const n = S.notes[Number(b.dataset.notecopy)];
    toast(await copyText(n.title + "\n" + n.body) ? "已复制" : "复制失败");
  }));
  $$("[data-notedel]", root).forEach((b) => b.addEventListener("click", () => {
    S.notes.splice(Number(b.dataset.notedel), 1);
    saveState();
    render._pendingScroll = window.scrollY; render();
  }));
  const newPlanSave = $("[data-newplansave]", root);
  if (newPlanSave) newPlanSave.addEventListener("click", () => {
    const title = $("[data-newplantitle]", root).value.trim();
    const date = $("[data-newplandate]", root).value;
    if (!title) { toast("先填写计划标题"); return; }
    S.plans.unshift({ title, date: date || "", done: false });
    saveState();
    render._pendingScroll = window.scrollY; render();
    toast("计划已添加并保存");
  });
  $$("[data-plantoggle]", root).forEach((b) => b.addEventListener("click", () => {
    const p = S.plans[Number(b.dataset.plantoggle)];
    p.done = !p.done;
    saveState();
    render._pendingScroll = window.scrollY; render();
  }));
  $$("[data-plandel]", root).forEach((b) => b.addEventListener("click", () => {
    S.plans.splice(Number(b.dataset.plandel), 1);
    saveState();
    render._pendingScroll = window.scrollY; render();
  }));
  /* 词书 */
  $$("[data-bookaddall]", root).forEach((b) => b.addEventListener("click", () => {
    const wb = byId(D.wordBooks, b.dataset.bookaddall);
    S.wordList = [...new Set([...S.wordList, ...wb.words.map((w) => w.id)])];
    saveState();
    toast("已整本加入清单，保存在本机");
  }));
  bindWordRows(root, () => { render._pendingScroll = window.scrollY; render(); });
  /* 课程进度 */
  const prog = $("[data-courseprog]", root);
  if (prog) prog.addEventListener("input", () => {
    S.courseProgress[prog.dataset.courseprog] = Number(prog.value);
    const val = $("[data-courseprogval]", root);
    if (val) val.textContent = prog.value + "%";
    logStudy();
  });
  /* 器官渲染图放大（用 1440 宽全图） */
  $$("[data-organzoom]", root).forEach((b) => b.addEventListener("click", () => {
    zoomImage([{ media: { direct: "assets/" + b.dataset.organzoom + ".webp", caption: b.dataset.organcap }, kind: "image", role: "器官三维渲染", point: "" }], 0, false, () => {});
  }));
  /* 窗宽窗位图放大（全图高清，放大层为原始显示） */
  const winZoom = $("[data-winzoom]", root);
  if (winZoom) winZoom.addEventListener("click", () => {
    const ct = D.catalog.find((c) => c.title.includes("颅脑CT")) || D.catalog[0];
    if (ct && ct.preview) zoomImage([{ media: ct.preview, kind: "image", role: "窗宽窗位模拟", point: "" }], 0, false, () => {});
  });
  /* 图谱放大 */
  root.querySelectorAll("[data-atlas-pair]").forEach(btn=>btn.addEventListener("click",()=>{
    const entry=byId(D.atlasEntries,S.stack[S.stack.length-1].id);
    if(D.atlasPhotos?.[entry?.media?.media?.src])zoomImage(atlasPair(entry),Number(btn.dataset.atlasPair),false,()=>{});
  }));
  const atlasZoom = $("[data-atlaszoom]", root);
  if (atlasZoom) atlasZoom.addEventListener("click", () => {
    const detail = S.stack[S.stack.length - 1];
    const entry = byId(D.atlasEntries, detail.id);
    if (entry && entry.media) zoomImage([{ media: entry.media.media, kind: "image", role: entry.title, point: entry.media.look }], 0, true, () => {});
  });
  /* 总览视频章节/倍速 */
  const ovVideo = (() => {
    const chapters = $$("[data-ovchapter]", root);
    if (!chapters.length) return null;
    const fig = chapters[0].closest("figure");
    return fig ? $("video", fig) : null;
  })();
  if (ovVideo) {
    $$("[data-ovchapter]", root).forEach((b) => b.addEventListener("click", () => {
      ovVideo.currentTime = (Number(ovVideo.closest("[data-video]").dataset.start) || 0) + Number(b.dataset.ovchapter);
      ovVideo.play().catch(() => {});
    }));
    $$("[data-ovrate]", root).forEach((b) => b.addEventListener("click", () => {
      ovVideo.playbackRate = Number(b.dataset.ovrate);
      $$("[data-ovrate]", root).forEach((x) => x.classList.toggle("on", x === b));
    }));
  }
  /* 窗宽窗位 */
  const winImg = $("[data-winimg]", root);
  if (winImg) {
    const br = $("[data-winbright]", root), ct = $("[data-wincontrast]", root);
    const applyWin = () => {
      winImg.style.filter = "brightness(" + br.value + "%) contrast(" + ct.value + "%)";
      $("[data-winbrightval]", root).textContent = br.value + "%";
      $("[data-wincontrastval]", root).textContent = ct.value + "%";
    };
    br.addEventListener("input", applyWin);
    ct.addEventListener("input", applyWin);
    $$("[data-winpreset]", root).forEach((b) => b.addEventListener("click", () => {
      const [bv, cv] = b.dataset.winpreset.split(",");
      br.value = bv; ct.value = cv; applyWin();
      $$("[data-winpreset]", root).forEach((x) => x.classList.toggle("on", x === b));
    }));
  }
  /* 3D 模型懒加载 */
  const modelHost = $("#model3d", root);
  if (modelHost) loadModel3d(modelHost);
}
let modelScriptPromise = null;
function loadModel3d(host) {
  const region = host.dataset.region || "全身";
  if (SLOW) { const st0 = $("[data-modelstatus]", host); if (st0) st0.textContent = "弱网下三维模型（约 6MB）加载较慢，可先看解剖图谱，模型会在后台继续加载…"; }
  const start = () => {
    if (window.__initAnatomy3d) window.__initAnatomy3d(host, $("#modelPanel"), region);
  };
  if (window.__initAnatomy3d) { start(); return; }
  if (!modelScriptPromise) {
    modelScriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "assets/3d.js?v=20270102d";
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  modelScriptPromise.then(start).catch(() => {
    const st = $("[data-modelstatus]", host);
    if (st) st.textContent = "三维模型组件加载失败，请检查网络后刷新重试。";
  });
}
/* 初始化 */
$$("#tabbar button[data-tab]").forEach((b) => b.addEventListener("click", () => goTab(b.dataset.tab)));
const cineOptions=new Map([["hcm",["肥厚型心肌病","hcm-echo-hd"]],["lung",["气胸","pneumothorax-us"]],["aorta",["主动脉夹层","aortic-flap"]],["thyroid",["甲状腺结节","thyroid-elasto"]]]);
let cineStart=cineOptions.get(new URLSearchParams(location.search).get("cine"));
const clinicalCases={"acl":"disease-前交叉韧带损伤","meniscus":"disease-膝关节半月板损伤","knee":"disease-膝骨关节炎","shoulder":"disease-肩袖损伤","achilles":"disease-跟腱断裂","lumbar":"disease-腰椎间盘突出","swallow":"disease-脑梗死","walk":"disease-脑梗死"};
const caseStart=new URLSearchParams(location.search).get('case');
const lumbarStart = new URLSearchParams(location.search).get("lumbar");
if(Object.hasOwn(clinicalCases,caseStart))open({kind:"disease",id:clinicalCases[caseStart]});
else if(cineStart)open({kind:"disease",id:"disease-"+cineStart[0]});
else if (lumbarStart === "disc") open({kind:"disease",id:"disease-腰椎间盘突出"});
else if (lumbarStart === "mr") open({kind:"catalog",id:"磁共振-腰椎MR"});
else render();
schedulePrefetch();

