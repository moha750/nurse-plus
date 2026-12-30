import {createLook} from './look2/look.js';
import * as T from './look2/three.js';
import {CHAPTERS} from './catalog.js';
import {draw,exact,available,answered,DEMO} from './questions.js?v=4';
import * as Me from './player.js?v=4';
const $=i=>document.getElementById(i),rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.random()*a.length|0],clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),damp=(a,b,k,dt)=>b+(a-b)*Math.exp(-k*dt);
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
const LANE=1.95,PASS=62.5,TIME=30,JUMP=.684,SLIDE=.78,SLOW=3,GAP=110; // SLOW: سرعة الركض أثناء السؤال (متر في الثانية)
const store={get(k,d){try{return JSON.parse(localStorage.getItem('npq-'+k))??d;}catch{return d;}},set(k,v){try{localStorage.setItem('npq-'+k,JSON.stringify(v));}catch{}}};
let L,mode='load',G=null,who='f',scope={},openCh=null,len=10,paused=false,last=0;

/* ---------- صوت ---------- */
let AC,mute=store.get('mute',false);const tone=(f,d,v=.12,type='sine',to=f,at=0)=>{if(!AC||mute)return;const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+at;o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+d);};
const sfx={coin:n=>{tone(740*2**((n%6)/12),.09,.07);tone(1110*2**((n%6)/12),.16,.06,'sine',undefined,.05);},step:()=>tone(120,.05,.05,'triangle',60),jump:()=>tone(260,.2,.07,'sine',520),slide:()=>tone(300,.28,.05,'sawtooth',90),hit:()=>tone(150,.3,.2,'square',50),ok:()=>[523,659,784,1046].forEach((f,i)=>tone(f,.22,.09,'sine',f,i*.08)),no:()=>[330,247].forEach((f,i)=>tone(f,.3,.1,'triangle',f,i*.14)),bell:()=>[880,660].forEach((f,i)=>tone(f,.4,.07,'sine',f,i*.16)),tap:()=>tone(520,.1,.06)};

/* ---------- الشاشات ---------- */
const show=id=>['hud','menu','pick','join','me','end'].forEach(k=>$(k).classList.toggle('off',k!=id));
const say=(s,ms=1700)=>{$('say').textContent=s;$('say').classList.add('on');clearTimeout(say.h);say.h=setTimeout(()=>$('say').classList.remove('on'),ms);};
const sheet=on=>$('sheet').classList.toggle('off',!on);
function menu(){if(!Me.me)return joinPage();mode='menu';G=null;document.body.classList.remove('st');sheet(false);clearGate();L.reset();greet();show('menu');}
function greet(){const o=Me.open();$('mine').textContent=Me.me.name+' · سجلي';$('cont').classList.toggle('off0',!o);$('go').className=o?'alt':'go';$('go').textContent=o?'مناوبة جديدة':'ابدأ المناوبة';if(o)$('cont').textContent=`أكمل مناوبتك: سؤال ${o.log.length+1} من ${o.ids.length}`;}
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
    const w=Me.wrong();if(w.length&&available({ids:w}))P.append(cat({ids:w},'أخطائي','أسئلة أخطأت فيها ولم تصححها بعد',w.length,{color:'#b3261e'}));
    for(const c of CHAPTERS)P.append(cat(null,c.ar,c.en+' · '+c.topics.length+' topics',c.topics.reduce((a,t)=>a+t[2],0),{color:c.c,open:c.id}));}
  if(top)P.scrollTop=0;
  // كم سؤالًا في هذه الجولة: يوضح أن العدد طول جولة واحدة، وليس كل ما في التصنيف
  const av=available(scope),was=answered(scope,Me.seen()),S=$('len'),opts=[5,10,20].filter(n=>n<av).concat(av),what=count(av),eff=len=='all'||len>=av?'all':len;
  picker.n=eff=='all'?av:eff;S.replaceChildren();$('lenq').textContent=opts.length>1?'كم سؤالًا في هذه الجولة؟':'أسئلة هذه الجولة';
  for(const n of opts){const k=n==av?'all':n,b=el('button','',k=='all'?`الكل (${av.toLocaleString('en')})`:n);b.setAttribute('role','radio');b.setAttribute('aria-checked',k==eff);b.setAttribute('aria-label',n+' أسئلة');b.onclick=()=>{len=k;sfx.tap();picker();};S.append(b);}
  $('lenh').textContent=scope.ids?'أسئلة أخطأت فيها سابقًا، وتخرج من القائمة حين تجيب عنها صح.':(was?`أجبت عن ${was} من ${what} هنا.`:`المتاح هنا: ${what}.`)+(opts.length>1?' كل جولة تبدأ بما لم يمر عليك، فتكملها على جولات.':DEMO&&scope.ch?' في النسخة النهائية تختار 5 أو 10 أو 20 أو الكل.':'');
  $('run').textContent='انطلق: '+(scope.topic?'موضوع واحد':name(scope));
}
$('pback').onclick=()=>{if(openCh){openCh=null;scope={};picker(1);}else menu();};

