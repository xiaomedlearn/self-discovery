'use strict';
const $=id=>document.getElementById(id);
const {modules,table,apiRequest,readLocal,selectFields}=window.MedSync;
const form=document.querySelector('form'),menu=$('module');
const requested=new URLSearchParams(location.search).get('from');
if(Object.hasOwn(modules,requested))menu.value=requested;
let login;
let token='',remote=null,busy=false,ready=false,loaded=false;
const msg=s=>$('status').textContent=s;
const config=()=>modules[menu.value];
const pick=data=>selectFields(data,menu.value);
const read=()=>readLocal(menu.value);
function check(ok){if(!ok)throw Error('云端记录格式异常。')}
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
 const auto=MedSync.active();
 form.hidden=auto||!ready||!!token;
 $('panel').hidden=!auto&&!token;
 $('enable').hidden=auto;
 $('now').hidden=$('stop').hidden=!auto;
 $('account').textContent=auto?'自动同步 · '+MedSync.email():'自动同步未开启';
 if(!auto)$('state').textContent='';
 $('cloud').hidden=auto||!token;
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
 login=null;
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
async function request(path,method,body){
 try{return await apiRequest(path,method,body,token)}
 catch(e){if(e.expired)reset();throw e}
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
  MedSync.verifyOwner(result.user.id);
  login=result;token=result.access_token;$('who').textContent=result.user.email;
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

$('enable').onclick=()=>run(async()=>{
 if(!confirm('将本浏览器三门课程的学习进度与 '+login.user.email+' 合并，并保持登录。请确认都是你自己的记录。'))return;
 MedSync.start(login);
 reset();msg('');await MedSync.sync();
});
$('now').onclick=()=>run(async()=>{msg('');await MedSync.sync()});
$('stop').onclick=()=>run(async()=>{
 if(!confirm('关闭本机自动同步并退出？未上传的进度会留在本机。')){msg('');return}
 reset();ready=true;
 await MedSync.stop();msg('已关闭自动同步，本机记录保留。');
});
window.addEventListener('medstatus',e=>{ $('state').textContent=e.detail;paint() });
run(async()=>{
 ready=true;
 if(MedSync.active()){msg('');await MedSync.sync()}
 else{await request('/auth/v1/settings');msg('')}
});
