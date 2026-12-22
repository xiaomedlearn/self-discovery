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
 if(path.startsWith(table)&&method!=='GET')headers.Prefer='return=representation';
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
function verifyOwner(id){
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
 if(owner!==user.id)names.forEach(m=>localStorage.removeItem(baseKey(m)));
 localStorage.setItem(ownerKey,user.id);
 localStorage.setItem(sessionKey,JSON.stringify({id:user.id,email:user.email||("手机尾号 "+user.phone.slice(-4)),access_token,refresh_token,until:Date.now()+expires_in*1000}));
}
async function stop(){
 const s=session();
 localStorage.removeItem(sessionKey);
 if(s)await request('/auth/v1/logout?scope=local','POST',undefined,s.access_token).catch(()=>{});
}
function ensure(s){
 if(session()?.refresh_token!==s.refresh_token)throw Error('登录状态已变化，请刷新。');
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
 clearTimeout(timer);timer=setTimeout(sync,1100);
}
async function cycle(){
 let s=session();if(!s)return;
 try{
  await renew(s);
  const rows=await request(table+'?module=eq.'+scope+'&select=module,payload,updated_at,revision','GET',undefined,s.access_token);
  check(Array.isArray(rows)&&rows.length<=1&&rows.every(row=>row.module===scope));
  let error;
  for(const m of names){
   try{await reconcile(m,rows.find(r=>r.module===m),s)}
   catch(e){if(e.expired)throw e;error=e}
  }
  if(error)throw error;
  status('已同步 · '+new Date().toLocaleTimeString('zh-CN'));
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
 if(names.some(m=>modules[m][0]===e.key)&&e.isTrusted)schedule();
});
setInterval(()=>{if(!document.hidden)sync()},45000);
if(current){
 try{
  if(localStorage.getItem('medlearn.session.v2.cases')){
   const previous=document.createElement('script');
   previous.src=document.currentScript.src;previous.dataset.course='cases';
   document.head.append(previous);
  }
 }catch{}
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