/* ---------- الدخول بالاسم أو بالرمز ---------- */
const WHY={bad_name:'اكتب اسمًا من حرفين إلى 30 حرفًا.',bad_code:'لم نجد هذا الرمز. تأكد من كتابته كما وصلك.',need_code:'اللعبة تحتاج رمزًا للدخول. اكتب الرمز الذي وصلك.',need_name:'الرمز صحيح. اكتب اسمك لتبدأ به.',offline:'لا يوجد اتصال الآن. حاول مرة أخرى بعد قليل.',busy:'الدخول مزدحم الآن. حاول بعد دقائق.'};
let jm='name';
function joinPage(kind='name',why=''){
  jm=kind;mode='join';show('join');const code=kind!='name',both=kind=='both';
  $('jtitle').textContent=kind=='code'?'أكمل من حيث وقفت':'بأي اسم تلعب؟';$('jsub').textContent=kind=='code'?'اكتب رمزك، فيعود سجلك وإحصائياتك على هذا الجهاز.':'نحفظ باسمك تقدمك وإحصائياتك، فتكمل من حيث وقفت. يكفي اسمك الأول.';
  for(const[k,on]of[['jnl',kind!='code'],['jname',kind!='code'],['jcl',code],['jcode',code]])$(k).classList.toggle('off0',!on);
  $('jerr').textContent=WHY[why]||'';$('jgo').textContent=kind=='code'?'أكمل':'ابدأ';$('jalt').textContent=both?'':code?'لاعب جديد؟ ادخل باسمك':'لعبت من قبل؟ ادخل برمزك';
}
$('jalt').onclick=()=>joinPage(jm=='name'?'code':'name');
$('jform').onsubmit=async e=>{e.preventDefault();const name=$('jname').value.trim(),code=jm!='name'?$('jcode').value.trim():'',b=$('jgo'),was=b.textContent;if(b.disabled)return;
  if(jm!='code'&&[...name].length<2)return void($('jerr').textContent=WHY.bad_name);if(jm!='name'&&!code)return void($('jerr').textContent='اكتب رمزك أولًا.');
  b.disabled=true;b.textContent='لحظة…';$('jerr').textContent='';const w=await Me.join(name,code);b.disabled=false;b.textContent=was;
  if(w=='need_code'||w=='need_name')return joinPage('both',w);if(w)return void($('jerr').textContent=WHY[w]||WHY.offline);
  document.activeElement?.blur();$('jcode').value='';if(code){menu();say('أهلًا '+Me.me.name,2200);}else welcome();};
function codeCard(){const c=el('div','code'),v=Me.pretty(Me.me.code),b=el('button','alt','نسخ الرمز');c.append(el('small','','رمزك الشخصي'),el('b','en',v||'يظهر هنا عند عودة الاتصال'));if(v){b.type='button';b.onclick=async()=>{try{await navigator.clipboard.writeText(v);b.textContent='نُسخ';}catch{b.textContent='انسخه يدويًا';}};c.append(b);}c.append(el('p','','به تكمل من جوال آخر أو إذا مُسح المتصفح. احفظه ولا تشاركه.'));return c;}
function welcome(){mode='me';show('me');$('me').classList.add('hi');const B=$('mbody'),go=el('button','go','هيا نبدأ');go.onclick=menu;B.replaceChildren(el('h1','','أهلًا '+Me.me.name),codeCard(),go);B.scrollTop=0;}

