// Run from repository root with Node.js. No external requests or packages.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = path => fs.readFileSync(path, 'utf8');
function checkIds(items, label) {
  assert(items.length && items.every(i => i.id), label + ': empty or missing ID');
  assert.equal(new Set(items.map(i => i.id)).size, items.length, label + ': duplicate ID');
  console.log(label, items.length);
}
function data(key) {
  const scope = {window:{}};
  vm.runInNewContext(read('yingxiang/assets/data/' + key + '.js'), scope, {timeout:5000});
  const items = scope.window.__YXD[key][key];
  checkIds(items, key);
  return items;
}
const diseases = data('diseases'), catalog = data('catalog');
for (const q of data('quiz')) {
  assert(q.stem && q.explain && q.options.length >= 2, q.id);
  assert(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, q.id);
  assert.equal(new Set(q.options.map(x=>x.trim())).size, q.options.length, q.id);
}
const app = read('yingxiang/assets/app.js');
new vm.Script(app);
assert(diseases.some(d=>d.id==='disease-腰椎间盘突出' && d.standardStatus==='applicable'));
assert(catalog.some(c=>c.id==='磁共振-腰椎MR'));
const html = read('kangfu/index.html');
const scripts = html.split('<script>').slice(1).map(s=>s.split('</script>')[0]);
scripts.forEach(s=>new vm.Script(s));
const source = scripts.find(s=>s.includes('function computeScale('));
const box = {addEventListener(){}};
const ctx = {navigator:{},window:box,document:{getElementById:()=>box,addEventListener(){},querySelectorAll:()=>[]},
  location:{hash:''},localStorage:{getItem(){return null}},setTimeout(){}};
vm.runInNewContext(source.split('window.addEventListener("hashchange"')[0], ctx, {timeout:5000});
checkIds(ctx.DATA.entries, 'articles');
for (const e of ctx.DATA.entries) assert(ctx.DATA.evidence[e.id]?.link?.startsWith('https://'), e.id);
for (const id of ['lu01','lu02','lu03']) assert(ctx.DATA.entries.some(e=>e.id===id && e.caution.includes('排尿困难')), id);
const scales = JSON.parse(read('kangfu/assets/scales.json'));
checkIds(scales, 'assessments');
assert.deepEqual(scales.map(s=>s.id).sort(), Array.from(ctx.SCALES,s=>s.id).sort());
for (const s of scales) {
  assert.equal(ctx.computeScale(s,(s.items||[]).map(()=>null),{},null).total, null, s.id);
  if (s.fields) assert.equal(new Set(s.fields.map(f=>f.key)).size,s.fields.length,s.id);
  (s.bands||[]).forEach(([limit],i)=>assert(!i || limit>s.bands[i-1][0],s.id));
}
const get = id=>scales.find(s=>s.id===id);
assert.equal(ctx.displayValue('mas',1.5),'1+');
assert.match(ctx.interpretScale(get('tug'),12),/达到/);
assert.doesNotMatch(ctx.interpretScale(get('tug'),11.9),/达到/);
const fields = {supSbp:'120',supDbp:'80',standSbp1:'105',standDbp1:'76',standSbp3:'115',standDbp3:'70'};
const bp = ()=>ctx.computeScale(get('orthostatic'),[],fields,null);
assert.match(bp().interpretation,/达到筛查界值/);
fields.standDbp3='75';
assert.doesNotMatch(bp().interpretation,/达到筛查界值/);
fields.standSbp1='100';
assert.match(bp().interpretation,/达到筛查界值/);
console.log('Structural and regression checks passed. Clinical content requires separate review.');

