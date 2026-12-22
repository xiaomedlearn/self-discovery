'use strict';
const $=id=>document.getElementById(id);
const api='https://eginciezywvdsftnbbzv.supabase.co';
const key='sb_publishable_l4twhtWmwnA6xYPx9t16oQ_cqBPH8SH';
const table='/rest/v1/medlearn_progress_v1';
const form=document.querySelector('form'),menu=$('module');
const modules={
 kangfu:['kangfu-local-v1','打卡、条目收藏、量表收藏、已读',['checkins','favEntries','favScales'],'read'],
 yingxiang:['yingxiang-zhixue-v1','打卡、收藏、已学、错题、课程进度',['checkins','favorites','learned','quizWrong'],'courseProgress'],
 cases:['clinical-cases-v1','每题最近一次作答',[],null]
};
const requested=new URLSearchParams(location.search).get('from');
if(Object.hasOwn(modules,requested))menu.value=requested;
let token='',remote=null,busy=false,ready=false,loaded=false;
const msg=s=>$('status').textContent=s;
const config=()=>modules[menu.value];
function check(ok){if(!ok)throw Error('记录格式异常，已停止操作。')}
function pick(data){
 check(data && typeof data==='object' && !Array.isArray(data));
 const [,,lists,map]=config(),out={};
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
function read(){
 const raw=localStorage.getItem(config()[0]);
 return raw===null?{}:JSON.parse(raw);
}
function counts(p){
 if(menu.value==='cases')return [Object.keys(p).length];
 return Object.values(p).map(x=>Object.keys(x).length);
}
function summary(p){
 if(menu.value==='cases')return '已答 '+counts(p)[0]+' 题';
 return config()[1].split('、').map((n,i)=>n+' '+counts(p)[i]).join(' · ');
}
function paint(){
 $('fields').textContent='同步范围 · '+config()[1];
 $('local').textContent='读取失败';
 form.hidden=!ready||!!token;
 $('cloud').hidden=!token;
 $('remote').textContent=loaded?(remote?summary(remote.payload):'暂无备份'):'请刷新';
 $('time').textContent=remote?new Date(remote.updated_at).toLocaleString('zh-CN'):'';
 for(const el of document.querySelectorAll('button,input,select'))el.disabled=busy;
 $('restore').disabled=$('remove').disabled=busy||!loaded||!remote;
 $('upload').disabled=true;
 const p=pick(read());
 $('local').textContent=summary(p);
 $('upload').disabled=busy||!loaded||!counts(p).some(Boolean);
}
function reset(){
 token='';remote=null;loaded=false;form.reset();$('who').textContent='';
}
async function run(fn){
 if(busy)return;
 busy=true;msg('正在连接…');
 try{
  paint();await fn();
 }catch(e){
  msg(e.name==='TimeoutError'||e instanceof TypeError?'网络连接失败，请刷新后重试。':e.message);
 }finally{
  busy=false;try{paint()}catch{msg('无法读取本机记录，请检查浏览器存储设置。')}
 }
}
async function request(path,method='GET',body){
 const headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 if(path.startsWith(table)&&method!=='GET')headers.Prefer='return=representation';
 const r=await fetch(api+path,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000),cache:'no-store'});
 const raw=await r.text();
 let data;try{data=raw?JSON.parse(raw):null}catch{throw Error('服务返回异常，请稍后重试。')}
 if(!r.ok){
  if(data?.code==='PGRST205')throw Error('云同步尚未初始化。你仍可正常使用本机学习功能。');
  if(r.status===429)throw Error('请求频繁，请稍后重试。');
  if(r.status===409)throw Error('云端已更新，请先刷新核对。');
  if(r.status===401&&token){reset();throw Error('登录已过期，请重新登录。')}
  if(data?.error_code==='email_not_confirmed')throw Error('请先在邮箱完成验证。');
  if(path.includes('/token'))throw Error('登录失败，请核对邮箱与密码。');
  throw Error('操作未完成，请核对账号或稍后重试。');
 }
 return data;
}
const filter=()=>'?module=eq.'+menu.value;
async function refresh(){
 remote=null;loaded=false;
 if(token){
  const rows=await request(table+filter()+'&select=payload,updated_at,revision');
  check(Array.isArray(rows)&&rows.length<=1);
  if(rows.length){
   const r=rows[0];
   check(/^[a-f0-9-]{36}$/.test(r.revision));
   const p=pick(r.payload);
   check(Object.keys(p).every(k=>Object.hasOwn(r.payload,k)));
   remote={...r,payload:p};
  }
  loaded=true;
 }
 msg('');
}
form.onsubmit=e=>{
 e.preventDefault();
 const signup=e.submitter===$('signup');
 const body={email:$('email').value.trim(),password:$('password').value};
 $('password').value='';
 run(async()=>{
  const result=await request(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',body);
  if(!result.access_token){msg('请查收验证邮件，验证后回到此处登录。已注册可直接登录。');return}
  token=result.access_token;$('who').textContent=result.user.email;
  await refresh();
 });
};
menu.onchange=()=>{remote=null;loaded=false;run(refresh)};
$('refresh').onclick=()=>run(refresh);
$('logout').onclick=()=>run(async()=>{
 try{await request('/auth/v1/logout?scope=local','POST');msg('已退出，本机记录保留。')}
 finally{reset()}
});
function change(remove){
 const payload=pick(read());
 if(!loaded||(!remove&&!counts(payload).some(Boolean)))return;
 const label=menu.selectedOptions[0].textContent;
 if(!confirm((remove?'删除云端的':remote?'用本机记录替换云端的':'上传本机的')+label+'记录？\n账号：'+$('who').textContent+'\n'+config()[1]))return;
 const path=remote?table+filter()+'&revision=eq.'+remote.revision:table;
 const method=remove?'DELETE':remote?'PATCH':'POST';
 const body=remove?undefined:remote?{payload}:{module:menu.value,payload};
 loaded=false;
 run(async()=>{
  const rows=await request(path,method,body);
  if(rows?.length!==1)throw Error('云端已变化，请先刷新核对。');
  await refresh();msg(remove?'已删除云端记录。':'上传成功。新设备登录后可恢复。');
 });
}
$('upload').onclick=()=>change(false);
$('remove').onclick=()=>change(true);
$('restore').onclick=()=>run(async()=>{
 const old=remote.revision;
 await refresh();
 if(remote?.revision!==old)throw Error('云端已变化，请核对新记录。');
 const local=read();
 if(!confirm('用云端记录替换本机的'+config()[1]+'？\n'+summary(pick(local))+' → '+summary(remote.payload))){msg('已取消');return}
 localStorage.setItem(config()[0],JSON.stringify(menu.value==='cases'?remote.payload:{...local,v:1,...remote.payload}));
 msg('已恢复。请从上方入口重新进入课程。');
});
window.addEventListener('pagehide',reset);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
run(async()=>{
 await request('/auth/v1/settings');
 ready=true;msg('');
});