/* ---------- سجل اللاعب ---------- */
const TOTAL=CHAPTERS.reduce((a,c)=>a+c.topics.reduce((x,t)=>x+t[2],0),0),pct=(a,b)=>b?Math.round(a/b*100):0;
function barRow(label,val,w,color){const r=el('div','br'),d=el('div'),t=el('p'),i=el('i');d.append(el('span','',label),el('b','',val));i.style.cssText=`width:${w?Math.max(w,2):0}%;background:${color}`;t.append(i);r.append(d,t);return r;}
function mePage(top){
  mode='me';show('me');$('me').classList.remove('hi');const B=$('mbody'),[seen,tries,good]=Me.tally(),p=pct(good,tries);B.replaceChildren();
  const H=el('div','hero'),R=el('div','ring'),T=el('div');R.style.setProperty('--p',p+'%');R.append(el('b','',tries?p+'%':'0%'));T.append(el('h1','',Me.me.name),el('p','',tries?`${good.toLocaleString('en')} إجابة صحيحة من ${tries.toLocaleString('en')}`:'لم تجب عن أي سؤال بعد'),el('p','',`مرّ عليك ${seen.toLocaleString('en')} من ${TOTAL.toLocaleString('en')} سؤال`));H.append(R,T);B.append(H);
  const S=el('div','tiles');for(const[n,t]of[[Me.streak(),'أيام متتالية'],[Me.me.played,'مناوبات لعبتها'],[Me.me.wins,'مناوبات أكملتها']]){const x=el('div');x.append(el('b','',n),el('span','',t));S.append(x);}B.append(S);
  if(tries){
    B.append(el('h2','','ما قطعته من كل فصل'));for(const c of CHAPTERS){const n=c.topics.reduce((a,t)=>a+t[2],0),[a,b,g]=Me.tally(ch=>ch==c.id);B.append(barRow(c.ar,`${a} / ${n}`,a/n*100,c.c),el('p','sub',b?`${pct(g,b)}% من إجاباتك فيه صحيحة`:'لم تبدأه بعد'));}
    const weak=[];for(const c of CHAPTERS)for(const t of c.topics){const[,b,g]=Me.tally((ch,n)=>ch==c.id&&n>=t[3]&&n<t[3]+t[2]);if(b>=3&&g/b<.8)weak.push([g/b,b,c,t]);}
    weak.sort((x,y)=>x[0]-y[0]||y[1]-x[1]);if(weak.length){B.append(el('h2','','ابدأ بهذه المواضيع'),el('p','sub','أقل المواضيع في إجاباتك الصحيحة. اضغط الموضوع لتراجعه.'));for(const[k,b,c,t]of weak.slice(0,5)){const x=el('button','cat en');x.style.setProperty('--c',c.c);x.append(el('b','',t[1]),el('small','',b+' answers'),el('em','',Math.round(k*100)+'%'));x.onclick=()=>{sfx.tap();openCh=c.id;scope={ch:c.id,topic:t[0]};picker(1);};B.append(x);}}
    if(Me.me.recent.length){B.append(el('h2','','آخر المناوبات'));const HOW={win:'أكملتها',caught:'لحقت بك المشرفة',quit:'أوقفتها'};for(const r of Me.me.recent){const x=el('div','rec'),d=el('div');d.append(el('b','',name(r.scope)),el('small','',HOW[r.status]+' · '+new Intl.DateTimeFormat('ar-u-nu-latn',{day:'numeric',month:'long'}).format(new Date(r.at))));x.append(d,el('em','',`${r.good} / ${r.done}`));B.append(x);}}}
  B.append(el('h2','','حسابك'),codeCard());
  const f=el('form','ren'),i=el('input'),s=el('button','alt','غيّر الاسم'),m=el('p','sub');i.value=Me.me.name;i.maxLength=30;i.setAttribute('aria-label','اسمك');f.append(i,s);f.onsubmit=async e=>{e.preventDefault();const v=i.value.trim();if(v==Me.me.name)return;s.disabled=true;const w=await Me.rename(v);s.disabled=false;if(w)m.textContent=WHY[w]||WHY.offline;else{i.blur();mePage();say('تغيّر اسمك إلى '+Me.me.name);}};
  const out=el('button','link','خروج من هذا الجهاز');let sure=0;out.onclick=async()=>{if(!sure){sure=1;out.textContent=Me.me.code?'تأكد أنك حفظت رمزك، ثم اضغط مرة أخرى للخروج':'لم يُحفظ سجلك بعد وسيضيع. اضغط مرة أخرى للخروج';return;}out.disabled=true;if(!await Me.leave(!Me.me.code)){out.disabled=false;out.textContent='آخر إجاباتك لم تُحفظ بعد. اتصل بالإنترنت ثم حاول.';sure=0;return;}$('jname').value='';joinPage();};
  B.append(f,m,out);if(top)B.scrollTop=0;
}
Me.on(why=>{if(mode=='run'||mode=='ask')return;joinPage(why=='need_code'||why=='bad_code'?'both':'name',why);},()=>{if(mode=='menu')greet();else if(mode=='me'&&!$('me').classList.contains('hi'))mePage();else if(mode=='me')welcome();});