const media = [...catalog,...diseases].flatMap(d=>d.gallery);
for(const {media:m,kind} of media) {
  assert(m.src && m.caption && m.page && m.license, m.src);
  if(kind==='video')assert(m.poster, m.src);
}
for(const [id,entry] of Object.entries(ctx.DATA.entryMedia)){
  for (const key of entry.keys)assert(ctx.DATA.MEDIA[key]?.src, id+' / '+key);
}
for(const [key,m] of Object.entries(ctx.DATA.MEDIA))if(m.kind==='video'){
  assert(Object.values(ctx.DATA.entryMedia).some(e=>e.keys.includes(key)),'Unlinked video '+key);
}
console.log('Media references:',media.length,Object.keys(ctx.DATA.MEDIA).length);
const funcs = names => names.map(name=>{
  const start=app.indexOf('function '+name+'(');
  assert(start>=0,name);
  return app.slice(start,app.indexOf('\n}',start)+2);
}).join('\n');
new vm.Script(read('yingxiang/sw.js'));
const manifest=JSON.parse(read('yingxiang/assets-manifest.json'));
const mapScope={window:{}};
vm.runInNewContext(read('yingxiang/assets/sprite-map.js'),mapScope,{timeout:2000});
const index=mapScope.window.__SPRITE__;
const originals=index.f.split(';');
const names=index.s.split('|');
assert.equal(names.length,originals.length);
assert.equal(names.length,index.t.split(';').length);
names.forEach((name,j)=>{
  const id=originals[j].split(',')[0].padStart(3,'0');
  for(const path of ['thumb/'+name+'.webp','sprite/f'+id+'.webp']){
    assert(manifest[path]?.size>0 && manifest[path].files.length, path);
  }
});
console.log('Manifest pairs:',names.length);
const geometry=funcs(['fitFrame','sourcePoint','gallerySwipe']);
const fns={};vm.runInNewContext(geometry,fns);
assert(fns.gallerySwipe(-65,10));
assert(!fns.gallerySwipe(80,105));
assert(!fns.gallerySwipe(25,0));
for(const [w,h] of [[320,580],[844,260],[1440,800]])for(const angle of [0,90,180,270]){
  const frame=fns.fitFrame(w,h,1200,610,angle);
  assert(frame.screenW<=w+.001&&frame.screenH<=h+.001);
  const t=angle*Math.PI/180;
  const a=frame.width*.25, b=-frame.height*.32;
  const p=fns.sourcePoint(2*(a*Math.cos(t)-b*Math.sin(t)),2*(b*Math.cos(t)+a*Math.sin(t)),angle,2,frame);
  assert(Math.abs(p.x-75)<.001&&Math.abs(p.y-18)<.001);
  assert.equal(fns.sourcePoint(w*2,h*2,angle,1,frame),null);
}
if(process.env.CHECK_VIEWER){
  const {execFileSync}=require('node:child_process');
  const styles=read('yingxiang/index.html').match(/<style>[\s\S]*?<\/style>/g).join('\n');
  const js=geometry+'\n'+funcs(['rotationBar','bindTurns','atlZoom','zoomNativeSize','zoomImage','videoHtml','enlargeVideo','bindDicom']);
  new vm.Script(js);
  function smoke(){
    const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
    const esc=String,vidSeg=()=>[0,0,10],vidUrl=()=>'',toast=()=>{};
    const rect=s=>$(s).getBoundingClientRect();
    function check(ok,msg){if(!ok)throw Error(msg)}
    function fits(a,b){
      const r=rect(a),p=rect(b);
      check(r.width>10&&r.height>10&&r.left>=p.left-1&&r.right<=p.right+1&&r.top>=p.top-1&&r.bottom<=p.bottom+1,a+' overflows '+b);
    }
    async function test(){
      const c=document.createElement('canvas');c.width=720;c.height=400;
      const src=c.toDataURL();
      zoomImage([{media:{direct:src,caption:'test'},kind:'image'}],0,false,()=>{});
      if(!$('.zpan img').naturalWidth)await new Promise((ok,fail)=>{ $('.zpan img').onload=ok;$('.zpan img').onerror=fail; });
      for(const delta of [90,90,-90]){
        $('[data-turn="'+delta+'"]').click();fits('.zpan','.obody');fits('[data-close]','.overlay')
      }
      $('[data-zin]').click();$('[data-fit]').click();fits('.zpan','.obody');
      $('[data-zreset]').click();check($('[data-angle]').textContent==='0°','reset');$('[data-close]').click();
      const host=$('#app');host.innerHTML=videoHtml({src:'x',caption:'test'});
      enlargeVideo($('.vwrap'));$('[data-turn="90"]').click();
      fits('video','.vwrap>div');fits('.vbar','.overlay');fits('[data-close]','.overlay');$('[data-close]').click();
      host.innerHTML='<input type=file data-dicominput><div data-dicomarea></div>';
      bindDicom(host);
      const png=Uint8Array.from(atob(src.split(',')[1]),c=>c.charCodeAt(0));
      const dt=new DataTransfer();dt.items.add(new File([png],'test.png',{type:'image/png'}));
      const input=$('input');input.files=dt.files;
      const ready=new Promise((ok,fail)=>{
        const observer=new MutationObserver(()=>{
          const img=$('.viewstage img');if(!img)return;
          observer.disconnect();
          if(img.naturalWidth)ok();
          else{img.onload=ok;img.onerror=()=>fail(Error('Preview failed to load'))}
        });
        observer.observe(host,{childList:true,subtree:true});
      });
      input.dispatchEvent(new Event('change'));
      await ready;
      $('[data-turn="90"]').click();fits('.inner img','.viewstage');
      $('[data-viewmode=mark]').click();
      const r=rect('.inner img'),x=r.left+r.width*.2,y=r.top+r.height*.7;
      $('.viewstage').dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:y}));
      const pin=rect('.markpin');check(Math.abs(pin.left+pin.width/2-x)<2&&Math.abs(pin.top+pin.height/2-y)<2,'pin offset');
      $('[data-viewreset]').click();check($('.markpin'),'lost annotation');
    }
    test().then(()=>document.body.textContent='VIEWER_OK').catch(e=>document.body.textContent='FAIL '+e.stack);
  }
  const source=smoke.toString().replace('async function test()',()=>js+'\nasync function test()');
  new vm.Script('('+source+')()');
  const file=require('node:path').resolve('viewer-smoke.html');
  fs.writeFileSync(file,'<!doctype html><meta charset=utf-8>'+styles+'<body><div id="app"></div><script>('+source+')()</script>');
  try{
    for (const size of ['360,780','844,390','1280,850']){
      const dom=execFileSync('google-chrome',['--headless','--disable-gpu','--window-size='+size,'--virtual-time-budget=6000','--dump-dom','file://'+file],{encoding:'utf8',timeout:24000,stdio:['ignore','pipe','pipe']});
      assert(/<body[^>]*>VIEWER_OK<\/body>/.test(dom),size+': '+dom.split(/<body[^>]*>/).pop().slice(0,680));
      console.log('Viewer passed',size);
    }
  }finally{fs.unlinkSync(file)}
}

