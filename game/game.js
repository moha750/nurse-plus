import {createLook} from './look2/look.js';
import {CHAPTERS} from './catalog.js';
import {draw,available,answered,DEMO} from './questions.js';
const $=i=>document.getElementById(i),rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.random()*a.length|0],clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),damp=(a,b,k,dt)=>b+(a-b)*Math.exp(-k*dt);
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
const LANE=1.95,PASS=62.5,TIME=30,JUMP=.684,SLIDE=.78,BRAKE=9,GAP=110;
const store={get(k,d){try{return JSON.parse(localStorage.getItem('npq-'+k))??d;}catch{return d;}},set(k,v){try{localStorage.setItem('npq-'+k,JSON.stringify(v));}catch{}}};
let L,mode='load',G=null,who='f',scope={},openCh=null,len=10,paused=false,last=0;

/* ---------- صوت ---------- */
let AC,mute=store.get('mute',false);const tone=(f,d,v=.12,type='sine',to=f,at=0)=>{if(!AC||mute)return;const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+at;o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+d);};
const sfx={coin:n=>{tone(740*2**((n%6)/12),.09,.07);tone(1110*2**((n%6)/12),.16,.06,'sine',undefined,.05);},step:()=>tone(120,.05,.05,'triangle',60),jump:()=>tone(260,.2,.07,'sine',520),slide:()=>tone(300,.28,.05,'sawtooth',90),hit:()=>tone(150,.3,.2,'square',50),ok:()=>[523,659,784,1046].forEach((f,i)=>tone(f,.22,.09,'sine',f,i*.08)),no:()=>[330,247].forEach((f,i)=>tone(f,.3,.1,'triangle',f,i*.14)),bell:()=>[880,660].forEach((f,i)=>tone(f,.4,.07,'sine',f,i*.16)),tap:()=>tone(520,.1,.06)};

/* ---------- الشاشات ---------- */
const show=id=>['hud','menu','pick','end'].forEach(k=>$(k).classList.toggle('off',k!=id));
const say=(s,ms=1700)=>{$('say').textContent=s;$('say').classList.add('on');clearTimeout(say.h);say.h=setTimeout(()=>$('say').classList.remove('on'),ms);};
const sheet=on=>$('sheet').classList.toggle('off',!on);
function menu(){mode='menu';sheet(false);L.reset();show('menu');}
function sel(k){who=k;$('pw').setAttribute('aria-pressed',k=='f');$('pm').setAttribute('aria-pressed',k=='m');L.select(k);if(mode=='menu')sfx.tap();}