/* ---------- المناوبة ---------- */
const hearts=n=>n>20?5:n>10?4:3;
const HP='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C5 15.5 2.5 12 2.5 8.4A5 5 0 0 1 12 6.2a5 5 0 0 1 9.5 2.2C21.500 12 19 15.500 12 21z" fill="#ff6aa9"/></svg>';
function hud(){$('hp').innerHTML=[...Array(G.max).keys()].map(i=>i<G.hp?HP:HP.replace('<svg','<svg class="x"')).join('');$('hp').classList.toggle('many',G.max>4);$('hp').setAttribute('aria-label','القلوب '+G.hp);$('coins').textContent=G.coins;$('qn').textContent=G.log.length+' / '+G.qs.length;}
async function start(s=scope,n=picker.n||10){
  try{AC=AC||new(window.AudioContext||webkitAudioContext)();AC.resume();}catch{}
  $('run').disabled=true;const was=$('run').textContent;$('run').textContent='نجهّز الأسئلة…';let qs;try{qs=await draw(s,n,Me.seen());}catch{say('تعذّر تحميل الأسئلة. تأكد من الاتصال وحاول مرة أخرى.',3500);return;}finally{$('run').disabled=false;$('run').textContent=was;}
  if(!qs.length)return;
  begin(qs,s);Me.began(G);
}
function begin(qs,s,o){
  clearGate();V.k=0;L.reset();const max=o?.max||hearts(qs.length);
  G={qs,scope:s,log:o?o.log.map((x,i)=>({q:qs[i],...x})):[],items:[],z:0,x:0,lane:0,y:0,vy:0,air:0,slide:0,sp:0,max,hp:o?.hp||max,coins:o?.coins||0,inv:0,next:-26,stepT:0,chase:0,act:'run',wait:0,top:0,qz:-85,ask:null};
  ready(qs[G.log.length]);ready(qs[G.log.length+1]);mode='run';show('hud');sheet(false);hud();if(!store.get('hint',0)){say('تفادَ العوائق. وعند السؤال يفرغ الممر، وتجيب باختيار المسار خلال 30 ثانية',4200);store.set('hint',1);}
}
async function resume(){
  const o=Me.open();if(!o)return menu();const b=$('cont'),was=b.textContent;
  try{AC=AC||new(window.AudioContext||webkitAudioContext)();AC.resume();}catch{}
  b.disabled=true;b.textContent='نجهّز الأسئلة…';let qs;try{qs=await exact(o.ids);}catch{b.textContent=was;say('تعذّر تحميل الأسئلة. تأكد من الاتصال وحاول مرة أخرى.',3500);return;}finally{b.disabled=false;}
  if(qs.length!=o.ids.length||mode!='menu')return;begin(qs,o.scope,o);G.id=o.id;say(`أهلًا بعودتك، نكمل من السؤال ${o.log.length+1}`,2600);
}
/* العوائق: لا يوضع شيء بعد نقطة ظهور السؤال، ويعود الوضع بعد الإجابة */
const drop=(k,l,z,y=0)=>{if(z<G.qz+10)return;const o=L.spawn(k);o.x=l*LANE;o.y=y;o.z=z;G.items.push({k,l,z,y,o});};
const plus=(l,z,n,arc)=>{for(let i=0;i<n;i++)drop('plus',l,z-i*1.7,arc?.95+Math.sin(i/(n-1)*Math.PI)*1.25:.95);};
function spawn(){while(G.next>Math.max(G.z-72,G.qz+10)){const z=G.next,l=pick([-1,0,1]),r=Math.random(),o=[-1,0,1].filter(a=>a!=l);
  if(-z<50)plus(l,z,6);
  else if(r<.24){drop('low',l,z);plus(l,z+3.4,5,true);if(Math.random()<.6)drop(pick(['bed','cart']),pick(o),z-1);}
  else if(r<.44){drop('high',l,z);for(let i=0;i<4;i++)drop('plus',l,z+2.5-i*1.7,.55);if(Math.random()<.6)drop('cart',pick(o),z);}
  else if(r<.78){drop('bed',o[0],z);drop(pick(['cart','bed']),o[1],z-pick([0,0,4]));plus(l,z+2,5);}
  else if(r<.9){for(const a of[-1,0,1])drop(a==l?'low':pick(['high','cart']),a,z);plus(l,z+3.4,5,true);}
  else plus(l,z,7);
  G.next-=rnd(15,19)+G.sp*.35;}}
const free=()=>mode=='run'&&!paused&&!G.over;
const act={left(){if(G.lane>-1)G.lane--;},right(){if(G.lane<1)G.lane++;},up(){if(!G.air){G.air=1e-4;G.slide=0;G.vy=5.5;sfx.jump();}},down(){if(G.air)G.vy=-9;if(!G.slide){G.slide=SLIDE;sfx.slide();}}};
function lose(){G.hp--;hud();sfx.hit();if(navigator.vibrate)navigator.vibrate(60);}
function crash(){lose();if(G.hp>0)Me.hurt(G);G.inv=1.6;G.sp*=.45;G.hit=.25;$('hurt').style.opacity=.75;setTimeout(()=>$('hurt').style.opacity=0,130);if(G.hp<=0)over('caught');}
function over(how){clearGate();G.over=how;Me.ended(G,how);G.wait=how=='caught'?3.4:2.7;G.act=how;$('sheet').classList.add('off');$('qn').textContent=G.log.length+' / '+G.qs.length;if(how=='win')sfx.ok();else sfx.no();}