if(process.env.CHECK_VIEWER){
  const {execFileSync}=require('node:child_process');
  const page=require('node:path').resolve('rehab-smoke.html');
  function rehabSmoke(){
    const assertOK=(v,msg)=>{if(!v)throw Error(msg)};
    const get=s=>document.querySelector(s);
    const host=get('#app');
    let requests=0;
    window.fetch=async url=>{
      if(String(url).includes('.mp4.b64'))requests++;
      return new Response('AAAA');
    };
    HTMLMediaElement.prototype.play=async function(){};
    const show=id=>{
      host.innerHTML=mediaHTML(byId[id]);bindArticle(byId[id]);
    };
    async function run(){
      NET.slow=true;
      show('ex18');
      await Promise.resolve();
      get('.vidmute').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
      get('.vidmute').click();
      get('.vidrate').click();assertOK(get('video').playbackRate===0.75,'Slow replay unavailable');
      get('.vidback').click();
      assertOK(!requests,'Mute triggered video download');
      get('.vidplay').click();
      await new Promise(ok=>setTimeout(ok,30));
      assertOK(requests===1,'Play did not start exactly one download: '+requests);
      show('lu02');
      get('[data-fullbtn]').click();
      const photo=get('[data-zoomimg]');
      assertOK(photo && photo.tabIndex===0,'Missing accessible photo');
      photo.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
      assertOK(get('.lb'),'Cannot open enlarged image');
    }
    run().then(()=>document.body.textContent='REHAB_OK').catch(e=>document.body.textContent='FAIL '+e.stack);
  }
  const out=html.replace(/<script>\s*window\.addEventListener\("hashchange".*?<\/script>/s,'')
    .replace('window.addEventListener("hashchange",function(){render(true)});\nrender(true);',()=> '('+rehabSmoke.toString()+')();');
  assert(out.includes('REHAB_OK'));
  try{
    fs.writeFileSync(page,out);
    const dom=execFileSync('google-chrome',['--headless','--disable-gpu','--window-size=390,800','--virtual-time-budget=3000','--dump-dom','file://'+page],{encoding:'utf8',timeout:20000,maxBuffer:6000000,stdio:['ignore','pipe','pipe']});
    assert(/<body[^>]*>REHAB_OK<\/body>/.test(dom),dom.split(/<body[^>]*>/).pop().slice(0,340));
    console.log('Rehab controls passed');
  }finally{fs.unlinkSync(page)}
}

const casePage=read('study-proof.js');
const series=JSON.parse(casePage.split('const all=')[1].split(';\nif(typeof document')[0]);
for(const src of [app,html]){
 assert(src.includes('data-practice=""'));
 assert(!src.includes('../cases/'));
}
assert(!html.includes('../yingxiang/')&&!app.includes('../kangfu/'));
assert([html,app].every(src=>src.includes('href="./media/')&&!src.includes('href="../media/')));
checkIds(series,'clinical cases');
for(const c of series){
  assert(ctx.DATA.entries.some(e=>e.id===c.article),c.id);
  assert(diseases.some(d=>d.name===c.name&&d.gallery.some(g=>g.media.src.includes('/'+c.src+'.'))),c.id);
  assert(manifest['full/'+c.src+'.webp']?.files.includes('full/'+c.src+'.webp.b64'),c.id);
  assert(c.options.length===3&&c.options[c.key]&&c.why&&c.next&&c.url.startsWith('https://'),c.id);
  assert(app.includes(JSON.stringify(c.id)+':'+JSON.stringify('disease-'+c.name)),c.id);
  assert(html.includes(JSON.stringify(c.article)+':'+JSON.stringify(c.id)),c.id);
}
if(process.env.CHECK_VIEWER){
 const file=require('node:path').resolve('case-test.html');
 const smoke=()=>{
  const home=document.querySelector('[data-practice]');
  home.click();
  if(!sheet.open||root.querySelectorAll('.box').length!==8)throw Error('case directory');
  const original=location.href;
  for(const c of all){
   root.querySelector('[data-to="'+c.id+'"]').click();
   const related=root.querySelector('.foot a').getAttribute('href');
   if(related!==(rehab?'#/article/'+c.article:'./?case='+c.id))throw Error('cross-site link');
   const bs=root.querySelectorAll('.choices button');
   bs[(c.key+1)%3].click();
   if(!root.querySelector('.wrong'))throw Error(c.id);
   bs[c.key].click();
   if(!root.querySelector('.right')||!root.querySelector('.result a'))throw Error(c.id);
   root.querySelector('nav button').click();
  }
  if(location.href!==original||!root.textContent.includes('已练 8 / 8'))throw Error('progress or navigation');
  if(answerKey!=='clinical-cases-v2.'+(rehab?'kangfu':'yingxiang'))throw Error('answer scope');
  if(localStorage.getItem('clinical-cases-v1')!=='{}'||localStorage.getItem('clinical-cases-v2.'+(rehab?'yingxiang':'kangfu'))!==null)throw Error('shared data');
  shadow.getElementById('exit').click();
  if(sheet.open)throw Error('cannot exit');
  document.body.textContent='CASES_OK';
 };
 try{
   for(const site of ['kangfu','yingxiang']){
   const code=casePage.replace("location.pathname.includes('/kangfu/')",String(site==='kangfu')).replace("photo(c,root.querySelector('.photo'));",'').replace('const legacy=new URL',()=> '('+smoke.toString()+')();const legacy=new URL');
   fs.writeFileSync(file,'<!doctype html><meta charset="utf-8"><body><button data-practice="">案例分析</button><script>localStorage.clear();localStorage.setItem("clinical-cases-v1","{}");'+code+'</script></body>');
   const dom=require('node:child_process').execFileSync('google-chrome',['--headless','--disable-gpu','--window-size=390,800','--dump-dom','file://'+file],{encoding:'utf8',timeout:24000,stdio:['ignore','pipe','pipe']});
   assert(dom.includes('<body>CASES_OK</body>'),'case interaction '+site);
   console.log('Independent cases passed',site);
   }
 }finally{fs.unlinkSync(file)}
}

/* Check actual payloads as well as the manifest. */
const proof={window:{}};
vm.runInNewContext(read('study-proof.js'),proof,{timeout:2000});
for(const c of series){
 const rendered=proof.window.studyProof(c.article);
 assert((rendered.match(/href="https:\/\//g)||[]).length>=2,c.id+' sources');
 assert(rendered.includes(c.url),c.id+' primary citation');
}
const problems=[];
function mediaCheck(file,bytes,size){
 if(!bytes.length||size&&size!==bytes.length)problems.push(file+' length');
 if(file.endsWith('.mp4')){
  if(bytes.toString('ascii',4,8)!=='ftyp'||!bytes.includes('moov')||!bytes.includes('mdat'))problems.push(file+' MP4');
 }else if(file.endsWith('.webp')){
  if(bytes.toString('ascii',8,12)!=='WEBP'||bytes.readUInt32LE(4)+8!==bytes.length)problems.push(file+' WebP');
 }else if(/\.jpe?g$/i.test(file)&&bytes.readUInt16BE(0)!==0xffd8)problems.push(file+' JPEG');
}
const files=new Set();
for(const m of Object.values(ctx.DATA.MEDIA))for(const file of [m.src,m.poster].filter(Boolean))files.add(file);
// Match fetchB64: join the declared parts in numeric order before decoding.
const parts=JSON.parse(html.match(/\bvar\s+PARTS\s*=\s*(\{[^;]*\})\s*;/)[1]);
function rehabPayload(file,load=read){
 const path='kangfu/assets/'+file+'.b64.txt';
 const split=Object.hasOwn(parts,file);
 const count=split?parts[file]:1;
 assert(Number.isSafeInteger(count)&&count>0,path+' invalid PARTS count');
 let encoded='';
 for(let i=1;i<=count;i++){
  const name=split?path+'.p'+i:path;
  const chunk=load(name).replace(/\s/g,'');
  assert(chunk.length&&!/[^A-Za-z0-9+/=]/.test(chunk),name+' empty or invalid');
  encoded+=chunk;
 }
 const bytes=Buffer.from(encoded,'base64');
 assert(bytes.toString('base64')===encoded,path+' malformed base64');
 // Pin the complete FES payload so a duplicated or damaged tail cannot pass MP4 marker checks.
 if(file==='videos/fes-upper-limb.mp4'){
  assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),
   '6d73b8c759aa2d8ea551b8705c7bd7f4d9565f4cb827cb910a5ca933384d5512',path+' content changed; verify replacement');
 }
 return bytes;
}
for(const file of files){
 try{mediaCheck(file,rehabPayload(file))}
 catch(e){problems.push(file+' '+e.message)}
}
let verified=0;
for(const [file,meta] of Object.entries(manifest)){
 if(!/^(vid|img|full|thumb|sprite)\//.test(file))continue;
 const paths=meta.files.map(f=>'yingxiang/assets/'+f);
 if(!paths.every(p=>fs.existsSync(p))){problems.push(file);continue}
 mediaCheck(file,Buffer.from(paths.map(read).join(''),'base64'),meta.size);
 verified++;
}
const videoKeys=Array.from(app.matchAll(/stem: "([^"]+)", title: "/g),m=>m[1]);
for(const id of videoKeys)assert(manifest['vid/'+id+'.mp4']&&manifest['img/'+id+'.webp'],id);
console.log('Media payloads:',files.size,verified,'video cards:',videoKeys.length);
assert.deepEqual(problems,[]);

const supplement=read('media/index.html').split('<script>')[1].split('</script>')[0];
new vm.Script(supplement);
const sections=JSON.parse(supplement.split('const topics=')[1].split(';\nconst $=')[0]);
const ids=new Set(sections.map(g=>g.id)), urls=new Set();
assert.equal(ids.size,sections.length);
for(const group of sections){
 assert(group.refs.length&&group.refs.every(r=>r[1].startsWith('https://')),group.id);
 for(const m of group.media){
  assert(m.t&&m.h&&m.a&&m.dim&&m.mb&&m.lic.startsWith('CC BY'),m.url);
  assert(m.url.startsWith('https://upload.wikimedia.org/wikipedia/commons/'));
  assert.equal(!!m.len,m.url.endsWith('.webm'));
  assert(!urls.has(m.url),m.url);
  urls.add(m.url);
 }
}
for(const key of [...series.map(c=>c.article),...diseases.map(d=>d.name)]){
 const href=proof.window.studyProof(key).match(/media\/#([a-z]+)/);
 if(href)assert(ids.has(href[1]),key);
}
console.log('Supplement metadata checked',sections.length,urls.size);

const alternatives=JSON.parse(supplement.split('const comparisons=')[1].split(';\nconst overlay=')[0]);
for(const [id,items] of Object.entries(alternatives)){
 assert(ids.has(id));
 for(const m of items){
  const meta=manifest['vid/'+m.id+'.mp4'];
  assert.deepEqual(meta.files,m.files);
  assert.equal(meta.size,m.bytes);
  assert(m.a&&m.h&&m.lic.startsWith('CC BY')&&app.includes(m.page));
 }
}
if(process.env.CHECK_VIEWER){
 const file=require('node:path').resolve('media-smoke.html');
 const clip=read('yingxiang/assets/'+alternatives.knee[0].files[0]);
 const setup=`<script>
 window.Image=function(){const im=document.createElement('img');Object.defineProperty(im,'src',{set(){queueMicrotask(()=>im.onerror?.())}});return im};
 window.fetch=async url=>{if(!url.endsWith('/knee-mri-cor.mp4.b64'))throw Error(url);return new Response(${JSON.stringify(clip)})};
 </script>`;
 const check=`<script>
 setTimeout(()=>{
  const fallback=[...document.querySelectorAll('button')].find(b=>b.textContent==='看站内对照');
  fallback.click();
  if(document.querySelectorAll('article').length!==2||document.documentElement.scrollWidth>innerWidth)throw Error('layout');
  document.querySelector('.start').click();
  const vid=document.querySelector('video');
  vid.onloadeddata=()=>{
   if(!vid.videoWidth||!vid.duration)return;
   document.querySelector('article .controls button').click();
   if(vid.playbackRate!==0.5)return;
   document.querySelector('#mode button').click();
   if(!vid.isConnected&&!vid.hasAttribute('src')&&document.querySelector('#mode button').getAttribute('aria-pressed')==='true')document.body.dataset.media='passed';
  };
 },0);
 </script>`;
 async function checkMedia(){
  const profile=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'study-chrome-'));
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  const browser=require('node:child_process').spawn('google-chrome',['--headless','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=390,800','about:blank'],{stdio:'ignore'});
  let ws;
  const timeout=setTimeout(()=>{browser.kill();throw Error('Media browser timeout')},30000);
  try{
   fs.writeFileSync(file,read('media/index.html').replace('<script>',()=>setup+'<script>').replace('</body>',()=>check+'</body>'));
   while(!fs.existsSync(profile+'/DevToolsActivePort'))await delay(100);
   const port=read(profile+'/DevToolsActivePort').split('\n')[0];
   const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
   ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
   await require('node:events').once(ws,'open');
   let id=0;
   function call(method,params){
    return new Promise((resolve,reject)=>{
     const seq=++id;
     ws.onmessage=e=>{const msg=JSON.parse(e.data);if(msg.id===seq)msg.error?reject(Error(msg.error.message)):resolve(msg.result)};
     ws.send(JSON.stringify({id:seq,method,params}));
    });
   }
   await call('Emulation.setDeviceMetricsOverride',{width:390,height:800,deviceScaleFactor:1,mobile:true});
   await call('Page.navigate',{url:require('node:url').pathToFileURL(file).href});
   let state;
   for(let i=0;i<100;i++){
    await delay(120);
    state=(await call('Runtime.evaluate',{expression:`document.body?.dataset.media||document.querySelector('#lesson')?.innerText`})).result.value;
    if(state==='passed')break;
   }
   assert.equal(state,'passed');
   console.log('Media fallback and playback controls passed');
  }finally{
   clearTimeout(timeout);ws?.close();browser.kill();await delay(500);
   fs.rmSync(file,{force:true});fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
  }
 }
 checkMedia().catch(err=>{console.error(err);process.exitCode=1});
}