/* ---------- اختيار التصنيف ---------- */
const chap=i=>CHAPTERS[i-1],same=(a,b)=>JSON.stringify(a)==JSON.stringify(b);
const name=s=>s.ids?'أخطائي':s.topic?chap(s.ch).topics.find(t=>t[0]==s.topic)[1]:s.ch?chap(s.ch).ar:'كل الأسئلة';
function cat(s,title,sub,n,o={}){const b=el('button','cat '+(o.c||''));b.append(el('b','',title),el('small','',sub),el('em','',n));if(o.color)b.style.setProperty('--c',o.color);b.setAttribute('aria-pressed',!!s&&same(s,scope));b.onclick=()=>{sfx.tap();if(len=='all')len=10;if(o.open){openCh=o.open;scope={ch:o.open};picker(1);}else{scope=s;picker();}};return b;}
const count=n=>{const m=n%100,d=(a,b)=>DEMO?a+' '+b:a;return n==1?d('سؤال واحد','تجريبي'):n==2?d('سؤالين','تجريبيين'):n+' '+(m>2&&m<11?d('أسئلة','تجريبية'):m>10?d('سؤالًا','تجريبيًا'):d('سؤال','تجريبي'));};
function picker(top){
  mode='pick';show('pick');const P=$('plist');P.replaceChildren();
  if(openCh){const c=chap(openCh);$('ptitle').textContent=c.ar;P.append(cat({ch:c.id},'الفصل كاملًا',c.topics.length+' موضوعًا',c.topics.reduce((a,t)=>a+t[2],0),{color:c.c}));
    for(const[t,n,k]of c.topics)P.append(cat({ch:c.id,topic:t},n,'Topic '+t,k,{color:c.c,c:'en'}));
    if(DEMO)P.prepend(el('p','note','الأعداد من فهرس الكتاب. الأسئلة في هذه المعاينة تجريبية، وليست من الكتاب.'));}
  else{$('ptitle').textContent='ماذا تراجع اليوم؟';
    if(DEMO)P.append(el('p','note','الأعداد من فهرس الكتاب. الأسئلة في هذه المعاينة تجريبية، وليست من الكتاب.'));
    P.append(cat({},'كل الأسئلة','من جميع الفصول',CHAPTERS.reduce((a,c)=>a+c.topics.reduce((x,t)=>x+t[2],0),0).toLocaleString('en'),{c:'all'}));
    const w=store.get('wrong',[]);if(w.length&&available({ids:w}))P.append(cat({ids:w},'أخطائي','أسئلة أخطأت فيها ولم تصححها بعد',w.length,{color:'#b3261e'}));
    for(const c of CHAPTERS)P.append(cat(null,c.ar,c.en+' · '+c.topics.length+' topics',c.topics.reduce((a,t)=>a+t[2],0),{color:c.c,open:c.id}));}
  if(top)P.scrollTop=0;
  // كم سؤالًا في هذه الجولة: يوضح أن العدد طول جولة واحدة، وليس كل ما في التصنيف
  const av=available(scope),was=answered(scope,store.get('seen',[])),S=$('len'),opts=[5,10,20].filter(n=>n<av).concat(av),what=count(av),eff=len=='all'||len>=av?'all':len;
  picker.n=eff=='all'?av:eff;S.replaceChildren();$('lenq').textContent=opts.length>1?'كم سؤالًا في هذه الجولة؟':'أسئلة هذه الجولة';
  for(const n of opts){const k=n==av?'all':n,b=el('button','',k=='all'?`الكل (${av.toLocaleString('en')})`:n);b.setAttribute('role','radio');b.setAttribute('aria-checked',k==eff);b.setAttribute('aria-label',n+' أسئلة');b.onclick=()=>{len=k;sfx.tap();picker();};S.append(b);}
  $('lenh').textContent=scope.ids?'أسئلة أخطأت فيها سابقًا، وتخرج من القائمة حين تجيب عنها صح.':(was?`أجبت عن ${was} من ${what} هنا.`:`المتاح هنا: ${what}.`)+(opts.length>1?' كل جولة تبدأ بما لم يمر عليك، فتكملها على جولات.':DEMO&&scope.ch?' في النسخة النهائية تختار 5 أو 10 أو 20 أو الكل.':'');
  $('run').textContent='انطلق: '+(scope.topic?'موضوع واحد':name(scope));
}
$('pback').onclick=()=>{if(openCh){openCh=null;scope={};picker(1);}else menu();};

