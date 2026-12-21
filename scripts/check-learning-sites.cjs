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
