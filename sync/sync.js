'use strict';
const $=id=>document.getElementById(id);
const {modules,table,apiRequest,readLocal,selectFields}=window.MedSync;
const form=document.querySelector('form');
const course=MedSync.scope;
let login,phoneMode=false,register=false,sent='',until=0;
const identity=user=>user.email||('手机尾号 '+user.phone.slice(-4));
if(window.parent!==window&&location.search==='?sheet'){
 document.body.classList.add('embedded');
 $('guest').onclick=e=>{e.preventDefault();parent.postMessage('course-close',location.origin)};
 document.addEventListener('keydown',e=>{if(e.key==='Escape')parent.postMessage('course-close',location.origin)});
}
function countdown(){
 const n=Math.max(0,Math.ceil((until-Date.now())/1000));
 $('send').textContent=n?n+' 秒后重发':'获取验证码';
 $('send').disabled=busy||n>0;
}
function switchMode(phone,create=false){
 phoneMode=phone;register=create;
 $('credentials').hidden=phone;$('sms').hidden=!phone;
 $('mobile').setAttribute('aria-pressed',String(phone));$('mail').setAttribute('aria-pressed',String(!phone));
 $('signup').hidden=phone;$('signup').textContent=create?'已有账号？返回登录':'没有账号？注册邮箱账号';
 $('submit').textContent=phone?'验证并登录':create?'注册':'登录';
 $('hint').textContent=create?'注册后请查收验证邮件，再返回此处登录。':'未勾选时仅在本窗口登录，可手动备份。';
 $('password').autocomplete='section-'+course+' '+(create?'new-password':'current-password');
 $('password').value='';$('password').type='password';$('eye').textContent='显示';
 $('otp').value='';msg('');paint();
}
$('eye').onclick=()=>{const show=$('password').type==='password';$('password').type=show?'text':'password';$('eye').textContent=show?'隐藏':'显示'};
$('signup').onclick=()=>switchMode(false,!register);
$('mobile').onclick=()=>switchMode(true);
$('mail').onclick=()=>switchMode(false);
function number(){
 const n=$('phone').value.replace(/[\s()-]/g,'');
 if(/^1[3-9]\d{9}$/.test(n))return '+86'+n;
 if(/^\+[1-9]\d{7,14}$/.test(n))return n;
 throw Error('请填写 11 位大陆手机号，其他地区请加国际区号。');
}
$('send').onclick=()=>run(async()=>{
 if(!phoneMode||Date.now()<until)return;
 const phone=number();
 await request('/auth/v1/otp','POST',{phone,channel:'sms',create_user:true});
 sent=phone;until=Date.now()+60000;
 const timer=setInterval(()=>{countdown();if(Date.now()>=until)clearInterval(timer)},1000);
 msg('短信已发送，请输入验证码。');
});
let token='',remote=null,busy=false,ready=false,loaded=false;
const msg=s=>$('status').textContent=s;
const config=()=>modules[course];
const pick=data=>selectFields(data,course);
const read=()=>readLocal(course);
function check(ok){if(!ok)throw Error('云端记录格式异常。')}
function counts(p){
 if(course==='cases')return [Object.keys(p).length];
 return Object.values(p).map(x=>Object.keys(x).length);
}
function summary(p){
 if(course==='cases')return '已答 '+counts(p)[0]+' 题';
 return config()[1].split('、').map((n,i)=>n+' '+counts(p)[i]).join(' · ');
}
function paint(){
 $('fields').textContent='同步范围 · '+config()[1];
 $('local').textContent='读取失败';
 const auto=MedSync.active();
 form.hidden=auto||!ready||!!token;
 $('guest').hidden=auto||!!token;
 $('more').hidden=!auto&&!token;$('logout').hidden=auto||!token;
 if(!token&&!auto)$('more').open=false;
 $('panel').hidden=!auto&&!token;
 $('enable').hidden=auto;
 $('now').hidden=$('stop').hidden=!auto;
 $('account').textContent=auto?'自动同步 · '+MedSync.email():'已登录 · '+(login?identity(login.user):'');
 if(!auto)$('state').textContent='尚未开启自动同步';
 $('cloud').hidden=auto||!token;
 $('remote').textContent=loaded?(remote?summary(remote.payload):'暂无备份'):'请刷新';
 $('time').textContent=remote?new Date(remote.updated_at).toLocaleString('zh-CN'):'';
 for(const el of document.querySelectorAll('button,input,select'))el.disabled=busy;
 for(const el of [$('email'),$('password')])el.disabled=busy||phoneMode;
 for(const el of [$('phone'),$('otp')]){el.disabled=busy||!phoneMode;el.required=phoneMode}
 countdown();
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
const filter=()=>'?module=eq.'+course;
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
 const body={email:$('email').value.trim(),password:$('password').value};
 $('password').value='';
 run(async()=>{
  let result;
  if(phoneMode){
   const phone=number(),code=$('otp').value.trim();
   if(sent!==phone)throw Error('请先为当前手机号获取验证码。');
   if(!/^\d{4,10}$/.test(code))throw Error('请检查短信验证码。');
   result=await request('/auth/v1/verify','POST',{phone,token:code,type:'sms'});
   $('otp').value='';
  }else result=await request(register?'/auth/v1/signup':'/auth/v1/token?grant_type=password','POST',body);
  if(!result.access_token){msg('请查收验证邮件，验证后回到此处登录。已注册可直接登录。');return}
  MedSync.verifyOwner(result.user.id);
  login=result;token=result.access_token;$('who').textContent=identity(result.user);
  if($('keep').checked&&confirm('确认将本机「'+document.body.dataset.title+'」的进度与 '+identity(result.user)+' 合并，并保持登录？')){
   MedSync.start(result);reset();msg('');await MedSync.sync();return;
  }
  await refresh();
 });
};
$('refresh').onclick=()=>run(refresh);
$('logout').onclick=()=>run(async()=>{
 try{await request('/auth/v1/logout?scope=local','POST');msg('已退出，本机记录保留。')}
 finally{reset()}
});
function change(remove){
 const payload=pick(read());
 if(!loaded||(!remove&&!counts(payload).some(Boolean)))return;
 const label=document.body.dataset.title;
 if(!confirm((remove?'删除云端的':remote?'用本机记录替换云端的':'上传本机的')+label+'记录？\n账号：'+$('who').textContent+'\n'+config()[1]))return;
 const path=remote?table+filter()+'&revision=eq.'+remote.revision:table;
 const method=remove?'DELETE':remote?'PATCH':'POST';
 const body=remove?undefined:remote?{payload}:{module:course,payload};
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
 localStorage.setItem(config()[0],JSON.stringify(course==='cases'?remote.payload:{...local,v:1,...remote.payload}));
 msg('已恢复。请从上方入口重新进入课程。');
});
window.addEventListener('pagehide',reset);
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});

$('enable').onclick=()=>run(async()=>{
 if(!confirm('仅将本机「'+document.body.dataset.title+'」的学习进度与 '+identity(login.user)+' 合并，并保持登录。请确认都是你自己的记录。'))return;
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
 else msg('')
});

request('/auth/v1/settings').then(settings=>{
 if(settings?.external?.phone!==true)return;
 $('methods').hidden=false;
 if(!busy&&!token&&!MedSync.active()&&!register&&!$('email').value&&!$('password').value&&!form.contains(document.activeElement))switchMode(true);
}).catch(()=>{});