/* ---------- المناوبة ---------- */
const hearts=n=>n>20?5:n>10?4:3;
const HP='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.5 2.5 12 2.5 8.4A5 5 0 0 1 12 6.2a5 5 0 0 1 9.5 2.2C21.500 12 19 15.500 12 21z" fill="#ff6aa9"/></svg>';
function hud(){$('hp').innerHTML=[...Array(G.max).keys()].map(i=>i<G.hp?HP:HP.replace('<svg','<svg class="x"')).join('');$('hp').classList.toggle('many',G.max>4);$('hp').setAttribute('aria-label','القلوب '+G.hp);$('coins').textContent=G.coins;$('qn').textContent=G.log.length+' / '+G.qs.length;}
async function start(s=scope,n=picker.n||10){
  try{AC=AC||new(window.AudioContext||webkitAudioContext)();AC.resume();}catch{}
  $('run').disabled=true;const was=$('run').textContent;$('run').textContent='نجهّز الأسئلة…';let qs;try{qs=await draw(s,n,store.get('seen',[]));}catch{say('تعذّر تحميل الأسئلة. تأكد من الاتصال وحاول مرة أخرى.',3500);return;}finally{$('run').disabled=false;$('run').textContent=was;}
  if(!qs.length)return;L.reset();
  G={qs,scope:s,log:[],items:[],z:0,x:0,lane:0,y:0,vy:0,air:0,slide:0,sp:0,max:hearts(qs.length),hp:hearts(qs.length),coins:0,inv:0,next:-26,stepT:0,chase:0,act:'run',wait:0,after:null,top:0,station:0};
  G.station=L.nextStation(0,85);ready(qs[0]);ready(qs[1]);mode='run';show('hud');sheet(false);hud();if(!store.get('hint',0)){say('تفادَ العوائق حتى تصل إلى محطة التمريض. لكل سؤال 30 ثانية',3200);store.set('hint',1);}
}
/* العوائق: نترك مساحة خالية قبل المحطة وبعدها */
const drop=(k,l,z,y=0)=>{if(z<G.station+15&&z>G.station-13)return;const o=L.spawn(k);o.x=l*LANE;o.y=y;o.z=z;G.items.push({k,l,z,y,o});};
const plus=(l,z,n,arc)=>{for(let i=0;i<n;i++)drop('plus',l,z-i*1.7,arc?.95+Math.sin(i/(n-1)*Math.PI)*1.25:.95);};
function spawn(){while(G.next>G.z-72){const z=G.next,l=pick([-1,0,1]),r=Math.random(),o=[-1,0,1].filter(a=>a!=l);
  if(-z<50)plus(l,z,6);
  else if(r<.24){drop('low',l,z);plus(l,z+3.4,5,true);if(Math.random()<.6)drop(pick(['bed','cart']),pick(o),z-1);}
  else if(r<.44){drop('high',l,z);for(let i=0;i<4;i++)drop('plus',l,z+2.5-i*1.7,.55);if(Math.random()<.6)drop('cart',pick(o),z);}
  else if(r<.78){drop('bed',o[0],z);drop(pick(['cart','bed']),o[1],z-pick([0,0,4]));plus(l,z+2,5);}
  else if(r<.9){for(const a of[-1,0,1])drop(a==l?'low':pick(['high','cart']),a,z);plus(l,z+3.4,5,true);}
  else plus(l,z,7);
  G.next-=rnd(15,19)+G.sp*.35;}}
const free=()=>mode=='run'&&!paused&&!G.brake&&!G.over;
const act={left(){if(G.lane>-1)G.lane--;},right(){if(G.lane<1)G.lane++;},up(){if(!G.air){G.air=1e-4;G.slide=0;G.vy=5.5;sfx.jump();}},down(){if(G.air)G.vy=-9;if(!G.slide){G.slide=SLIDE;sfx.slide();}}};
function lose(){G.hp--;hud();sfx.hit();if(navigator.vibrate)navigator.vibrate(60);}
function crash(){lose();G.inv=1.6;G.sp*=.45;G.hit=.25;$('hurt').style.opacity=.75;setTimeout(()=>$('hurt').style.opacity=0,130);if(G.hp<=0)over('caught');}
function over(how){G.over=how;G.wait=how=='caught'?3.4:2.7;G.act=how;G.brake=0;$('sheet').classList.add('off');$('qn').textContent=G.log.length+' / '+G.qs.length;if(how=='win')sfx.ok();else sfx.no();}

