// اللاعب: اسمه ورمزه وسجله. يُحفظ على الجهاز فورًا ثم يُرسل إلى قاعدة البيانات، فلا يتوقف اللعب إذا انقطع الاتصال.
import {DB_URL,DB_KEY} from './config.js';
const KEY='npq-',get=(k,d)=>{try{return JSON.parse(localStorage.getItem(KEY+k))??d;}catch{return d;}},put=(k,v)=>{try{v==null?localStorage.removeItem(KEY+k):localStorage.setItem(KEY+k,JSON.stringify(v));}catch{}};
export let me=get('me',null);
let out=get('out',[]),busy=null,timer=0,wait=4000,rev=0,onLost=()=>{},onFresh=()=>{};
const blank=name=>({code:null,name,q:{},open:null,played:0,wins:0,days:[],recent:[]});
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
const push=e=>{out.push({...e,at:new Date().toISOString()});rev++;};
const later=ms=>{clearTimeout(timer);timer=setTimeout(flush,ms);};

/** يرسل ما لم يُرسل بعد. يعيد true إذا لم يبق شيء */
export function flush(){return busy??=(async()=>{
  try{
    if(!me)return false;
    if(!me.code){const who=me,r=await rpc('np_join',{p_name:me.name});if(me!==who)return false;if(r.error){if(r.error=='need_code'||r.error=='bad_name')onLost(r.error);else later(60000);return false;}me.code=r.code;save();onFresh();}
    while(out.length){const who=me,part=out.slice(0,500),r=await rpc('np_sync',{p_code:me.code,p_events:part});if(me!==who)return false;
      if(r.error=='bad_code'){onLost('bad_code');return false;}out=out.slice(part.length);save();}
    wait=4000;return true;
  }catch{later(wait);wait=Math.min(wait*2,120000);return false;}finally{busy=null;}
})();}
/** يجلب السجل من قاعدة البيانات: قد يكون اللاعب أكمل من جهاز آخر */
export async function refresh(){
  if(!me||!await flush())return false;const v=rev,who=me;
  try{const r=await rpc('np_load',{p_code:me.code});if(me!==who||v!=rev)return false;if(r.error){onLost(r.error);return false;}me={...blank(me.name),...r,name:r.name||me.name};save();onFresh();return true;}catch{return false;}
}
/** دخول باسم جديد، أو برمز. يعيد null عند النجاح، أو سبب الرفض */
export async function join(name,code){
  const kept=me&&!me.code?out:[]; // لعب بلا اتصال قبل أن يُعطى رمزًا: يُضاف إلى الرمز ولا يضيع
  if(code){let r;try{r=await rpc('np_load',{p_code:code});if(!r.error&&!r.name){if(!name)return'need_name';const j=await rpc('np_join',{p_name:name,p_code:code});if(j.error)return j.error;r=await rpc('np_load',{p_code:code});}}catch{return'offline';}
    if(r.error)return r.error;me={...blank(r.name),...r};out=kept;adopt();save();refresh();return null;}
  let r;try{r=await rpc('np_join',{p_name:name});}catch{r={};}
  if(r.error)return r.error;me=blank(name);me.code=r.code||null;out=[];adopt();save();later(me.code?0:wait);return null;
}
export async function rename(name){let r;try{r=await rpc('np_rename',{p_code:me.code,p_name:name});}catch{return'offline';}if(r.error)return r.error;me.name=r.name;save();return null;}
export async function leave(force){if(!force&&!await flush())return false;me=null;out=[];rev++;save();return true;}
export const on=(lost,fresh)=>{onLost=lost;onFresh=fresh;};
addEventListener('online',()=>flush());document.addEventListener('visibilitychange',()=>{if(document.hidden&&out.length)flush();});

/* ---------- ما يحدث أثناء اللعب ---------- */
const hop=g=>({r:g.id,hp:Math.max(0,g.hp),coins:g.coins});
export function began(g){g.id=crypto.randomUUID();const scope=g.scope.ids?{ids:1}:g.scope,ids=g.qs.map(q=>q.id);me.open={id:g.id,scope,ids,max:g.max,hp:g.hp,coins:0,log:[]};push({t:'round',r:g.id,scope,ids,max:g.max});save();later(300);}
export function hurt(g){if(!me.open||me.open.id!=g.id)return;Object.assign(me.open,{hp:g.hp,coins:g.coins});push({t:'state',...hop(g)});save();later(1500);}
export function answered(g){const n=g.log.length-1,x=g.log[n];note(x.q.id,x.ok);const d=today();if(me.days[0]!=d)me.days.unshift(d);
  if(me.open?.id==g.id){Object.assign(me.open,{hp:g.hp,coins:g.coins});me.open.log.push({a:x.a,ok:x.ok,late:x.late});}
  push({t:'answer',n,a:x.a,ok:x.ok,late:x.late,...hop(g)});save();later(300);}
export function ended(g,how){if(g.closed)return;g.closed=true;if(me.open?.id==g.id)me.open=null;me.played++;me.wins+=how=='win';
  me.recent.unshift({scope:g.scope.ids?{ids:1}:g.scope,total:g.qs.length,status:how,at:new Date().toISOString(),done:g.log.length,good:g.log.filter(x=>x.ok).length});me.recent.length=Math.min(10,me.recent.length);
  push({t:'end',how,...hop(g)});save();later(0);}

/* ---------- القراءة ---------- */
export const seen=()=>Object.keys(me?.q||{});
export const wrong=()=>seen().filter(i=>!me.q[i][2]);
export const open=()=>me?.open&&me.open.log.length<me.open.ids.length&&me.open.hp>0?me.open:null;
export const unsent=()=>out.length;
export const pretty=c=>c?`NP-${c.slice(2,6)}-${c.slice(6)}`:'';
/** أيام متتالية تنتهي اليوم أو أمس */
export function streak(){const D=new Set(me.days),day=864e5;let t=Date.now(),n=0;if(!D.has(today(new Date(t))))t-=day;while(D.has(today(new Date(t)))){n++;t-=day;}return n;}
/** [أسئلة مرّت، محاولات، صحيحة] لفصل أو موضوع أو للكل */
export function tally(match=()=>true){let a=0,b=0,c=0;for(const[k,v]of Object.entries(me.q)){const[ch,n]=k.split('.').map(Number);if(match(ch,n)){a++;b+=v[0];c+=v[1];}}return[a,b,c];}
