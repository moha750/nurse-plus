// أسئلة الكتاب، ملف لكل فصل في data/ يُحمَّل عند الحاجة. رقم السؤال «فصل.رقم» كما في الكتاب.
import {CHAPTERS} from './catalog.js';
export const DEMO=false;
const cache={};
const load=c=>cache[c]??=fetch(`data/ch${c}.json`).then(r=>{if(!r.ok)throw new Error('ch'+c);return r.json();}).then(a=>a.map(x=>{
  const n=+x.id.split('.')[1],t=CHAPTERS[c-1].topics.find(t=>n>=t[3]&&n<t[3]+t[2]);
  return{id:x.id,ch:c,topic:t[0],topicName:t[1],page:x.p,stem:x.q,o:x.o,w:x.w,k:x.k,cap:x.c,fig:x.f&&`data/fig/${x.id}.webp`};})).catch(e=>{delete cache[c];throw e;});
const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]];}return a;};
const topic=s=>CHAPTERS[s.ch-1].topics.find(t=>t[0]==s.topic);
const sum=c=>c.topics.reduce((a,t)=>a+t[2],0);
const has=(s,id)=>{const[c,n]=id.split('.').map(Number);if(!s.ch)return true;if(c!=s.ch)return false;if(!s.topic)return true;const t=topic(s);return n>=t[3]&&n<t[3]+t[2];};
/** كم سؤالًا في هذا التصنيف */
export const available=s=>s.ids?s.ids.length:s.topic?topic(s)[2]:s.ch?sum(CHAPTERS[s.ch-1]):CHAPTERS.reduce((a,c)=>a+sum(c),0);
/** كم سؤالًا من هذا التصنيف أجاب عنه اللاعب من قبل */
export const answered=(s,seen)=>s.ids?0:seen.filter(id=>has(s,id)).length;
/** scope = {} للكل، أو {ch}، أو {ch,topic}، أو {ids}. نقدّم ما لم يره اللاعب من قبل. */
export async function draw(s,n,seen=[]){
  const chs=s.ids?[...new Set(s.ids.map(i=>+i.split('.')[0]))]:s.ch?[s.ch]:CHAPTERS.map(c=>c.id),old=new Set(seen);
  const all=(await Promise.all(chs.map(load))).flat().filter(x=>s.ids?s.ids.includes(x.id):has(s,x.id));
  return mix(all).sort((a,b)=>old.has(a.id)-old.has(b.id)).slice(0,n);
}
/** الأسئلة بأرقامها وبترتيبها، لإكمال جولة محفوظة */
export async function exact(ids){const all=new Map((await Promise.all([...new Set(ids.map(i=>+i.split('.')[0]))].map(load))).flat().map(x=>[x.id,x]));return ids.map(i=>all.get(i)).filter(Boolean);}