/* ---------- محطة السؤال ---------- */
const ready=q=>{if(q?.fig)new Image().src=q.fig;}; // تجهيز صورة السؤال القادم قبل بدء المؤقت
const AB='ABCDEFGH',img=(q,box)=>{if(!q.fig)return;const b=el('button','figb');b.setAttribute('aria-label','تكبير الصورة');const i=el('img');i.src=q.fig;i.alt='صورة السؤال';b.append(i);b.onclick=()=>{$('zoom').firstChild.src=q.fig;$('zoom').classList.remove('off');};box.append(b);if(q.cap)box.append(el('p','cap en',q.cap));};
const clock=()=>{const t=Math.min(TIME,Math.max(0,ask.left)),c=$('clock');if(!c)return;const n=Math.ceil(t);if(c.dataset.n!=n){c.dataset.n=n;c.lastChild.textContent=n;c.classList.toggle('low',n<=10);c.classList.toggle('last',n<=5);if(n<=5&&n>0)tone(880,.07,.06,'triangle');}c.firstChild.firstChild.style.transform=`scaleX(${t/TIME})`;};
$('zoom').onclick=()=>$('zoom').classList.add('off');
function head(q,no){const c=chap(q.ch),m=el('div','meta'),b=el('span','badge',c.ar);b.style.background=c.c;m.append(b);if(q.demo)m.append(el('span','demo','تجريبي'));m.append(el('span','',no));return m;}
function ask(){
  const q=G.qs[G.log.length],B=$('qbox'),F=$('qfoot'),multi=q.k.length>1,chosen=new Set(),t0=performance.now();mode='station';G.act='idle';document.body.classList.add('st');$('say').classList.remove('on');sfx.bell();
  const C=el('div','clock'),bar=el('p');bar.append(el('i'));C.id='clock';C.setAttribute('role','timer');C.setAttribute('aria-label','الوقت المتبقي بالثواني');C.append(bar,el('b','',TIME));$('qtime').replaceChildren(C);
  B.replaceChildren(head(q,`سؤال ${G.log.length+1} من ${G.qs.length}`),el('p','stem en',q.stem));F.replaceChildren();img(q,B);B.scrollTop=0;
  const O=q.o.map((t,i)=>{const b=el('button','opt en');b.append(el('i','',AB[i]),el('span','',t));b.onclick=()=>choose(i);B.append(b);return b;});
  let go;if(multi){go=el('button','go','أكّد إجابتي');go.disabled=true;go.onclick=()=>settle();F.append(go);}
  const choose=i=>{if(G.log.at(-1)?.q==q||performance.now()-t0<550)return;if(!multi){chosen.add(i);return settle();}chosen.has(i)?chosen.delete(i):chosen.add(i);O[i].classList.toggle('sel');O[i].setAttribute('aria-pressed',chosen.has(i));go.disabled=!chosen.size;sfx.tap();};
  function settle(late){
    ask.left=0;ask.late=null;$('zoom').classList.add('off');$('qtime').replaceChildren();const ok=chosen.size==q.k.length&&q.k.every(k=>chosen.has(k));G.log.push({q,a:[...chosen],ok,late:!!late});
    let extra='';if(ok){if(G.hp<G.max){G.hp++;extra='عاد لك قلب، وابتعدت المشرفة';}sfx.ok();}else{lose();extra=G.hp>0?(G.hp==1?'آخر قلب، المشرفة خلفك مباشرة':'المشرفة اقتربت منك'):'';sfx.no();}
    G.act=ok?'right':'wrong';hud();
    O.forEach((b,i)=>{b.disabled=true;b.classList.remove('sel');const k=q.k.includes(i),c=chosen.has(i);if(k)b.classList.add('ok');else if(c)b.classList.add('no');if((k||c)&&q.w[i])b.lastChild.append(el('small','',q.w[i]));});
    const v=el('p','verdict '+(ok?'g':'b'),ok?'إجابة صحيحة':late?'انتهى الوقت':'إجابة خاطئة');if(extra)v.append(el('span','',extra));
    const nx=el('button','go',G.hp<=0?'التالي':G.log.length==G.qs.length?'أنهِ المناوبة':'أكمل الركض');nx.onclick=leave;F.replaceChildren(v,nx);nx.focus({preventScroll:true});
    const w=store.get('wrong',[]).filter(x=>x!=q.id);if(!ok)w.push(q.id);store.set('wrong',w.slice(-1700));store.set('seen',[...store.get('seen',[]).filter(x=>x!=q.id),q.id].slice(-2000));
    (O[ok||late?q.k[0]:[...chosen].find(i=>!q.k.includes(i))??q.k[0]]).scrollIntoView({block:'nearest'});
  }
  // السؤال الطويل يأخذ مساحة أكبر كي لا يضيع الوقت في التمرير
  const big=$('sheet').classList;big.remove('tall');big.toggle('long',q.stem.length+q.o.join('').length>330);if(B.scrollHeight>B.clientHeight+4)big.add('tall');
  ask.key=i=>O[i]&&choose(i);ask.left=TIME+.5;ask.late=()=>settle(true);clock();sheet(true);
}
function leave(){ask.key=null;document.body.classList.remove('st');if(G.hp<=0)return mode='run',over('caught');if(G.log.length==G.qs.length)return mode='run',over('win');
  ready(G.qs[G.log.length+1]);sheet(false);mode='run';G.brake=0;G.act='go';G.sp=1;G.station=L.nextStation(G.z,GAP);G.next=Math.min(G.next,G.z-13);}