/* ---------- السؤال: الركض يتباطأ، والممر فارغ، والإجابة بالمسار ---------- */
const ready=q=>{if(q?.fig)new Image().src=q.fig;}; // تجهيز صورة السؤال القادم قبل بدء المؤقت
const AB='ABCDEFGH',img=(q,box)=>{if(!q.fig)return;const b=el('button','figb');b.setAttribute('aria-label','تكبير الصورة');const i=el('img');i.onload=()=>fit();i.src=q.fig;i.alt='صورة السؤال';b.append(i);b.onclick=()=>{$('zoom').firstChild.src=q.fig;$('zoom').classList.remove('off');};box.append(b);if(q.cap)box.append(el('p','cap en',q.cap));};
const clock=()=>{const t=Math.min(TIME,Math.max(0,ask.left)),c=$('clock');if(!c)return;const n=Math.ceil(t);if(c.dataset.n!=n){c.dataset.n=n;c.lastChild.textContent=n;c.classList.toggle('low',n<=10);c.classList.toggle('last',n<=5);if(n<=5&&n>0)tone(880,.07,.06,'triangle');}c.firstChild.firstChild.style.transform=`scaleX(${t/TIME})`;};
$('zoom').onclick=()=>$('zoom').classList.add('off');
function head(q,no){const c=chap(q.ch),m=el('div','meta'),b=el('span','badge',c.ar);b.style.background=c.c;m.append(b);if(q.demo)m.append(el('span','demo','تجريبي'));m.append(el('span','',no));return m;}
/* مسارات الإجابة: خط ملوّن على الأرض لكل خيار، ينتهي ببوابة تحمل حرفه */
const LC=['#cfe2fb','#ff6aa9','#ffb21a','#86dba4'];let gate=null;
function clearGate(){if(!gate)return;gate.g.removeFromParent();gate.g.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose();});gate=null;}
function tex(w,h,f){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;}
function makeGate(n,z,length,multi){
  clearGate();const g=new T.Group(),lanes=[],k=multi?1:n,gap=k==1?5.4:k==2?2.6:k==3?LANE:1.5,w=gap-.14;
  const mesh=(geo,map,color,opacity,order)=>{const m=new T.Mesh(geo,new T.MeshBasicMaterial({map,color,opacity,transparent:true,toneMapped:false,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.renderOrder=order;g.add(m);return m;};
  for(let i=0;i<k;i++){const x=(i-(k-1)/2)*gap,col=multi?'#ffb21a':LC[i],ch=multi?'✓':AB[i];
    const letter=(c,X,Y,S,sy)=>{c.save();c.translate(X,Y);c.scale(1,sy);c.font=`800 ${S}px Montserrat,Arial`;c.textAlign='center';c.textBaseline='middle';c.fillText(ch,0,S*.04);c.restore();};
    const floor=tex(128,512,c=>{c.fillStyle='#ffffff66';c.fillRect(0,0,128,512);c.fillStyle='#fff';c.fillRect(0,0,5,512);c.fillRect(123,0,5,512);c.fillStyle='#1a0f2e';letter(c,64,256,multi?40:84,2.6);});floor.wrapT=T.RepeatWrapping;floor.repeat.y=length/7;
    const f=mesh(new T.PlaneGeometry(w,length),floor,col,.6,1);f.rotation.x=-Math.PI/2;f.position.set(x,.015,length/2);
    const veil=mesh(new T.PlaneGeometry(w,1.65),null,col,.3,2);veil.position.set(x,.83,0);
    const sg=mesh(new T.PlaneGeometry(w,.82),tex(256,Math.round(256*.82/w),c=>{const W=256,H=c.canvas.height;c.fillStyle='#fff';c.beginPath();c.roundRect(2,2,W-4,H-4,Math.min(22,H/4));c.fill();c.fillStyle='#1a0f2e';letter(c,W/2,H/2,H*.8,1);}),col,1,3);sg.position.set(x,2.06,.02);
    lanes.push({x,f:f.material,v:veil.material,s:sg.material});}
  g.position.z=z;L._.S.add(g);gate={g,lanes,x:i=>i==null||multi?0:lanes[i].x};
}
const paint=i=>gate?.lanes.forEach((l,j)=>{const on=i==null||i==j;l.f.opacity=i==null?.6:on?.95:.28;l.v.opacity=i==null?.3:on?.5:.12;l.s.opacity=on?1:.5;});
/* الكاميرا أثناء السؤال: أبعد قليلًا، والممر كله تحت لوحة السؤال (أو بجانبها في الشاشة العريضة) */
const V={k:0,at:.5,side:false},E=v=>v*v*(3-2*v);
function frame(){
  const cam=L._.cam,clear=cam.clearViewOffset;cam.clearViewOffset=()=>{if(V.k<=.002)clear.call(cam);};
  L._.cine=(cp,ct,x,y,z)=>{if(V.k<=.002)return;const k=E(V.k),{w,h}=cam.userData,H=2.3,at=V.side?.4:Math.min(V.at+.055,.8),d=clamp(H/(2*Math.tan(cam.fov*Math.PI/360)*Math.max(.95-at,.1)),5,9.5),to=(a,b)=>a+(b-a)*k;
    cp.set(to(cp.x,x*.6),to(cp.y,H),to(cp.z,z+d));ct.set(to(ct.x,x*.6),to(ct.y,H),ct.z);cam.setViewOffset(w,h,V.side?w*.25*k:0,(.5-at)*h*k,w,h);};
}
// السؤال الطويل: نصغّر الخط درجة درجة حتى يظهر كاملًا بلا تمرير
function fit(){if(mode!='ask')return;const B=$('qbox'),S=$('sheet').classList;const C=['c1','c2','c3','c4'];S.remove(...C);for(const c of C){if(B.scrollHeight<=B.clientHeight+2)break;S.remove('c1','c2');S.add(c);}V.side=innerWidth>=innerHeight;V.at=$('sheet').offsetHeight/innerHeight;}
function ask(){
  const q=G.qs[G.log.length],B=$('qbox'),F=$('qfoot'),multi=q.k.length>1,n=q.o.length,chosen=new Set(),t0=performance.now();
  mode='ask';document.body.classList.add('st');$('say').classList.remove('on');sfx.bell();
  const A=G.ask={slot:!multi&&n==3?clamp(G.lane,-1,1)+1:null,z:G.z-SLOW*TIME-2,rush:false,done:false,wait:0};makeGate(n,A.z,SLOW*TIME+9,multi);
  const C=el('div','clock'),bar=el('p'),ps=el('button','qpause');ps.setAttribute('aria-label','إيقاف مؤقت');ps.innerHTML=$('pause').innerHTML;ps.onclick=()=>hold(true);bar.append(el('i'));C.id='clock';C.setAttribute('role','timer');C.setAttribute('aria-label','الوقت المتبقي بالثواني');C.append(bar,ps,el('b','',TIME));$('qtime').replaceChildren(C);
  B.replaceChildren(head(q,`سؤال ${G.log.length+1} من ${G.qs.length}`),el('p','stem en',q.stem));img(q,B);B.scrollTop=0;
  const O=q.o.map((t,i)=>{const b=el('button','opt en'),l=el('i','',AB[i]);if(!multi)l.style.background=LC[i];b.append(l,el('span','',t));b.onclick=()=>choose(i);B.append(b);return b;});
  const go=el('button','go');go.onclick=()=>lock();F.replaceChildren(go);
  const mark=()=>{O.forEach((b,i)=>{const on=multi?chosen.has(i):A.slot==i;b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on);});const some=multi?chosen.size:A.slot!=null;go.disabled=!some;go.textContent=multi?(some?'أكّد إجابتي':'اختر كل الإجابات الصحيحة'):some?`إجابتي ${AB[A.slot]}، انطلق`:'انتقل إلى مسار إجابتك';if(!multi)paint(A.slot);};
  const busy=()=>A.rush||A.done;
  const choose=i=>{if(busy()||swiped||!O[i])return;if(multi)chosen.has(i)?chosen.delete(i):chosen.add(i);else A.slot=i;O[i].scrollIntoView({block:'nearest'});sfx.tap();mark();};
  const lock=()=>{if(busy()||go.disabled||performance.now()-t0<550)return;A.rush=true;go.disabled=true;sfx.slide();};
  const move=d=>{if(busy()||multi)return;const c=A.slot==null?(d<0?Math.floor((n-1)/2):Math.ceil((n-1)/2)):clamp(A.slot+d,0,n-1);if(c!=A.slot)choose(c);};
  function settle(){
    if(A.done)return;A.done=true;if(!multi&&A.slot!=null)chosen.add(A.slot);const late=!chosen.size;$('zoom').classList.add('off');clock();
    const ok=chosen.size==q.k.length&&q.k.every(k=>chosen.has(k));G.log.push({q,a:[...chosen],ok,late});
    let extra='';if(ok){if(G.hp<G.max){G.hp++;extra='عاد لك قلب';}sfx.ok();}else{lose();extra=G.hp>0?(G.hp==1?'آخر قلب، المشرفة خلفك مباشرة':'المشرفة اقتربت منك'):'';sfx.no();}
    hud();O.forEach((b,i)=>{b.disabled=true;b.classList.remove('sel');if(q.k.includes(i))b.classList.add('ok');else if(chosen.has(i))b.classList.add('no');});
    const v=el('p','verdict '+(ok?'g':'b'),ok?'إجابة صحيحة':late?'انتهى الوقت':'إجابة خاطئة');if(extra)v.append(el('span','',extra));F.replaceChildren(v);
    Me.answered(G);
    O[q.k[0]].scrollIntoView({block:'nearest'});A.wait=ok?1.5:2.8;
  }
  mark();fit();
  Object.assign(ask,{key:choose,move,lock,settle,left:TIME+.4});clock();sheet(true);
}
function leave(){ask.key=null;G.ask=null;document.body.classList.remove('st');sheet(false);mode='run';G.lane=clamp(Math.round(G.x/LANE),-1,1);
  if(G.hp<=0)return over('caught');if(G.log.length==G.qs.length)return over('win');
  ready(G.qs[G.log.length+1]);G.qz=G.z-GAP;G.next=G.z-46;}

/* ---------- النتيجة والتصحيح ---------- */
function result(){
  mode='end';document.body.classList.remove('st');ask.key=null;show('end');sheet(false);const g=G,win=g.over=='win',n=g.log.length,c=g.log.filter(x=>x.ok).length,bad=g.log.filter(x=>!x.ok),p=n?Math.round(c/n*100):0,B=$('ebody'),F=$('efoot');B.replaceChildren();B.scrollTop=0;
  const H=el('div','hero'+(win?' win':'')),R=el('div','ring'),T=el('div');R.style.setProperty('--p',p+'%');R.append(el('b','',p+'%'));
  T.append(el('h1','',win?'أنهيت المناوبة!':g.over=='caught'?'ليش ما ذاكرت؟':'أوقفت المناوبة'),
    el('p','',n?`${c} صحيحة من ${n}`+(win?'':' أجبت عنها'):'لم تصل إلى أول سؤال'),
    el('p','',!n?'تفادَ العوائق حتى يظهر السؤال':win?(p>=PASS?'فوق درجة النجاح 62.5%':'وصلت، لكنك تحت درجة النجاح 62.5%'):g.over=='caught'?'لحقت بك المشرفة قبل نهاية المناوبة':'هذه نتيجة ما أجبت عنه'));H.append(R,T);B.append(H);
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
function hold(on){if(on&&(mode!='run'&&mode!='ask'||G.over))return;paused=on;$('paused').classList.toggle('cover',mode=='ask'&&!G.ask.done);$('paused').classList.toggle('off',!on);if(on)$('resume').focus();}
$('pause').onclick=()=>hold(true);$('resume').onclick=()=>hold(false);$('quit').onclick=()=>{hold(false);G.over='quit';Me.ended(G,'quit');result();};
$('keep').onclick=()=>{hold(false);ask.key=null;Me.flush();menu();};
const muted=()=>{$('mute').textContent=mute?'شغّل الصوت':'كتم الصوت';$('mute').setAttribute('aria-pressed',mute);};$('mute').onclick=()=>{mute=!mute;store.set('mute',mute);muted();};muted();
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(mode=='run'||mode=='ask'))hold(true);});

