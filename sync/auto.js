(() => {
'use strict';
const {course:current,login}=document.currentScript.dataset;
const scope=current||login;
if(!['kangfu','yingxiang','cases'].includes(scope))return;
try{localStorage.removeItem('medlearn.session.v1')}catch{}
const api='https://eginciezywvdsftnbbzv.supabase.co';
const key='sb_publishable_l4twhtWmwnA6xYPx9t16oQ_cqBPH8SH';
const table='/rest/v1/medlearn_progress_v1';
const modules={
 kangfu:['kangfu-local-v1','打卡、条目收藏、量表收藏、已读',['checkins','favEntries','favScales'],'read'],
 yingxiang:['yingxiang-zhixue-v1','打卡、收藏、已学、错题、课程进度',['checkins','favorites','learned','quizWrong'],'courseProgress'],
 cases:['clinical-cases-v1','每题最近一次作答',[],null]
};
function check(ok){if(!ok)throw Error('记录格式异常，已停止操作。')}
function pick(data,m){
 check(data && typeof data==='object' && !Array.isArray(data));
 const [,,lists,map]=modules[m],out={};
 if(!map){
  for(const [k,v] of Object.entries(data)){
   check(/^(acl|meniscus|knee|shoulder|achilles|lumbar|swallow|walk)$/.test(k)&&Number.isInteger(v)&&v>=0&&v<=2);
   out[k]=v;
  }
  return out;
 }
 for(const k of lists){
  const a=data[k]??[];
  check(Array.isArray(a)&&a.every(v=>typeof v==='string'&&v.length<=180&&!/[<>"'&]/.test(v)));
  out[k]=a;
 }
 const obj=data[map]??{};
 check(obj&&typeof obj==='object'&&!Array.isArray(obj));
 out[map]=Object.create(null);
 for(const [k,v] of Object.entries(obj)){
  check(!Object.hasOwn(Object.prototype,k)&&!/[<>"'&]/.test(k)&&Number.isFinite(v)&&v>=0&&(map==='read'||v<=100));
  out[map][k]=v;
 }
 return out;
}
function read(m){
 const raw=localStorage.getItem(modules[m][0]);
 return raw===null?{}:JSON.parse(raw);
}
async function request(path,method='GET',body,token=''){
 const headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 if((path.startsWith(table)||path.startsWith(extraTable))&&method!=='GET')headers.Prefer='return=representation';
 const r=await fetch(api+path,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000),cache:'no-store'});
 const raw=await r.text();
 let data;try{data=raw?JSON.parse(raw):null}catch{throw Error('服务返回异常，请稍后重试。')}
 if(!r.ok){
  if(data?.code==='PGRST205')throw Error('云同步尚未初始化。你仍可正常使用本机学习功能。');
  if(r.status===429)throw Error('请求频繁，请稍后重试。');
  if(r.status===409)throw conflict();
  if(r.status===401&&token){throw expired()}
  if(data?.error_code==='email_not_confirmed')throw Error('请先在邮箱完成验证。');
  if(path.includes('grant_type=refresh_token')&&r.status===400)throw expired();
  if(path==='/auth/v1/verify')throw Error('验证码错误或已失效，请重新获取。');
  if(path==='/auth/v1/otp')throw Error('短信发送失败，请检查号码或改用邮箱登录。');
  if(path.includes('/token'))throw Error('登录失败，请核对邮箱与密码。');
  throw Error('操作未完成，请核对账号或稍后重试。');
 }
 return data;
}
const sessionKey='medlearn.session.v2.'+scope, ownerKey='medlearn.owner.v2.'+scope;
try{
 const previous=localStorage.getItem('medlearn.owner.v1');
 if(previous&&!localStorage.getItem(ownerKey)&&localStorage.getItem('medlearn.base.v1.'+scope))
  localStorage.setItem(ownerKey,previous);
}catch{}
function session(){
 try{return JSON.parse(localStorage.getItem(sessionKey)||'null')}catch{return null}
}
const expired=()=>Object.assign(Error('登录已过期，请重新登录。'),{expired:true});
const conflict=()=>Object.assign(Error('云端已更新，稍后自动重试。'),{retry:true});
const status=detail=>window.dispatchEvent(new CustomEvent(current==='cases'?'casestatus':'medstatus',{detail}));
const names=[scope];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const baseKey=m=>'medlearn.base.v1.'+m;
// Extra data is never uploaded until the owner opts in for this browser and course.
const extraTable='/rest/v1/medlearn_personal_v1';
const caseKey='clinical-cases-v2.'+scope;
const profileKey='medlearn.profile.v1.'+scope;
const groups=scope==='kangfu'?[scope,'kangfu_scales','kangfu_notes']:[scope];
const scales=m=>m==='kangfu_scales';
const remarks=m=>m==='kangfu_notes';
const caption=m=>remarks(m)?'量表备注':scales(m)?'个人量表':'个人资料';
const opt=m=>'medlearn.opt.v1.'+m;
const extraBase=m=>'medlearn.snapshot.v1.'+m;
const enabled=(m,s)=>!!s&&localStorage.getItem(opt(m))===s.id&&(!remarks(m)||localStorage.getItem(opt('kangfu_scales'))===s.id);
function pauseGroup(m){
 localStorage.removeItem(opt(m));
 if(scales(m))localStorage.removeItem(opt('kangfu_notes'));
}
const localJSON=k=>JSON.parse(localStorage.getItem(k)||'{}');
const hasPersonal=()=>Object.keys(localJSON(caseKey)).length||Object.keys(localJSON(profileKey)).length||
 ['notes','plans','records','wordList'].some(k=>read(scope)[k]?.length);
function cleanExtra(m,p){
 check(p&&typeof p==='object'&&!Array.isArray(p));
 const out={};
 const str=(x,n=1000)=>{check(typeof x==='string'&&x.length<=n);return x};
 const arr=x=>{check(Array.isArray(x));return x};
 if(remarks(m)){
  const values=p.remarks??{};
  check(values&&typeof values==='object'&&!Array.isArray(values));
  out.remarks=Object.create(null);
  for(const [id,note] of Object.entries(values)){
   check(id.length>0&&id.length<=1000&&!Object.hasOwn(Object.prototype,id));
   if(note!=='')out.remarks[id]=str(note,200);
  }
  return out;
 }
 if(scales(m)){
  out.records=arr(p.records??[]).map(x=>{
   check(typeof x?.scaleId==='string'&&Number.isFinite(x.total)&&Number.isFinite(x.at));
   return {id:str(x.id),scaleId:str(x.scaleId),name:str(x.name??''),abbr:str(x.abbr??''),total:x.total,
    unit:str(x.unit??''),max:Number.isFinite(x.max)?x.max:null,interp:str(x.interp??'',3000),detail:str(x.detail??'',5000),at:x.at};
  });
  if(out.records.length>500)throw Error('合并后超过 500 条量表记录，请先导出整理。');
  return out;
 }
 out.answers=pick(p.answers??{},'cases');
 out.profile={};
 for(const k of ['nickname','major','grade'])if(p.profile?.[k])out.profile[k]=str(p.profile[k],60);
 if(m==='yingxiang'){
  out.notes=arr(p.notes??[]).map(x=>{
   check(Number.isFinite(x.createdAt));
   return {title:str(x.title,2000),body:str(x.body,1000000),link:str(x.link??'',2000),createdAt:x.createdAt};
  });
  out.plans=arr(p.plans??[]).map(x=>({title:str(x.title,4000),date:str(x.date??''),done:!!x.done}));
  out.wordList=arr(p.wordList??[]).map(x=>str(x,200));
  for(const k of ['wordLevel','wordDue']){
   out[k]=Object.create(null);
   for(const [id,n] of Object.entries(p[k]??{})){
    check(!Object.hasOwn(Object.prototype,id)&&Number.isFinite(n));out[k][id]=n;
   }
  }
 }
 return out;
}
function localExtra(m){
 if(remarks(m)){
  const records=read(scope).records||[];
  return cleanExtra(m,{remarks:Object.fromEntries(records.filter(x=>x.note).map(x=>[x.id,x.note]))});
 }
 return cleanExtra(m,{...read(scope),answers:localJSON(caseKey),profile:localJSON(profileKey)});
}
function mergeExtra(m,base,left,right){
 const result={};
 for(const k of Object.keys(left)){
  const list=Array.isArray(left[k]);
  function index(a){
   if(!list)return new Map(Object.entries(a));
   const map=new Map();
   for(const x of a){
    const key=k==='records'?x.id:k==='plans'?JSON.stringify([x.title,x.date]):JSON.stringify(x);
    let id=key,i=0;
    while(map.has(id))id=key+'#'+(++i);
    map.set(id,x);
   }
   return map;
  }
  const [b,l,r]=[base,left,right].map(o=>index(o[k]));
  const merged=new Map();
  for(const id of new Set([...l.keys(),...r.keys()])){
   const a=b.get(id),x=l.get(id),y=r.get(id);
   const v=same(x,a)?y:same(y,a)||same(x,y)?x:x??y;
   if(v!==undefined)merged.set(id,v);
  }
  result[k]=list?[...merged.values()]:Object.fromEntries(merged);
  if(k==='records')result[k].sort((a,b)=>a.at-b.at);
  if(k==='notes')result[k].sort((a,b)=>b.createdAt-a.createdAt);
 }
 return cleanExtra(m,result);
}
function writeExtra(m,p){
 const store=read(scope),{answers,profile,...fields}=p;
 if(remarks(m)){
  fields.records=(store.records||[]).map(x=>({...x,note:fields.remarks[x.id]??''}));
  delete fields.remarks;
 }
 if(scales(m)){
  const notes=new Map((store.records||[]).map(x=>[x.id,x.note]));
  fields.records=fields.records.map(x=>({...x,note:notes.get(x.id)||''}));
 }
 const write=(key,data)=>{
  const oldValue=localStorage.getItem(key),newValue=JSON.stringify(data);
  if(oldValue===newValue)return;
  localStorage.setItem(key,newValue);
  window.dispatchEvent(new StorageEvent('storage',{key,newValue,oldValue}));
 };
 if(Object.keys(fields).length)write(modules[scope][0],{...store,v:1,...fields});
 if(!scales(m)&&!remarks(m)){write(caseKey,answers);write(profileKey,profile)}
}
async function extraSync(m,s){
 const verify=()=>{ensure(s);if(!enabled(m,s)||localStorage.getItem(ownerKey)!==s.id)throw conflict()};
 verify();
 const path=extraTable+'?module=eq.'+m;
 const rows=await request(path+'&select=revision,payload','GET',undefined,s.access_token);
 verify();check(Array.isArray(rows)&&rows.length<=1);
 const row=rows[0],saved=localJSON(extraBase(m));
 if(saved.id&&saved.id!==s.id)throw Error('账号不匹配，已暂停个人同步。');
 if(!row&&saved.revision){
  pauseGroup(m);localStorage.removeItem(extraBase(m));
  throw Error('云端'+caption(m)+'已移除，已暂停。需要重新备份时请手动开启。');
 }
 const local=localExtra(m),remote=cleanExtra(m,row?.payload??{});
 let revision=row?.revision;
 if(row)check(/^[a-f0-9-]{36}$/.test(revision));
 const payload=mergeExtra(m,cleanExtra(m,saved.payload??{}),local,remote);
 if(remarks(m)){
  const ids=new Set((read(scope).records||[]).map(x=>x.id));
  for(const id of Object.keys(payload.remarks)){
   if(!ids.has(id)){
    if(!Object.hasOwn(saved.payload?.remarks||{},id))throw Error('有备注尚未匹配到量表，请稍后重试。');
    delete payload.remarks[id];
   }
  }
 }
 if(!same(remote,payload)){
  if(new Blob([JSON.stringify(payload)]).size>2000000)throw Error(caption(m)+'超过 2 MB，请先导出整理。');
  const updated=await request(row?path+'&revision=eq.'+revision:extraTable,row?'PATCH':'POST',row?{payload}:{module:m,payload},s.access_token);
  verify();if(updated?.length!==1)throw conflict();
  revision=updated[0].revision;check(/^[a-f0-9-]{36}$/.test(revision));
 }
 if(!same(local,localExtra(m)))throw conflict();
 if(!same(local,payload))writeExtra(m,payload);
 if(revision)localStorage.setItem(extraBase(m),JSON.stringify({id:s.id,revision,payload}));
}
function setupExtra(){
 const panel=document.getElementById('panel');
 if(!panel||scope==='cases')return;
 const box=document.createElement('div');
 box.hidden=true;
 const details=scope==='kangfu'?'昵称、专业、年级和案例答题':'昵称、专业、年级、案例答题、笔记、学习计划与单词复习';
 box.innerHTML='<hr><strong>个人云备份</strong><small>仅限本人设备。换机或清除网站数据后，用原账号重新开启相应项目即可合并恢复。退出仍保留本机内容。请勿填写患者信息。</small>';
 const all=document.createElement('button'),info=document.createElement('small');
 all.type='button';all.id='syncAll';all.textContent='全部同步';
 const included='基础进度、'+details+(scope==='kangfu'?'、个人量表和已保存的量表备注':'');
 info.textContent='本站同步范围包括'+included+'。'+(scope==='kangfu'?'量表草稿仅存本机。点「保存本次记录」后，结果和备注才会按设置同步。':'影像文件不上传。报告草稿只在当前页面保留，请在离开前复制或下载。');
 box.append(info,all);
 panel.append(box);
 all.onclick=()=>{
  const s=session();if(!s)return;
  if(!groups.every(m=>enabled(m,s))){
   if(!confirm('将本机与 '+s.email+' 的本站记录合并，并持续同步已有及今后保存的'+included+'。请确认仅含本人资料，不含患者或他人信息。'))return;
   if(session()?.id!==s.id)return;
   try{for(const m of groups)localStorage.setItem(opt(m),s.id)}
   catch{status('存储空间不足，未能开启全部项目。');return}
  }
  status('正在核对本站同步项目…');sync();
 };
 for(const m of groups){
  const desc=remarks(m)?'包含已保存和今后保存的备注，开启时一并启用个人量表。请勿上传患者或他人的信息。':scales(m)?'仅限本人自测，含名称、分数、结果明细和时间。暂停时也会暂停备注同步。':details+'。';
  const part=document.createElement('div');
  part.innerHTML='<p><b>'+caption(m)+'</b></p><small>'+desc+'</small><button type="button" class="alt"></button>';
  box.append(part);
  const toggle=part.querySelector('button');
  const edit=document.createElement('div');
  if(!scales(m)&&!remarks(m)){
   for(const [k,label] of [['nickname','昵称'],['major','专业'],['grade','年级']]){
    const field=document.createElement('label');field.textContent=label+'（选填）';
    const input=document.createElement('input');input.maxLength=60;input.name=k;input.autocomplete='off';
    field.append(input);edit.append(field);
   }
   const save=document.createElement('button');save.type='button';save.textContent='保存个人资料';
   save.onclick=()=>{
    if(!enabled(m,session()))return;
    try{
     const data={};
     for(const input of edit.querySelectorAll('input'))if(input.value.trim())data[input.name]=input.value.trim();
     localStorage.setItem(profileKey,JSON.stringify(data));edit.dataset.dirty='';sync();
    }catch{status('本机保存失败，请检查存储空间。')}
   };
   edit.oninput=()=>edit.dataset.dirty='yes';edit.append(save);part.append(edit);
  }
  const erase=document.createElement('button');
  erase.type='button';erase.className='text';erase.textContent='删除云端'+caption(m)+'副本';
  part.append(erase);
  erase.onclick=async()=>{
   const s=session();if(!s||enabled(m,s))return;
   if(scales(m)&&localStorage.getItem(extraBase('kangfu_notes'))){status('请先删除云端量表备注副本，再删除个人量表。');return}
   if(!confirm('仅删除 '+s.email+' 的本课程云端'+caption(m)+'，保留本机内容。请先暂停其他设备的同项同步。删除后无法从云端恢复，确定继续？'))return;
   try{
    const remove=async()=>{
     ensure(s);await renew(s);
     if(scales(m)){
      const notes=await request(extraTable+'?module=eq.kangfu_notes&select=revision','GET',undefined,s.access_token);
      if(notes.length){status('请先删除云端量表备注副本，再删除个人量表。');return}
     }
     const url=extraTable+'?module=eq.'+m;
     const rows=await request(url+'&select=revision','GET',undefined,s.access_token);
     ensure(s);if(enabled(m,s))throw conflict();
     if(rows.length){
      const rev=rows[0].revision;check(/^[a-f0-9-]{36}$/.test(rev));
      const deleted=await request(url+'&revision=eq.'+rev+'&select=revision','DELETE',undefined,s.access_token);
      ensure(s);if(deleted.length!==1)throw conflict();
     }
     localStorage.removeItem(extraBase(m));status('云端'+caption(m)+'已清除，本机记录保留。');
    };
    await (navigator.locks?navigator.locks.request(sessionKey,remove):remove());
   }catch{status('删除未确认，请刷新并核对账号后重试。')}
  };
  function paint(){
   const s=session(),on=enabled(m,s);
   box.hidden=!s;edit.hidden=!on;erase.hidden=on;
   toggle.textContent=(on?'暂停同步 · ':'开启并恢复 · ')+caption(m);
   if(!s)edit.dataset.dirty='';
   if(on&&!edit.dataset.dirty)for(const input of edit.querySelectorAll('input'))input.value=localJSON(profileKey)[input.name]||'';
  }
  toggle.onclick=()=>{
   const s=session();if(!s)return;
   if(enabled(m,s)){
    pauseGroup(m);status('已暂停'+caption(m)+'，已有云端副本保留。');
   }else{
    if(!confirm('将本机与 '+s.email+' 的记录双向合并，并在此设备持续同步。范围包括'+desc+'请确认全部为本人信息，且不含患者或他人资料。'))return;
    if(session()?.id!==s.id)return;
    if(remarks(m))localStorage.setItem(opt('kangfu_scales'),s.id);
    localStorage.setItem(opt(m),s.id);sync();
   }
   paint();
  };
  window.addEventListener('medstatus',paint);paint();
 }
}

function verifyOwner(id){
 if(scope!=='cases'&&localStorage.getItem(ownerKey)&&localStorage.getItem(ownerKey)!==id&&hasPersonal())
  throw Error('本机有其他账号的个人记录，请使用独立浏览器。');

 const owner=localStorage.getItem(ownerKey);
 if(owner&&owner!==id&&names.some(m=>Object.values(pick(read(m),m)).some(x=>typeof x==='number'||Object.keys(x).length)))
  throw Error('此浏览器保留了其他账号的学习记录，请使用独立浏览器或个人资料。');
}
function start(login){
 const {user,access_token,refresh_token,expires_in}=login;
 check(user.id&&access_token&&refresh_token&&expires_in);
 if(session())throw Error('此浏览器已登录，请刷新页面。');
 const owner=localStorage.getItem(ownerKey);
 verifyOwner(user.id);
 if(owner!==user.id)groups.forEach(m=>{localStorage.removeItem(opt(m));localStorage.removeItem(extraBase(m))});
 if(owner!==user.id)names.forEach(m=>localStorage.removeItem(baseKey(m)));
 localStorage.setItem(ownerKey,user.id);
 localStorage.setItem(sessionKey,JSON.stringify({id:user.id,email:user.email||("手机尾号 "+user.phone.slice(-4)),access_token,refresh_token,until:Date.now()+expires_in*1000}));
}
async function stop(){
 const s=session();
 groups.forEach(m=>localStorage.removeItem(opt(m)));
 localStorage.removeItem(sessionKey);
 if(s)await request('/auth/v1/logout?scope=local','POST',undefined,s.access_token).catch(()=>{});
}
function ensure(s){
 if(session()?.id!==s.id||session()?.refresh_token!==s.refresh_token)throw Error('登录状态已变化，请刷新。');
}
async function renew(s){
 if(s.until>Date.now()+90000)return s;
 const result=await request('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:s.refresh_token});
 ensure(s);check(result.user.id===s.id&&result.refresh_token&&result.access_token&&result.expires_in);
 Object.assign(s,{refresh_token:result.refresh_token,access_token:result.access_token,until:Date.now()+result.expires_in*1000});
 localStorage.setItem(sessionKey,JSON.stringify(s));
 return s;
}
// Three-way merge against the last acknowledged snapshot on this device.
function merge(m,base,local,remote){
 const [,,lists,map]=modules[m], out={};
 for(const k of lists){
  const b=new Set(base[k]),l=new Set(local[k]),r=new Set(remote[k]);
  out[k]=[...new Set([...r,...l])].filter(x=>!b.has(x)||(r.has(x)&&l.has(x)));
  if(k==='checkins')out[k].sort();
 }
 const [b,l,r]=[base,local,remote].map(p=>map?p[map]:p);
 const values=map?(out[map]=Object.create(null)):out;
 for(const k of new Set([...Object.keys(l),...Object.keys(r)])){
  const v=l[k]===b[k]?r[k]:r[k]===b[k]||!map?l[k]:Math.max(l[k]??0,r[k]??0);
  if(v!==undefined)values[k]=v;
 }
 return out;
}
async function reconcile(m,row,s){
 ensure(s);
 const key=modules[m][0], before=localStorage.getItem(key);
 const data=read(m),local=pick(data,m);
 const saved=JSON.parse(localStorage.getItem(baseKey(m))||'null');
 if(!row&&saved?.revision)throw Error('云端备份已删除。请关闭自动同步，手动上传确认后再开启。');
 if(row){
  check(/^[a-f0-9-]{36}$/.test(row.revision));
  check(Object.keys(pick(row.payload,m)).every(k=>Object.hasOwn(row.payload,k)));
 }
 const remote=pick(row?row.payload:{},m);
 const payload=merge(m,pick(saved?.payload||{},m),local,remote);
 let revision=row?.revision;
 if(!same(remote,payload)){
  const path=row?table+'?module=eq.'+m+'&revision=eq.'+revision:table;
  const rows=await request(path,row?'PATCH':'POST',row?{payload}:{module:m,payload},s.access_token);
  ensure(s);
  if(rows?.length!==1)throw conflict();
  revision=rows[0].revision;check(/^[a-f0-9-]{36}$/.test(revision));
 }
 // Never overwrite an edit made while a request was in flight.
 if(localStorage.getItem(key)!==before)throw conflict();
 if(!same(local,payload)){
  const value=JSON.stringify(m==='cases'?payload:{...data,v:1,...payload});
  localStorage.setItem(key,value);
  window.dispatchEvent(new StorageEvent('storage',{key,newValue:value,oldValue:before}));
 }
 if(revision)localStorage.setItem(baseKey(m),JSON.stringify({revision,payload}));
}
let timer,running=false,again=false;
function schedule(){
 if(!session())return;
 status(navigator.onLine?'本机已保存，等待同步…':'离线中，联网后同步。');
 clearTimeout(timer);timer=setTimeout(sync,1100);
}
async function cycle(){
 let s=session();if(!s)return;
 try{
  if(localStorage.getItem(ownerKey)!==s.id)throw Error('请重新登录以确认本机记录归属。');
  await renew(s);
  const rows=await request(table+'?module=eq.'+scope+'&select=module,payload,updated_at,revision','GET',undefined,s.access_token);
  check(Array.isArray(rows)&&rows.length<=1&&rows.every(row=>row.module===scope));
  let error;
  for(const m of names){
   try{await reconcile(m,rows.find(r=>r.module===m),s)}
   catch(e){if(e.expired)throw e;error=e}
  }
  if(error)throw error;
  const active=scope==='cases'?[]:groups.filter(m=>enabled(m,s));
  for(const m of active)await extraSync(m,s);
  ensure(s);
  if(again){status('有新修改，等待同步…');return}
  status('已同步 · 基础进度'+active.map(m=>'、'+caption(m)).join('')+' · '+new Date().toLocaleTimeString('zh-CN'));
 }catch(e){
  if(e.expired&&session()?.refresh_token===s.refresh_token)localStorage.removeItem(sessionKey);
  throw e;
 }
}
async function sync(){
 if(!session())return;
 if(running){again=true;return}
 running=true;
 try{
  if(!navigator.onLine){status('离线中，联网后自动同步。');return}
  status('同步中…');
  for(let i=0;i<3;i++){
   try{await (navigator.locks?navigator.locks.request(sessionKey,cycle):cycle());break}
   catch(e){if(!e.retry||i===2)throw e}
  }
 }catch(e){
  if(e.name==='QuotaExceededError'){status('本机空间不足，未完成同步，请先导出备份。');return}
  const msg=e instanceof TypeError||e.name==='TimeoutError'?'连接失败，进度保存在本机，稍后重试。':e.message;
  status(msg);
  if(e.expired&& !current)document.getElementById('status').textContent=msg;
 }finally{running=false;if(again){again=false;schedule()}}
}
if(current==='cases'){
 window.CaseSync={schedule};
 window.addEventListener('online',sync);
 sync();
 return;
}
window.MedSync={scope,verifyOwner,modules,table,apiRequest:request,readLocal:read,selectFields:pick,
 active:()=>!!session(),email:()=>session()?.email,start,stop,sync,schedule};
window.addEventListener('online',sync);
window.addEventListener('pageshow',e=>{if(e.persisted)sync()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
window.addEventListener('storage',e=>{
 if(e.key===sessionKey&&!current){
  const old=JSON.parse(e.oldValue||'null');
  if(old?.id!==session()?.id)location.reload();
 }
 if(e.isTrusted&&[modules[scope][0],caseKey,profileKey,...groups.map(opt)].includes(e.key))schedule();
});
setInterval(()=>{if(!document.hidden)sync()},45000);
if(login)setupExtra();
if(current){
 if(scope==='yingxiang'){
  const sources=new WeakMap();
  function clarifyImaging(){
   const account=session(),personal=enabled(scope,account);
   const basic=account?'已开启基础进度同步。':'基础进度保存在本机，未开启自动同步。';
   const extra=personal?'已开启个人资料同步，包含笔记、学习计划、案例答题和单词复习。':'笔记、学习计划、案例答题和单词复习仅存本机。可在首页「学习同步」中开启个人资料同步。';
   const detail=personal?'已开启个人资料同步。换设备前，请在「学习同步」确认个人资料已同步。':'当前仅存本机。需要跨设备使用时，请在首页「学习同步」中开启个人资料同步。';
   const texts=[
    ['保存笔记到本机',personal?'保存笔记':'保存笔记到本机'],
    ['打卡、收藏、笔记、计划、进度、错题都保存在这台手机里，关掉重开还在。',basic+extra],
    ['默认本机保存，可在首页自动同步部分学习记录。换手机、换浏览器或清浏览器数据（清缓存/网站数据）后会丢失；先导出备份文件，换机后导入即可恢复。','换设备或清除网站数据前，请确认所需项目已同步，并导出本机学习记录。导入会替换本机学习记录。报告草稿不包含在备份中，请在离开前复制或下载。'],
    ['笔记保存在这台手机里，关掉重开还在；换手机或清浏览器数据会丢失，重要笔记可点「导出全部笔记」下载留底。',detail+'重要笔记可通过「导出全部笔记」另存。'],
    ['计划保存在这台手机里，关掉重开还在。',detail],
    ['收藏保存在这台手机里，关掉重开还在。',account?'收藏已开启自动同步。':'收藏仅存本机。可在首页「学习同步」开启自动同步。'],
    ['清单与复习进度保存在这台手机里，关掉重开接着背。',detail],
    ['生成今日推荐，记录保存在这台手机里。','生成今日推荐。'+basic],
    ['保存在这台手机，关掉重开还在',account?'已开启打卡同步':'打卡仅存本机'],
    ['草稿仅在本次打开期间保留，不保存在手机里（避免患者信息落盘），需要留存请复制或下载。','报告草稿仅在当前页面保留，不保存到本机或云端。离开前请复制或下载。'],
    ['打卡、收藏、已学、笔记、计划、课程进度、错题与单词清单保存在使用者自己手机的浏览器里（localStorage），关掉重开还在，可自动同步部分学习记录；换手机、换浏览器或清浏览器数据会丢失，可在「我的」导出备份再导入。',basic+extra],
    ['得分与错题已保存在这台手机里，错题在「错题复习」里巩固。','得分保存在本机。'+(account?'错题已开启同步。':'错题仅存本机。')+'可到「错题复习」巩固。']
   ];
   for(const el of document.querySelectorAll('#app [data-notesave],#app [data-newnotesave],#app .infoblock > .body,#app .card-sm,#app .topbar p,#app .small.dim,#app .tiny.dim,#app [aria-label="本机记录备份"] p')){
    for(const node of el.childNodes){
     if(node.nodeType!==3)continue;
     const source=sources.get(node)??node.data;
     if(el.matches('.infoblock > .body')&&!source.startsWith('这是可分享链接的网站版'))continue;
     const match=texts.find(([before])=>source.includes(before));
     if(!match)continue;
     const updated=source.replace(match[0],match[1]);
     if(updated!==node.data){sources.set(node,source);node.data=updated}
    }
   }
  }
  window.addEventListener('medstatus',clarifyImaging);
  window.addEventListener('storage',clarifyImaging);
  const root=document.getElementById('app');
  if(root)new MutationObserver(clarifyImaging).observe(root,{childList:true,subtree:true});
  clarifyImaging();
 }
 if(scope==='kangfu'){
  const originals=new WeakMap();
  function clarify(){
   const account=session();
   const on=enabled('kangfu_scales',account),withNotes=enabled('kangfu_notes',account);
   const note=withNotes?'已开启量表记录和备注同步。':on?'已开启量表记录同步，备注仅存本机。':'量表记录和备注仅存本机。可在「登录与同步」中开启同步。';
   const draft='填写草稿只存本机，不会同步到云端。';
   const put=(el,text)=>{if(el&&el.textContent!==text)el.textContent=text};
   const section=document.getElementById('exportBackup')?.closest('section');
   if(section){
    const title=section.previousElementSibling;
    if(title?.tagName==='H2')put(title,'本机备份与恢复');
    put(section.querySelector('p'),draft+'换设备或清除网站数据前，如需保留草稿，请先导出备份。导入时会合并记录，同一量表的草稿以导入文件为准。');
   }
   const input=document.getElementById('recordNote');
   if(input){
    let hint=document.getElementById('scaleSaveHint');
    if(!hint){
     hint=document.createElement('p');hint.id='scaleSaveHint';hint.className='sub';
     hint.style.cssText='margin:8px 0;font-size:14px;line-height:1.6';
     input.after(hint);input.setAttribute('aria-describedby',hint.id);
    }
    put(hint,'备注不随草稿保存，请点「保存本次记录」。'+note);
    const notice=document.getElementById('copyNotice');
    if(notice?.textContent.startsWith('已保存到本机记录，可在'))put(notice,on?'已保存到本机。请在「我的」查看同步结果。':'已保存到本机，可在「我的」导出备份。');
   }
   for(const el of document.querySelectorAll('main .foot,main .sec p,main > .sub')){
    for(const node of el.childNodes)if(node.nodeType===3){
     const source=originals.get(node)??node.data;
     const updated=source
      .replace('打卡、收藏、已读与量表记录保存在这台设备的浏览器里，可选自动同步学习进度，量表记录不上云。',(account?'已开启基础进度同步。':'未开启基础进度自动同步。')+note)
      .replace('公开学习版，记录保存在本机','公开学习版，可选云同步')
      .replace(/打卡、收藏、已学与量表记录默认保存在本机[^。]*。/,note+draft)
      .replace(/填写草稿与保存的记录只存在这台设备的浏览器里[^。]*。/,draft+'如需换设备继续填写，请在「我的」导出备份。')
      .replace(/：登录后可把打卡、收藏与已读同步到云端，换手机登录同一账号恢复；量表记录不上传[^。]*。(?:网站版登录后自动同步，点下方入口管理账号与备份。)?/,'　'+note+(on?'换设备前，请确认下方「已同步」列出了所需项目。':''));
     if(updated!==node.data){originals.set(node,source);node.data=updated}
    }
   }
  }
  window.addEventListener('medstatus',clarify);
  window.addEventListener('storage',clarify);
  new MutationObserver(clarify).observe(document.body,{subtree:true,childList:true});clarify();
 }
 const entry=new URL('../'+scope+'/login/',document.currentScript.src);
 document.addEventListener('click',e=>{
  const link=e.target.closest?.('a[href]');
  if(!link||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||
     link.href!==entry.href||entry.origin!==location.origin||location.protocol==='file:'||
     !document.createElement('dialog').showModal)return;
  e.preventDefault();
  const modal=document.createElement('dialog');
  modal.setAttribute('aria-label','课程登录与同步');
  const style=document.createElement('style');
  style.textContent='dialog[data-course-sheet]::backdrop{background:rgba(9,25,44,.42);backdrop-filter:blur(9px)}';
  modal.dataset.courseSheet='';
  modal.style.cssText='padding:0;border:0;border-radius:26px;overflow:hidden;width:min(460px,94vw);height:min(690px,92vh);height:min(690px,92dvh);max-height:none;max-width:none;margin:auto;position:fixed;inset:0;background:#fff;box-shadow:0 28px 90px #00173145';
  const close=document.createElement('button');
  close.type='button';close.textContent='×';close.setAttribute('aria-label','关闭登录');
  close.style.cssText='position:absolute;z-index:2;right:12px;top:12px;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:#e9eef6;color:#203850;cursor:pointer;font:26px/1 system-ui';
  const frame=document.createElement('iframe');
  frame.title='本课程账号';frame.src=entry.href+'?sheet';
  frame.style.cssText='width:100%;height:100%;border:0;display:block';
  const dismiss=ev=>{if(ev.origin===location.origin&&ev.source===frame.contentWindow&&ev.data==='course-close')modal.close()};
  window.addEventListener('message',dismiss);
  close.onclick=()=>modal.close();
  const before=localStorage.getItem(modules[scope][0]);
  const overflow=document.documentElement.style.overflow;
  modal.onclose=()=>{
   window.removeEventListener('message',dismiss);modal.remove();document.documentElement.style.overflow=overflow;
   if(before!==localStorage.getItem(modules[scope][0]))location.reload();
   else if(session())sync();
   else document.querySelectorAll('[data-sync-state]').forEach(n=>n.remove());
  };
  modal.append(style,close,frame);document.body.append(modal);
  modal.showModal();document.documentElement.style.overflow='hidden';
 });
 window.addEventListener('medstatus',e=>{
  const link=document.querySelector('a[href*="/login/"]');
  if(!link)return;
  let info=link.querySelector('[data-sync-state]');
  if(!info){
   info=document.createElement('small');info.dataset.syncState='';
   info.style.cssText='display:block;font-size:12px;line-height:1.5;font-weight:400';
   link.append(info);
  }
  info.textContent=e.detail;
 });
 sync();
}
})();