/* ---------- النتيجة والتصحيح ---------- */
function result(){
  mode='end';document.body.classList.remove('st');ask.key=ask.late=null;show('end');sheet(false);const g=G,win=g.over=='win',n=g.log.length,c=g.log.filter(x=>x.ok).length,bad=g.log.filter(x=>!x.ok),p=n?Math.round(c/n*100):0,B=$('ebody'),F=$('efoot');B.replaceChildren();B.scrollTop=0;
  const H=el('div','hero'+(win?' win':'')),R=el('div','ring'),T=el('div');R.style.setProperty('--p',p+'%');R.append(el('b','',p+'%'));
  T.append(el('h1','',win?'أنهيت المناوبة!':g.over=='caught'?'ليش ما ذاكرت؟':'أوقفت المناوبة'),
    el('p','',n?`${c} صحيحة من ${n}`+(win?'':' أجبت عنها'):'لم تصل إلى أول سؤال'),
    el('p','',!n?'تفادَ العوائق حتى تصل إلى محطة التمريض':win?(p>=PASS?'فوق درجة النجاح 62.5%':'وصلت، لكنك تحت درجة النجاح 62.5%'):g.over=='caught'?'لحقت بك المشرفة قبل نهاية المناوبة':'هذه نتيجة ما أجبت عنه'));H.append(R,T);B.append(H);
  if(n){const by=new Map(),one=!!g.scope.ch&&!DEMO;for(const x of g.log){const k=one?x.q.topicName:x.q.ch,v=by.get(k)||[0,0,x.q.ch];v[1]++;v[0]+=x.ok;by.set(k,v);}
    B.append(el('h2','','نتيجتك في كل تصنيف'));for(const[k,[a,b,ch]]of[...by].sort((x,y)=>x[1][0]/x[1][1]-y[1][0]/y[1][1])){const r=el('div','br'),d=el('div'),t=el('p'),i=el('i');d.append(el('span','',one?k:chap(k).ar),el('b','',a+' / '+b));i.style.cssText=`width:${Math.max(a/b*100,3)}%;background:${chap(ch).c}`;t.append(i);r.append(d,t);B.append(r);}
    B.append(el('h2','',bad.length?`أخطاؤك وتصحيحها (${bad.length})`:'لا أخطاء في هذه المناوبة'));
    for(const x of bad){const q=x.q,m=el('article','mist');m.append(head(q,''),el('p','stem en',q.stem));img(q,m);
      q.o.forEach((t,i)=>{const k=q.k.includes(i),y=x.a.includes(i),o=el('div','opt en'+(k?' ok':y?' no':'')),s=el('span');if(k||y)s.append(el('span','tag',k?(y?'إجابتك، وهي صحيحة':'الإجابة الصحيحة'):'إجابتك'),el('br'));s.append(t,el('small','',q.w[i]||''));o.append(el('i','',AB[i]),s);m.append(o);});
      if(x.late)m.append(el('p','pg late','انتهى الوقت قبل أن تجيب'));m.append(el('p','pg',q.page?`راجعها في الكتاب: صفحة ${q.page}، موضوع \u2068${q.topicName}\u2069`:'في النسخة النهائية يظهر هنا رقم صفحتها في الكتاب'));B.append(m);}}
  F.replaceChildren();const again=el('button','go',bad.length?`أعد أخطائي (${bad.length})`:'مناوبة جديدة');again.onclick=()=>bad.length?start({ids:bad.map(x=>x.q.id)},bad.length):start(g.scope.ids?{}:g.scope,g.scope.ids?10:g.qs.length);
  const two=el('div','two'),a=el('button','alt','مناوبة جديدة'),b=el('button','alt','غيّر التصنيف');a.onclick=()=>start(g.scope.ids?{}:g.scope,g.scope.ids?10:g.qs.length);b.onclick=()=>{L.reset();openCh=null;scope={};picker(1);};
  if(bad.length)two.append(a,b);else{two.style.gridTemplateColumns='1fr';two.append(b);}F.append(again,two);
}