/* ---------- التحكم ---------- */
const keys={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',a:'left',d:'right',w:'up',s:'down',' ':'up'};
addEventListener('keydown',e=>{if(e.target.tagName=='INPUT')return;if(e.key=='Escape'){if(!$('zoom').classList.contains('off'))$('zoom').classList.add('off');else hold(!paused);return;}if(e.repeat||paused)return;
  swiped=false;const k=keys[e.key];if(mode=='ask'){const i=/^[1-8]$/.test(e.key)?e.key-1:AB.indexOf(e.key.toUpperCase());if(e.key.length==1&&i>=0){swiped=false;ask.key(i);}else if(k=='left'||k=='right'||k=='up'){e.preventDefault();steer(k);}else if(e.key=='Enter'&&!e.target.closest?.('button'))ask.lock();}else if(free()&&k){e.preventDefault();act[k]();}else if(mode=='menu'&&(k=='left'||k=='right'))sel(k=='left'?'m':'f');});
let sx=null,sy,sd,swiped=false;const steer=k=>{swiped=false;k=='left'?ask.move(-1):k=='right'?ask.move(1):k=='up'&&ask.lock();};
addEventListener('pointerdown',e=>{swiped=false;const t=e.target;if(mode=='ask'&&!$('zoom').contains(t)||t==$('cv')||$('hud').contains(t)){sx=e.clientX;sy=e.clientY;sd=0;}},true);
addEventListener('pointermove',e=>{if(sd||sx==null||paused||!(mode=='ask'||free()))return;const dx=e.clientX-sx,dy=e.clientY-sy;if(Math.max(Math.abs(dx),Math.abs(dy))<26)return;const k=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');sd=1;
  if(mode!='ask')return act[k]();if($('sheet').contains(e.target)&&(k=='up'||k=='down'))return;steer(k);swiped=true;});
addEventListener('pointerup',()=>{sx=null;});addEventListener('pointercancel',()=>{sx=null;});
$('cv').addEventListener('click',e=>{if(mode=='menu')sel(e.clientX>innerWidth/2?'f':'m');});
addEventListener('touchmove',e=>{if(!e.target.closest?.('.scroll,.body'))e.preventDefault();},{passive:false});
$('go').onclick=()=>{openCh=null;scope={};picker(1);};$('run').onclick=()=>start();$('pw').onclick=()=>sel('f');$('pm').onclick=()=>sel('m');$('cont').onclick=resume;$('mine').onclick=()=>{sfx.tap();mePage(1);};$('mback').onclick=menu;

/* ---------- الحلقة ---------- */
function update(dt){const g=G;
  if(g.over){g.wait-=dt;g.sp=damp(g.sp,0,6,dt);g.y=Math.max(0,g.y-6*dt);g.z-=g.sp*dt;if(g.wait<=0)result();return;}
  if(mode!='run'&&mode!='ask')return;
  const q=g.ask,top=Math.min(11+-g.z*.004,16);
  if(!q&&g.z<=g.qz&&!g.air)return ask();
  if(q){ // تصل البوابة بالضبط عند انتهاء الثلاثين ثانية، أو فورًا إذا أكّد إجابته
    if(q.rush&&!q.done){const far=g.z-q.z-9;if(far>0)q.z+=far*(1-Math.exp(-7*dt));}
    const go=q.done?SLOW:q.rush?13:clamp((g.z-q.z)/Math.max(ask.left,.1),1,6);g.sp=damp(g.sp,go,q.rush?6:3.5,dt);
    if(q.rush&&!q.done&&g.z-g.sp*dt<=q.z+.1)ask.settle();else if(q.done&&(q.wait-=dt)<=0){leave();if(g.over)return;}
    if(gate)gate.g.position.z=q.z;}
  else g.sp=damp(g.sp,top,1.8,dt);
  g.z-=g.sp*dt;if(gate&&gate.g.position.z>g.z+10)clearGate();
  g.inv=Math.max(0,g.inv-dt);g.hit=Math.max(0,(g.hit||0)-dt);g.x=damp(g.x,g.ask&&gate?gate.x(g.ask.slot):g.lane*LANE,g.ask?8:13,dt);
  if(g.air){g.air+=dt;g.vy-=(g.vy<0?20:15)*dt;g.y+=g.vy*dt;if(g.y<=0){g.y=0;g.air=0;sfx.step();}}
  if(g.slide&&!g.air)g.slide=Math.max(0,g.slide-dt);
  if(!g.air&&!g.slide&&g.sp>2){g.stepT+=dt*g.sp*.29;if(g.stepT>1){g.stepT=0;sfx.step();}}
  g.act=g.air?'jump':g.slide?'slide':g.hit?'hit':'run';
  spawn();
  for(const i of g.items){if(i.dead)continue;const dz=i.z-g.z,dx=Math.abs(i.l*LANE-g.x);
    if(i.k=='plus'){if(Math.abs(dz)<.75&&dx<.85&&Math.abs(i.y-(g.y+.85))<1.05){i.dead=1;g.coins++;$('coins').textContent=g.coins;sfx.coin(g.coins);}}
    else if(!g.inv){const h=i.k=='bed'?1.05:i.k=='cart'?.45:.22,w=i.k=='high'||i.k=='low'?.95:.86;if(Math.abs(dz)<h&&dx<w&&!(i.k=='low'?g.y>.42:i.k=='high'?g.slide>0:i.k=='cart'?g.y>.8:false)){crash();if(g.over)break;}}}
  g.items=g.items.filter(i=>{if(i.dead||i.z>g.z+7){i.o.free();return false;}return true;});
}
function step(dt,real=dt){
  if(paused)return;if(mode=='ask'&&!G.ask.done&&!G.ask.rush){ask.left-=real;clock();if(ask.left<=0)ask.settle();}if(G&&(mode=='run'||mode=='ask'))update(dt);
  V.k=clamp(V.k+(mode=='ask'?dt/.7:-dt/.8),0,1);
  const page=mode=='pick'||mode=='join'||mode=='me';if(mode=='end'||page&&(step.idle=(step.idle||0)+dt)>.6)return; // الصفحة تغطي المشهد، فلا نرسم
  if(!page)step.idle=0;
  if(mode=='menu'||page||!G)return L.frame(dt,{mode:'menu',x:0,y:0,z:0,speed:0,act:'idle',u:0,chase:0,visible:true});
  const g=G;const quiet=g.ask&&!g.ask.done;g.chase=damp(g.chase,quiet?0:(g.max-g.hp)/g.max,2.5,dt); // المشرفة تختفي أثناء السؤال
  L.frame(dt,{mode:'run',x:g.x,y:g.y,z:g.z,speed:g.sp,act:g.act,u:g.air?clamp(g.air/JUMP,0,1):g.slide?1-g.slide/SLIDE:0,chase:g.chase,visible:!(g.inv>0&&!g.over&&(g.inv*12|0)%2)});
}
const loop=now=>{const dt=Math.min((now-last)/1000||.016,.05);const real=Math.min((now-last)/1000||.016,1);last=now;if(!window.FREEZE)step(dt,real);requestAnimationFrame(loop);};
addEventListener('resize',()=>{L?.resize();fit();});
createLook($('cv'),{base:'look2/',onProgress:p=>$('pb').style.width=p*94+6+'%'}).then(l=>{L=l;frame();menu();if(Me.me)Me.refresh();sel(who);$('load').classList.add('off');requestAnimationFrame(loop);window.READY=1;window.DBG={step,start,act,L,ask,V,get gate(){return gate;},get G(){return G;},get mode(){return mode;}};}).catch(e=>{console.error(e);$('lerr').textContent='تعذّر تحميل اللعبة. حدّث الصفحة أو جرّب متصفحًا آخر.';});
