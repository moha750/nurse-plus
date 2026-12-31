// حساب اللاعب: جلسته واسمه وسجله، للصفحة الرئيسية واللعبة والاختبار. يُحفظ على الجهاز فورًا ثم يُرسل إلى قاعدة البيانات، فلا يتوقف اللعب إذا انقطع الاتصال.
import {DB_URL,DB_KEY} from './config.js?v=5';
const KEY='npq-',get=(k,d)=>{try{return JSON.parse(localStorage.getItem(KEY+k))??d;}catch{return d;}},put=(k,v)=>{try{v==null?localStorage.removeItem(KEY+k):localStorage.setItem(KEY+k,JSON.stringify(v));}catch{}};
export let me=get('me',null);
let out=get('out',[]),busy=null,timer=0,wait=4000,rev=0,onLost=()=>{},onFresh=()=>{};
const blank=a=>({token:a.token,name:a.name,phone:a.phone,admin:!!a.admin,change:!!a.change,q:{},open:null,played:0,wins:0,days:[],recent:[]});
const save=()=>{put('me',me);put('out',out.length?out:null);};
const today=(d=new Date())=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh'}).format(d);

async function rpc(fn,body){
  if(!DB_URL)throw new Error('offline');
  const c=new AbortController(),t=setTimeout(()=>c.abort(),12000);
  try{const r=await fetch(`${DB_URL}/rest/v1/rpc/${fn}`,{method:'POST',headers:{apikey:DB_KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:c.signal});
    if(!r.ok)throw new Error(fn+' '+r.status);return await r.json();}finally{clearTimeout(t);}
}
/* سجل النسخة السابقة من اللعبة على هذا الجهاز، يُنقل مرة واحدة إلى اللاعب */
function adopt(){const seen=get('seen',[]),bad=new Set(get('wrong',[])),ids=[...new Set([...seen,...bad])].filter(i=>/^[1-6]\.\d{1,3}$/.test(i)).slice(0,2000);put('seen',null);put('wrong',null);if(!ids.length)return;
  const r=crypto.randomUUID();push({t:'round',r,scope:{},ids,max:3});ids.forEach((id,n)=>{const ok=!bad.has(id);note(id,ok);push({t:'answer',r,n,a:[],ok,hp:3,coins:0});});push({t:'end',r,how:'import',hp:3,coins:0});}
const note=(id,ok)=>{const v=me.q[id]||(me.q[id]=[0,0,0]);v[0]++;v[1]+=ok;v[2]=+ok;};
const push=e=>{out.push({at:new Date().toISOString(),...e});rev++;};
const later=ms=>{clearTimeout(timer);timer=setTimeout(flush,ms);};

/* انتهت الجلسة (تغيّرت كلمة المرور مثلًا): نحتفظ بما لم يُرسل حتى يدخل صاحب الرقم نفسه */
function lost(r){put('ban',r?.error=='banned'?{reason:r.reason||''}:null);if(out.length)put('kept',{phone:me.phone,out});me=null;out=[];rev++;save();onLost();}

/** يرسل ما لم يُرسل بعد. يعيد true إذا لم يبق شيء */
export function flush(){return busy??=(async()=>{await null; // بلا هذا السطر ينتهي قبل أن تُحفظ busy فتبقى عالقة ولا يُرسل شيء بعدها
  try{
    if(!me)return false;
    while(out.length){const who=me,part=out.slice(0,500),r=await rpc('np_sync',{p_token:me.token,p_events:part});if(me!==who)return false;
      if(r.error){lost(r);return false;}out=out.slice(part.length);save();}
    wait=4000;return true;
  }catch{later(wait);wait=Math.min(wait*2,120000);return false;}finally{busy=null;}
})();}
/** يجلب السجل من قاعدة البيانات: قد يكون اللاعب أكمل من جهاز آخر */
export async function refresh(){
  if(!me||!await flush())return false;const v=rev,who=me;
  try{const r=await rpc('np_load',{p_token:me.token});if(me!==who||v!=rev)return false;if(r.error){lost(r);return false;}me={...blank(me),...r,token:me.token};save();onFresh();return true;}catch{return false;}
}
/** دخول أو حساب جديد. يعيد null عند النجاح، أو سبب الرفض */
export async function enter(phone,password,name){
  let r;try{r=name==null?await rpc('np_login',{p_phone:phone,p_password:password}):await rpc('np_signup',{p_phone:phone,p_name:name,p_password:password});}catch{return'offline';}
  if(r.error=='banned')put('ban',{reason:r.reason||''});if(r.error)return r.error;put('ban',null);const k=get('kept',null);me=blank(r);out=[];if(k){if(k.phone==me.phone)out=k.out;put('kept',null);}adopt();save();await refresh();return null;
}
export async function password(old,next){let r;try{r=await rpc('np_password',{p_token:me.token,p_old:old,p_new:next});}catch{return'offline';}if(r.error=='bad_session'||r.error=='banned')lost(r);if(r.error)return r.error;me.change=false;save();return null;}
export async function rename(name){let r;try{r=await rpc('np_rename',{p_token:me.token,p_name:name});}catch{return'offline';}if(r.error)return r.error;me.name=r.name;save();return null;}
export async function leave(){if(!await flush())return false;const t=me.token;me=null;out=[];rev++;save();try{await rpc('np_logout',{p_token:t});}catch{}return true;}
export const accounts=()=>rpc('np_admin',{p_token:me.token}),reissue=phone=>rpc('np_admin_reset',{p_token:me.token,p_phone:phone}),person=phone=>rpc('np_admin_player',{p_token:me.token,p_phone:phone}),setBan=(phone,ban,reason)=>rpc('np_admin_ban',{p_token:me.token,p_phone:phone,p_ban:ban,p_reason:reason||''});
/** إن كان الحساب محظورًا: {reason}، وإلا null */
export const banned=()=>get('ban',null);
/** 9665xxxxxxxx كما يكتبه صاحبه */
export const local=p=>/^9665\d{8}$/.test(p||'')?'0'+p.slice(3):'+'+p;
export const WHY={bad_phone:'اكتب رقم جوال صحيحًا، مثل 05xxxxxxxx.',bad_name:'اكتب اسمًا من حرفين إلى 30 حرفًا.',weak:'كلمة المرور 6 أحرف أو أرقام على الأقل.',taken:'هذا الرقم له حساب، وكلمة المرور لا تطابقه. ادخل من «عندي حساب».',no_account:'لا يوجد حساب بهذا الرقم. سجّل من «حساب جديد».',bad_password:'كلمة المرور غير صحيحة.',slow:'محاولات كثيرة. انتظر ربع ساعة ثم حاول.',busy:'التسجيل مزدحم الآن. حاول بعد دقائق.',offline:'لا يوجد اتصال الآن. حاول مرة أخرى بعد قليل.',bad_session:'انتهت جلستك. ادخل مرة أخرى.'};
export const on=(lost,fresh)=>{onLost=lost;onFresh=fresh;};
addEventListener('online',()=>flush());document.addEventListener('visibilitychange',()=>{if(document.hidden&&out.length)flush();});

/* ---------- ما يحدث أثناء اللعب ---------- */
const hop=g=>({r:g.id,hp:Math.max(0,g.hp),coins:g.coins});
export function began(g){g.id=crypto.randomUUID();const scope=g.scope.ids?{ids:1}:g.scope,ids=g.qs.map(q=>q.id);me.open={id:g.id,scope,ids,max:g.max,hp:g.hp,coins:0,log:[]};push({t:'round',r:g.id,scope,ids,max:g.max});save();later(300);}
export function hurt(g){if(!me?.open||me.open.id!=g.id)return;Object.assign(me.open,{hp:g.hp,coins:g.coins});push({t:'state',...hop(g)});save();later(1500);}
export function answered(g){if(!me)return;const n=g.log.length-1,x=g.log[n];note(x.q.id,x.ok);const d=today();if(me.days[0]!=d)me.days.unshift(d);
  if(me.open?.id==g.id){Object.assign(me.open,{hp:g.hp,coins:g.coins});me.open.log.push({a:x.a,ok:x.ok,late:x.late});}
  push({t:'answer',n,a:x.a,ok:x.ok,late:x.late,...hop(g)});save();later(300);}
export function ended(g,how){if(g.closed||!me)return;g.closed=true;if(me.open?.id==g.id)me.open=null;me.played++;me.wins+=how=='win';
  me.recent.unshift({scope:g.scope.ids?{ids:1}:g.scope,total:g.qs.length,status:how,at:new Date().toISOString(),done:g.log.length,good:g.log.filter(x=>x.ok).length});me.recent.length=Math.min(10,me.recent.length);
  push({t:'end',how,...hop(g)});save();later(0);}

/* الاختبار التجريبي: بدايته ونتيجته. good وbad أرقام أسئلة الكتاب */
export function mockBegan(id){if(!me)return false;push({t:'mock',r:id});save();later(300);return true;}
export function mockEnded(id,total,good,bad,at){if(!me)return false;push({t:'mockend',r:id,total,good,bad,at:new Date(at).toISOString()});save();later(0);return true;}

/* ---------- القراءة ---------- */
export const seen=()=>Object.keys(me?.q||{});
export const wrong=()=>seen().filter(i=>!me.q[i][2]);
export const open=()=>me?.open&&me.open.log.length<me.open.ids.length&&me.open.hp>0?me.open:null;
export const unsent=()=>out.length;
/** أيام متتالية تنتهي اليوم أو أمس */
export function streak(){const D=new Set(me.days),day=864e5;let t=Date.now(),n=0;if(!D.has(today(new Date(t))))t-=day;while(D.has(today(new Date(t)))){n++;t-=day;}return n;}
/** [أسئلة مرّت، محاولات، صحيحة] لفصل أو موضوع أو للكل */
export function tally(match=()=>true){let a=0,b=0,c=0;for(const[k,v]of Object.entries(me.q)){const[ch,n]=k.split('.').map(Number);if(match(ch,n)){a++;b+=v[0];c+=v[1];}}return[a,b,c];}