/* ---------- الإيقاف المؤقت ---------- */
function hold(on){if(on&&(mode!='run'&&mode!='station'||G.over))return;paused=on;$('paused').classList.toggle('cover',mode=='station');$('paused').classList.toggle('off',!on);if(on)$('resume').focus();}
$('pause').onclick=()=>hold(true);$('resume').onclick=()=>hold(false);$('quit').onclick=()=>{hold(false);G.over='quit';result();};
const muted=()=>{$('mute').textContent=mute?'شغّل الصوت':'كتم الصوت';$('mute').setAttribute('aria-pressed',mute);};$('mute').onclick=()=>{mute=!mute;store.set('mute',mute);muted();};muted();
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(mode=='run'||mode=='station'&&ask.late))hold(true);});

/* ---------- التحكم ---------- */
const keys={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',a:'left',d:'right',w:'up',s:'down',' ':'up'};
addEventListener('keydown',e=>{if(e.key=='Escape'){if(!$('zoom').classList.contains('off'))$('zoom').classList.add('off');else hold(!paused);return;}if(e.repeat||paused)return;
  const k=keys[e.key];if(mode=='station'&&ask.key){const i=/^[1-8]$/.test(e.key)?e.key-1:AB.indexOf(e.key.toUpperCase());if(i>=0&&e.key.length==1)ask.key(i);}else if(free()&&k){e.preventDefault();act[k]();}else if(mode=='menu'&&(k=='left'||k=='right'))sel(k=='left'?'m':'f');});
let sx=null,sy,sd;$('cv').addEventListener('pointerdown',e=>{sx=e.clientX;sy=e.clientY;sd=0;});$('hud').addEventListener('pointerdown',e=>{sx=e.clientX;sy=e.clientY;sd=0;});
addEventListener('pointermove',e=>{if(sd||sx==null||!free())return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.max(Math.abs(dx),Math.abs(dy))<26)return;sd=1;act[Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down')]();});
addEventListener('pointerup',()=>{sx=null;});addEventListener('pointercancel',()=>{sx=null;});
$('cv').addEventListener('click',e=>{if(mode=='menu')sel(e.clientX>innerWidth/2?'f':'m');});
addEventListener('touchmove',e=>{if(!e.target.closest?.('.scroll,.body'))e.preventDefault();},{passive:false});
$('go').onclick=()=>{openCh=null;scope={};picker(1);};$('run').onclick=()=>start();$('pw').onclick=()=>sel('f');$('pm').onclick=()=>sel('m');

/* ---------- الحلقة ---------- */
function update(dt){const g=G;
  if(g.over){g.wait-=dt;g.sp=damp(g.sp,0,6,dt);g.y=Math.max(0,g.y-6*dt);g.z-=g.sp*dt;if(g.wait<=0)result();return;}
  if(mode!='run')return;
  const top=Math.min(11+-g.z*.004,16),d=g.z-g.station;
  if(!g.brake&&d<BRAKE&&!g.air){g.brake=Math.max(g.sp,4);g.lane=0;g.slide=0;}
  if(g.brake)g.sp=Math.max(.8,g.brake*Math.sqrt(clamp(d/BRAKE,0,1)));else g.sp=damp(g.sp,top,1.8,dt);
  g.z-=g.sp*dt;if(g.brake&&g.z<=g.station+.04){g.z=g.station;g.sp=0;ask();return;}
  g.inv=Math.max(0,g.inv-dt);g.hit=Math.max(0,(g.hit||0)-dt);g.x=damp(g.x,g.lane*LANE,g.brake?6:13,dt);
  if(g.air){g.air+=dt;g.vy-=(g.vy<0?20:15)*dt;g.y+=g.vy*dt;if(g.y<=0){g.y=0;g.air=0;sfx.step();}}
  if(g.slide&&!g.air)g.slide=Math.max(0,g.slide-dt);
  if(!g.air&&!g.slide&&g.sp>4){g.stepT+=dt*g.sp*.29;if(g.stepT>1){g.stepT=0;sfx.step();}}
  g.act=g.air?'jump':g.slide?'slide':g.brake?'stop':g.hit?'hit':'run';
  spawn();
  for(const i of g.items){if(i.dead)continue;const dz=i.z-g.z,dx=Math.abs(i.l*LANE-g.x);
    if(i.k=='plus'){if(Math.abs(dz)<.75&&dx<.85&&Math.abs(i.y-(g.y+.85))<1.05){i.dead=1;g.coins++;$('coins').textContent=g.coins;sfx.coin(g.coins);}}
    else if(!g.inv){const h=i.k=='bed'?1.05:i.k=='cart'?.45:.22,w=i.k=='high'||i.k=='low'?.95:.86;if(Math.abs(dz)<h&&dx<w&&!(i.k=='low'?g.y>.42:i.k=='high'?g.slide>0:i.k=='cart'?g.y>.8:false)){crash();if(g.over)break;}}}
  g.items=g.items.filter(i=>{if(i.dead||i.z>g.z+7){i.o.free();return false;}return true;});
}
function step(dt,real=dt){
  if(paused)return;if(mode=='station'&&ask.late){ask.left-=real;clock();if(ask.left<=0)ask.late();}if(G&&(mode=='run'||mode=='station'))update(dt);
  if(mode=='end'||mode=='pick'&&(step.idle=(step.idle||0)+dt)>.6)return; // الصفحة تغطي المشهد، فلا نرسم
  if(mode!='pick')step.idle=0;
  if(mode=='menu'||mode=='pick'||!G)return L.frame(dt,{mode:'menu',x:0,y:0,z:0,speed:0,act:'idle',u:0,chase:0,visible:true});
  const g=G;if(mode!='station')g.chase=damp(g.chase,(g.max-g.hp)/g.max,2.5,dt);
  L.frame(dt,{mode,x:g.x,y:g.y,z:g.z,speed:g.sp,act:g.act,u:g.air?clamp(g.air/JUMP,0,1):g.slide?1-g.slide/SLIDE:0,chase:g.chase,visible:!(g.inv>0&&!g.over&&(g.inv*12|0)%2)});
}
const loop=now=>{const dt=Math.min((now-last)/1000||.016,.05);const real=Math.min((now-last)/1000||.016,1);last=now;if(!window.FREEZE)step(dt,real);requestAnimationFrame(loop);};
addEventListener('resize',()=>L?.resize());
createLook($('cv'),{base:'look2/',onProgress:p=>$('pb').style.width=p*94+6+'%'}).then(l=>{L=l;menu();sel(who);$('load').classList.add('off');requestAnimationFrame(loop);window.READY=1;window.DBG={step,start,act,L,get G(){return G;},get mode(){return mode;}};}).catch(e=>{console.error(e);$('lerr').textContent='تعذّر تحميل اللعبة. حدّث الصفحة أو جرّب متصفحًا آخر.';});
