/* شكل اللعبة: الممر والشخصيات والمشرفة والكاميرا. لا يحتوي على أي سؤال. الواجهة موصوفة في API.md */
import * as T from './three.js';
import {Char,buf,tex} from './char.js';
const clamp=T.MathUtils.clamp,damp=T.MathUtils.damp,ss=T.MathUtils.smoothstep,PI=Math.PI;
const MOD=12,NMOD=8,LANE=1.95;
const script=s=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=s;e.onload=ok;e.onerror=()=>no(new Error(s));document.head.append(e);});
const geo=g=>{const b=new T.BufferGeometry(),p=buf(g.p,Int16Array),f=new Float32Array(p.length);for(let i=0;i<p.length;i++)f[i]=p[i]/2000;b.setAttribute('position',new T.BufferAttribute(f,3));b.setAttribute('uv',new T.BufferAttribute(buf(g.u,Uint16Array),2,true));const ix=g.w?Uint32Array:Uint16Array;b.setIndex(new T.BufferAttribute(buf(g.i,ix),1));if(g.a){const a=buf(g.a,Int8Array),n=a.length/4,N=new Float32Array(n*3),k=new Float32Array(n);for(let i=0;i<n;i++){for(let j=0;j<3;j++)N[i*3+j]=a[i*4+j]/127;k[i]=a[i*4+3];}b.setAttribute('normal',new T.BufferAttribute(N,3));b.setAttribute('kind',new T.BufferAttribute(k,1));}b.computeBoundingSphere();return b;};
const cv=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;};
export async function createLook(canvas,{onProgress=()=>{},quality='auto',base=''}={}){
  const R=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});R.toneMapping=T.NeutralToneMapping;R.toneMappingExposure=1.05;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;
  let dpr=Math.min(devicePixelRatio||1,2);const S=new T.Scene(),HZ=new T.Color('#f3eee4');S.background=HZ;S.fog=new T.Fog(HZ,24,76);
  const cam=new T.PerspectiveCamera(58,1,.1,120),mir=new T.PerspectiveCamera();
  const RT=new T.WebGLRenderTarget(256,256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,type:T.HalfFloatType});
  const key=new T.DirectionalLight('#fff1dc',2.1);key.castShadow=true;key.shadow.mapSize.set(1024,1024);key.shadow.radius=5;key.shadow.bias=-.001;key.shadow.normalBias=.045;Object.assign(key.shadow.camera,{left:-4.2,right:4.2,top:7,bottom:-7,near:1,far:16});S.add(key,key.target);
  const rim=new T.DirectionalLight('#cfe0ff',.8);S.add(rim,rim.target);
  const world=new T.Group(),noMirror=[];S.add(world);const refMtx=new T.Matrix4(),reflOn={value:1};
  const floorMat=(f,e)=>new T.ShaderMaterial({fog:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),map:{value:f},refl:{value:RT.texture},mtx:{value:refMtx},on:reflOn,e0:{value:new T.Vector3(...e[0])},e1:{value:new T.Vector3(...e[1])}},
   vertexShader:`varying vec2 vU;varying vec4 vR;varying vec3 vW;uniform mat4 mtx;
   #include <fog_pars_vertex>
   void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vR=mtx*w;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;
   #include <fog_vertex>
   }`,
   fragmentShader:`uniform sampler2D map,refl;uniform float on;uniform vec3 e0,e1;varying vec2 vU;varying vec4 vR;varying vec3 vW;
   #include <fog_pars_fragment>
   vec3 rf(vec2 u,float l){return textureLod(refl,u,l).rgb;}
   float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
   float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
   void main(){vec3 c=texture2D(map,vU).rgb;c*=mix(e0,vec3(1.),smoothstep(0.,.3,vU.y))*mix(vec3(1.),e1,smoothstep(.7,1.,vU.y));
   float ax=abs(vW.x),aa=fwidth(vW.x)*1.2;float az=max(fwidth(vW.z),fwidth(vW.x));
   // حبيبات الفينيل الطبي
   float near=1.-smoothstep(.004,.022,az);vec2 q=vec2(vW.x,vU.y*12.);float sp=vn(q*90.),s2=vn(q*47.+9.);c*=1.+near*((sp-.5)*.10+smoothstep(.72,.86,s2)*.07-smoothstep(.74,.88,vn(q*61.+31.))*.12);c*=1.+(vn(q*1.3)-.5)*.05;
   float line=smoothstep(.055+aa,.055,abs(ax-.975));float dash=smoothstep(.0,.03,abs(fract(vU.y*6.)-.5)-.12);
   vec3 gr=mix(vec3(.78,.27,.095),vec3(.023,.107,.342),.5+.5*cos(vU.y*6.2831));c=mix(c,gr*1.15,line*dash*.85);
   float edge=smoothstep(.02,.0,abs(ax-3.12)-.16);c=mix(c,c*vec3(.42,.58,.88),edge*.9);
   vec2 g=abs(fract(vec2(vW.x/1.8+.5,vU.y*8.))-.5);c*=1.-.12*smoothstep(.004+aa*.4,.0,min(g.x,g.y)*1.);
   vec3 V=normalize(cameraPosition-vW);float fr=pow(1.-max(V.y,0.),3.);vec2 u=vR.xy/vR.w;u+=(vec2(vn(q*2.2),vn(q*2.2+7.))-.5)*.007;float wear=.82+.36*vn(q*vec2(.9,.35)+3.);
   vec3 r=(rf(u,1.)*2.+rf(u+vec2(0.,.010),2.2)+rf(u-vec2(0.,.010),2.2)+rf(u+vec2(.006,0.),2.2)+rf(u-vec2(.006,0.),2.2))/6.;
   c=mix(c,c*.35+r*.72,on*(.16+.60*fr)*wear);gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
   #include <fog_fragment>
   }`});
  function mirror(){if(!reflOn.value)return;mir.copy(cam);mir.projectionMatrix.copy(cam.projectionMatrix);
    const p=cam.position,d=new T.Vector3(0,0,-1).applyQuaternion(cam.quaternion),up=new T.Vector3(0,1,0).applyQuaternion(cam.quaternion);
    mir.position.set(p.x,-p.y,p.z);mir.up.set(up.x,-up.y,up.z).negate();mir.lookAt(p.x+d.x,-(p.y+d.y),p.z+d.z);mir.updateMatrixWorld();
    refMtx.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(mir.projectionMatrix).multiply(mir.matrixWorldInverse);
    const v=noMirror.map(o=>o.visible);noMirror.forEach(o=>o.visible=false);const s=R.shadowMap.autoUpdate;R.shadowMap.autoUpdate=false;R.setRenderTarget(RT);R.clear();R.render(S,mir);R.setRenderTarget(null);R.shadowMap.autoUpdate=s;noMirror.forEach((o,i)=>o.visible=v[i]);}
  const unlit=map=>new T.MeshBasicMaterial({map,toneMapped:false});
  /* الإضاءة محسوبة مسبقًا، وهنا تُضاف تفاصيل الخامة القريبة وانعكاسها */
  const cubeU={value:null},surface=map=>{const m=new T.MeshBasicMaterial({map,toneMapped:false,vertexColors:true});m.onBeforeCompile=s=>{s.uniforms.cube=cubeU;
    s.vertexShader='attribute float kind;varying float vK;varying vec3 vP,vNw,vL;\n'+s.vertexShader.replace('#include <fog_vertex>','#include <fog_vertex>\nvK=kind;vL=position;vP=(modelMatrix*vec4(position,1.)).xyz;vNw=normal;');
    s.fragmentShader=`varying float vK;varying vec3 vP,vNw,vL;uniform samplerCube cube;
    float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
    `+s.fragmentShader.replace('#include <fog_fragment>',`{
    vec3 n=normalize(vNw),an=abs(n);vec2 q=an.x>an.y&&an.x>an.z?vL.zy:an.y>an.z?vL.zx:vL.xy;float px=max(length(dFdx(vP)),length(dFdy(vP))),nr=1.-smoothstep(.002,.014,px),md=1.-smoothstep(.008,.05,px);int k=int(vK+.5);vec3 c=gl_FragColor.rgb;float gl=0.,lod=0.,f0=.04;
    if(k==1){c*=1.+nr*(vn(q*150.)-.5)*.07+md*(vn(q*34.)-.5)*.035+(vn(q*2.1)-.5)*.03;}
    else if(k==2){c*=1.+nr*(vn(q*230.)-.5)*.09;gl=.55;lod=3.2;}
    else if(k==3){vec2 w=an.y>.6||vL.y<1.04&&vL.y>.8&&abs(vL.x)>3.4&&an.x>.5&&abs(vL.x)<3.58?q.yx:q;float wx=vn(vec2(w.x*7.,w.y*.55)+3.),g=vn(vec2(w.x*95.+wx*9.,w.y*2.4)),g2=vn(vec2(w.x*260.,w.y*7.)),rg=sin((w.x*26.+wx*8.+vn(w*vec2(3.,.7))*5.));c*=1.+md*((g-.5)*.26+rg*.05)+nr*(g2-.5)*.18;gl=.5;lod=3.;}
    else if(k==4){c*=1.+nr*(vn(q*vec2(12.,420.))-.5)*.14;gl=1.;lod=2.2;f0=.42;}
    else if(k==5){gl=.75;lod=2.4;}
    else if(k==6){gl=1.;lod=.6;f0=.09;}
    else if(k==7){c*=1.+nr*(sin(q.x*1500.)*sin(q.y*1500.))*.06+md*(vn(q*60.)-.5)*.08;}
    else if(k==8){float s=vn(q*26.)*.6+vn(q*90.)*.4;c*=1.+md*(smoothstep(.62,.75,s)*-.13+(vn(q*7.)-.5)*.05);gl=.9;lod=1.6;}
    else if(k==9){float s=vn(q*170.);c*=1.+nr*(smoothstep(.70,.80,s)*-.20)+md*(vn(q*55.)-.5)*.04;}
    if(gl>0.){vec3 V=normalize(vP-cameraPosition),r=reflect(V,n);vec3 o=vec3(vP.x,vP.y-1.4,0.),bmx=vec3(3.6,2.1,14.),t1=max((bmx-o)/r,(-vec3(3.6,1.4,14.)-o)/r);float t0=min(t1.x,min(t1.y,t1.z));vec3 d=o+r*t0;float F=f0+(1.-f0)*pow(1.-max(dot(-V,n),0.),5.);vec3 e=min(textureLod(cube,vec3(-d.x,d.yz),lod).rgb,vec3(1.));c=mix(c,(f0>.3?c*1.25+.05:vec3(1.))*e,clamp(F*gl,0.,.75));}
    gl_FragColor.rgb=c;}
    #include <fog_fragment>`);};return m;};
  const glowTex=cv(64,64,g=>{const a=g.createRadialGradient(32,32,0,32,32,32);a.addColorStop(0,'#ffffffcc');a.addColorStop(.35,'#ffffff44');a.addColorStop(1,'#ffffff00');g.fillStyle=a;g.fillRect(0,0,64,64);});
  const shaftTex=cv(64,128,g=>{const a=g.createLinearGradient(0,0,0,128);a.addColorStop(0,'rgba(255,226,180,.55)');a.addColorStop(1,'rgba(255,226,180,0)');g.fillStyle=a;g.fillRect(0,0,64,128);const b=g.createLinearGradient(0,0,64,0);b.addColorStop(0,'#000');b.addColorStop(.2,'#0000');b.addColorStop(.8,'#0000');b.addColorStop(1,'#000');g.globalCompositeOperation='destination-out';g.fillStyle=b;g.fillRect(0,0,64,128);});
  /* ---- تحميل ---- */
  let done=0;const files=['corridor.js','props.js','woman.js','man.js'],step=async f=>{await script(base+f);onProgress(++done/(files.length+1));};
  try{const f=await new FontFace('NPAr',`url(${base}alexandria-ar.woff2)`,{weight:'700'}).load();document.fonts.add(f);}catch{}
  for(const f of files)await step(f);
  const N=window.NP,E={},kinds=Object.keys(N.env);
  for(const k of kinds){const[t,f]=await Promise.all([tex(N.env[k].t),tex(N.env[k].f,true,true)]);const e=N.env[k].e,g=geo(N.env[k].g),m=surface(t),P=g.attributes.position,C=new Float32Array(P.count*3);for(let i=0;i<P.count;i++){const z=P.getZ(i)/MOD,a=1-ss(z,0,.3),b=ss(z,.7,1);for(let j=0;j<3;j++)C[i*3+j]=1+(e[1][j]-1)*a*(z<.5)+(e[0][j]-1)*b*(z>=.5);}g.setAttribute('color',new T.BufferAttribute(C,3));const D=N.env[k].d||[],dg=new T.BufferGeometry(),dp=[],du=[],dc=[],di=[];D.forEach((d,j)=>{dp.push(...d.p);du.push(...d.u);for(let q=0;q<4;q++)dc.push(d.l,d.l,d.l);di.push(j*4,j*4+1,j*4+2,j*4,j*4+2,j*4+3);});dg.setAttribute('position',new T.Float32BufferAttribute(dp,3));dg.setAttribute('uv',new T.Float32BufferAttribute(du,2));dg.setAttribute('color',new T.Float32BufferAttribute(dc,3));dg.setIndex(di);E[k]={g,m,f:floorMat(f,e),d:D.length?dg:null};}
  const signsM=new T.MeshBasicMaterial({map:await tex(base+'signs.webp'),vertexColors:true,toneMapped:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const pm=surface(await tex(N.props.t)),PK=['bed','cart','low','high','plus'],PG={};for(const n of PK){const g=PG[n]=geo(N.props[n]),c=new Float32Array(g.attributes.position.count*3).fill(1);g.setAttribute('color',new T.BufferAttribute(c,3));}
  const fg=new T.PlaneGeometry(7.2,MOD);fg.rotateX(-PI/2);fg.translate(0,0,MOD/2);
  const mods=[],stations=new Set(),shaftM=new T.MeshBasicMaterial({map:shaftTex,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,opacity:.30,fog:false,toneMapped:false}),shaftG=new T.PlaneGeometry(1.0,4.6);
  const kindOf=i=>stations.has(i)?'s':'abc'[((i%3)+3)%3];
  for(let i=0;i<NMOD;i++){const g=new T.Group();g.userData.k={};for(const k of kinds){const q=new T.Group(),f=new T.Mesh(fg,E[k].f);noMirror.push(f);q.add(new T.Mesh(E[k].g,E[k].m),f);if(E[k].d)q.add(new T.Mesh(E[k].d,signsM));
      if(k=='b')for(const z of[3.2,8.8])for(let j=0;j<3;j++){const s=new T.Mesh(shaftG,shaftM);s.position.set(-2.05,1.35,z-1.3+j);s.rotation.order='YXZ';s.rotation.set(0,0,.92);q.add(s);}
      g.add(q);g.userData.k[k]=q;}world.add(g);mods.push(g);}
  function place(z){const i0=Math.floor(-z/MOD)-1;for(let j=0;j<NMOD;j++){const i=i0+j,g=mods[((i%NMOD)+NMOD)%NMOD],k=kindOf(i);g.position.z=-(i+1)*MOD+MOD*0;for(const q in g.userData.k)g.userData.k[q].visible=q==k;}}
  const cat=new T.Mesh(new T.PlaneGeometry(7,60).rotateX(-PI/2),new T.ShadowMaterial({opacity:.34,color:'#1a1030'}));cat.position.y=.006;cat.receiveShadow=true;cat.renderOrder=2;S.add(cat);noMirror.push(cat);
  const end=new T.Mesh(new T.PlaneGeometry(9,5),new T.MeshBasicMaterial({color:HZ,fog:false,toneMapped:false}));end.position.y=1.7;S.add(end);
  /* انعكاس الممر على الشخصيات */
  place(0);{const cr=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),cc=new T.CubeCamera(.1,60,cr);cc.position.set(0,1.4,-3);noMirror.forEach(o=>o.visible=false);const b=new T.Mesh(new T.PlaneGeometry(8,60).rotateX(-PI/2),new T.MeshBasicMaterial({color:'#cfd0cc'}));b.position.z=-20;S.add(b);cc.update(R,S);S.remove(b);cubeU.value=cr.texture;noMirror.forEach(o=>o.visible=true);S.environment=new T.PMREMGenerator(R).fromCubemap(cr.texture).texture;S.environmentIntensity=.8;}
  const ch={f:await Char.make(N.woman),m:await Char.make(N.man)};let sup={root:new T.Group(),top:{name:'run',speed:1},has:()=>true,play(){},update(){}};for(const c of[ch.f,ch.m]){S.add(c.root);c.root.visible=false;c.play('idle',{loop:true,fade:.01,t:Math.random()});}
  delete N.woman;delete N.man;
  /* المشرفة وكتاب ديسمبر: تُحمّل بعد فتح اللعبة حتى لا تؤخر البداية */
  const supReady=async()=>{await script(base+'super.js');const s=await Char.make(N.super);delete N.super;s.root.visible=false;s.play('idle',{loop:true,fade:.01});const old=sup;sup=s;
  {const img=await tex(N.book||await fetchBook(),true,true),paper=new T.MeshStandardMaterial({color:'#efe9dc',roughness:.9}),cover=new T.MeshPhysicalMaterial({map:img,roughness:.38,clearcoat:.4}),back=new T.MeshPhysicalMaterial({color:'#121214',roughness:.4,clearcoat:.4});
   const g=new T.Group(),w=.27,h=.37,d=.045,bx=(a,b,c,m)=>{const o=new T.Mesh(new T.BoxGeometry(a,b,c),m);o.castShadow=true;g.add(o);return o;};bx(w-.012,h-.014,d,paper);bx(w,h,.006,[back,back,back,back,cover,back]).position.z=d/2+.002;bx(w,h,.006,[back,back,back,back,back,cover]).position.z=-d/2-.002;bx(.008,h,d+.008,back).position.x=-w/2;
   g.position.set(-.0,-.0,.0);const i=N_sup('hand_r'),mid=N_sup('middle_01_r'),J=sup.d.J,v=new T.Vector3().fromArray(J[mid]).sub(new T.Vector3().fromArray(J[i]));sup.book=g;const c=sup.clips.run,q=new T.Quaternion();for(let b=i;b>=0;b=sup.d.par[b]){const o=((c.n>>1)*sup.n+b)*4;q.premultiply(new T.Quaternion(c.r[o]/32767,c.r[o+1]/32767,c.r[o+2]/32767,c.r[o+3]/32767));}
   const dir=v.clone().normalize(),nz=new T.Vector3(0,0,1).applyQuaternion(q.invert());nz.addScaledVector(dir,-nz.dot(dir)).normalize();g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(dir,nz),dir,nz));g.position.copy(v).multiplyScalar(.95).addScaledVector(dir,.10);sup.bones[i].add(g);}
   s.root.position.copy(old.root.position);S.add(s.root);if(act=='caught')s.play('tap',{fade:.2,t:Math.min(1,st/2.6)});};
  function N_sup(n){return sup.d.bones.indexOf(n);}
  async function fetchBook(){return base+'book.webp';}
  const bub=(()=>{const c=cv(1024,512,x=>{});const s=new T.Sprite(new T.SpriteMaterial({map:c,transparent:true,depthTest:false,toneMapped:false,fog:false}));s.scale.set(1.5,.75,1);s.center.set(.5,.12);s.renderOrder=9;s.visible=false;S.add(s);noMirror.push(s);
    s.say=t=>{const x=c.image.getContext('2d');x.clearRect(0,0,1024,512);x.fillStyle='#f6f6ee';x.strokeStyle='#1a0f2e';x.lineWidth=14;x.lineJoin='round';x.beginPath();x.moveTo(470,360);x.lineTo(512,450);x.lineTo(570,360);x.closePath();x.stroke();x.beginPath();x.roundRect(40,70,944,300,110);x.stroke();x.fill();x.beginPath();x.moveTo(466,352);x.lineTo(512,440);x.lineTo(574,352);x.fill();x.fillStyle='#1a0f2e';x.textAlign='center';x.textBaseline='middle';x.direction='rtl';let z=150;do{x.font=`700 ${z}px NPAr,Alexandria,Tahoma,sans-serif`;z-=6;}while(x.measureText(t).width>840);x.fillText(t,512,222);c.needsUpdate=true;};return s;})();
  const dust=(()=>{const n=140,p=new Float32Array(n*3);for(let i=0;i<n;i++)p.set([(Math.random()-.5)*6.8,.3+Math.random()*3,4-Math.random()*30],i*3);const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));const o=new T.Points(g,new T.PointsMaterial({map:glowTex,size:.045,transparent:true,opacity:.6,depthWrite:false,color:'#fff3dc',fog:false}));o.frustumCulled=false;S.add(o);noMirror.push(o);return o;})();
  /* ---- عناصر الممر ---- */
  const pool={},live=new Set();let sign;
  const signMat=()=>sign??=new T.MeshBasicMaterial({transparent:true,toneMapped:false,map:cv(768,384,x=>{x.fillStyle='#f6f6ee';x.textAlign='center';x.textBaseline='middle';x.direction='rtl';x.font='700 150px NPAr,Alexandria,Tahoma';x.fillText('الطوارئ',384,120);x.strokeStyle='#ffb21a';x.lineWidth=30;x.lineCap=x.lineJoin='round';for(const d of[-130,0,130]){x.beginPath();x.moveTo(384+d-44,250);x.lineTo(384+d,300);x.lineTo(384+d+44,250);x.stroke();}})});
  function spawn(kind){const p=pool[kind]??=[];let o=p.pop();if(!o){const m=new T.Mesh(PG[kind],pm);if(kind=='plus'){const s=new T.Sprite(new T.SpriteMaterial({map:glowTex,color:'#ffcf9a',transparent:true,opacity:.55,depthWrite:false,blending:T.AdditiveBlending,fog:false}));s.scale.setScalar(.95);m.add(s);}else m.castShadow=true;if(kind=='high'){const q=new T.Mesh(new T.PlaneGeometry(1.7,.85),signMat());q.position.set(0,1.74,.062);m.add(q);}
      world.add(m);o={kind,mesh:m,get x(){return m.position.x},set x(v){m.position.x=v},get y(){return m.position.y},set y(v){m.position.y=v},get z(){return m.position.z},set z(v){m.position.z=v},get ry(){return m.rotation.y},set ry(v){m.rotation.y=v},free(){if(!live.delete(o))return;m.visible=false;p.push(o);}};}
    o.mesh.visible=true;o.mesh.position.set(0,0,0);o.mesh.rotation.set(0,0,0);live.add(o);return o;}
  /* ---- الحالة ---- */
  let who='f',t=0,act='',mode='',snap=true,sd=9,sx=.8,supOn=false,st=0,lean=0,px=0,shake=0,vo=0,vx=0,dock=0;const cp=new T.Vector3(),ct=new T.Vector3(),look=new T.Vector3();
  const set=(c,n,o)=>c.play(c.has(n)?n:'idle',o);
  function select(k){const ch2=k!=who;who=k;if(ch2&&mode=='menu')set(ch[k],'right',{fade:.2});}
  function resize(){const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;R.setPixelRatio(dpr);R.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?62:48;const k=Math.min(.55*dpr/2+.2,.5);RT.setSize(Math.max(128,w*k|0),Math.max(128,h*k|0));cam.userData={w,h};cam.updateProjectionMatrix();}
  function nextStation(z,min=36){let i=Math.floor((-z+min)/MOD)+1;for(const s of stations)if(s*MOD+6<-z-24)stations.delete(s);while(stations.has(i-1)||stations.has(i+1))i++;stations.add(i);return -(i*MOD+6);}
  function reset(){for(const o of[...live])o.free();stations.clear();sd=9;supOn=false;sup.root.visible=false;bub.visible=false;act='';snap=true;lean=0;dock=0;vo=vx=0;place(0);}
  function setAct(c,a,s){if(a==act)return;const p=act;act=a;st=0;
    if(a=='run'){if(p=='jump')c.dip=1;set(c,'run',{loop:true,fade:p=='slide'?.09:p=='jump'?.10:p=='hit'?.12:.28,t:p=='jump'?c.d.land:0});}
    else if(a=='jump')set(c,'jump',{driven:true,fade:.09});else if(a=='slide')set(c,'slide',{driven:true,fade:.10});
    else if(a=='stop')set(c,'stop',{fade:.14});else if(a=='go')set(c,'run',{loop:true,fade:.35,t:0});else if(a=='idle')set(c,'idle',{loop:true,fade:.35});
    else if(a=='caught'){set(c,'caught',{fade:.25});set(sup,'tap',{fade:.22});bub.say('ليش ما ذاكرت؟');}
    else set(c,a,{fade:a=='hit'?.06:.18});}
  function frame(dt,s){X.last=s;dt=Math.min(dt,.05);t+=dt;st+=dt;const m=s.mode||'run',c=ch[who],o=ch[who=='f'?'m':'f'],port=cam.aspect<1;if(m!=mode){if(m=='menu'||mode=='menu')snap=true;mode=m;if(m=='menu'){act='';for(const k in ch)set(ch[k],'idle',{loop:true,fade:.3});}}
    const z=s.z||0;const aside=m=='station'||s.act=='stop';dock=snap?(aside?1.7-(s.x||0):0):damp(dock,aside?1.7-(s.x||0):0,aside?3:4.5,Math.min(dt,.05));const x=(s.x||0)+dock,y=s.y||0,sp=s.speed||0,chase=clamp(s.chase||0,0,1);let hush=false;
    if(m=='menu'){place(0);sup.root.visible=false;for(const k in ch){const r=ch[k].root,on=k==who;r.visible=true;r.position.set(k=='f'?.55:-.55,0,snap?(on?.45:-.35):damp(r.position.z,on?.45:-.35,8,dt));r.rotation.set(0,k=='f'?-.18:.18,0);const q=ch[k].top;if(q.name!='idle'&&q.t>=1)set(ch[k],'idle',{loop:true,fade:.4});}
      cp.set(Math.sin(t*.25)*.35,1.35,port?3.95:4.4);ct.set(0,port?.66:.70,0);key.position.set(2.6,5.2,5.5);key.target.position.set(0,.8,0);rim.position.set(-3,3.5,-4);rim.target.position.set(0,1,0);}
    else{place(z);const r=c.root,stn=m=='station';let a=s.act||'run';setAct(c,a,s);const q=c.top;
      if(q.driven)q.t=s.u??clamp(st/(a=='jump'?.74:.78),0,1);if(q.name=='run')q.speed=(.62+Math.max(sp,3)*.042)*1.05;
      if(['right','wrong','stop'].includes(a)&&q.t>=1&&q.name!='idle')set(c,'idle',{loop:true,fade:.3});
      const v=(x-px)/Math.max(dt,.001);px=x;lean=damp(lean,snap?0:clamp(v*.045,-.38,.38),12,dt);if(a=='hit'&&st==dt)shake=.35;
      r.visible=s.visible!==false;const face=stn||a=='stop'&&st>.3||a=='idle'||a=='right'||a=='wrong'?-.95:a=="caught"||a=="win"?.22:0;r.userData.f=damp(r.userData.f??0,face,snap?99:6,dt);r.position.set(x,y,z);r.rotation.set(0,PI-lean*1.1+r.userData.f+(r.userData.s=damp(r.userData.s||0,a=='slide'&&q.t<.7?.62:0,16,dt)),0);r.rotation.z=-lean*.35;
      /* المشرفة تقترب مع كل خطأ */
      const far=a=='caught'?.72:chase>.02?T.MathUtils.lerp(3.1,1.35,(chase-.33)/.67):9;const hide=stn||a=='win';
      sd=snap?far:damp(sd,hide?Math.max(sd,8):far,a=='caught'?5:1.6,dt);supOn=sd<7;sup.root.visible=supOn;
      if(supOn){if(a!='caught'){if(sup.top.name!='run')set(sup,'run',{loop:true,fade:.2,t:.3});sup.top.speed=(.62+Math.max(sp,4)*.042)*1.0;sx=damp(sx,.72,1.5,dt);sup.root.position.set(x*.8+sx,0,z+sd);sup.root.rotation.set(0,PI,0);}
        else{const k=ss(st,0,.35);sup.root.position.x=damp(sup.root.position.x,x+.66,9,dt);sup.root.position.z=damp(sup.root.position.z,z+.16,9,dt);sup.root.position.y=0;sup.root.rotation.y=PI+k*1.2;}}
      bub.visible=a=='caught'&&st>1.55;if(bub.visible){const e=Math.min(1,(st-1.55)/.22),b=1+.18*Math.sin(e*PI);bub.position.set(sup.root.position.x-.05,2.0,sup.root.position.z);bub.scale.set(1.5*e*b,.75*e*b,1);}
      /* الممرض أو الممرضة خلف محطة التمريض */
      let near=null;for(const i of stations){const d=-(i*MOD+6);if(Math.abs(d-z)<46)near=d;}o.root.visible=near!==null;if(near!==null){o.root.position.set(4.62,0,near-.1);o.root.rotation.set(0,-PI/2+.2,0);if(o.top.name!='idle')set(o,'idle',{loop:true,fade:.01});}
      shake=Math.max(0,shake-dt);const sh=shake*.25,back=chase>.02&&!hide?chase*1.0+.95:0;
      if(a=='caught'){cp.set(x-.15,1.6,z-(port?3.9:3.1));ct.set(x+.30,port?1.2:1.12,z+.1);}
      else if(a=='win'){cp.set(x-.9,1.5,z-(port?3.9:3.2));ct.set(x,1.0,z);}
      else if(stn||a=='stop'&&st>.3){if(port){cp.set(x-2.55,1.78,z+1.62);ct.set(4.3,1.30,z-.88);}else{cp.set(x-2.6,1.75,z+1.9);ct.set(4.3,1.1,z-.35);}}
      else{cp.set(x*.72+Math.sin(t*61)*sh,(port?2.5:2.25)+back*.12+y*.25+Math.cos(t*53)*sh,z+(port?4.15:3.9)+back);ct.set(x*.82,(port?.82:1.05)+y*.2,z-4.5);}
      const fr=a=='caught'||a=='win';key.position.set(x+(fr?-2.6:2.2),7,z+(fr?-4.2:4.2));key.target.position.set(x*.5,0,z-(fr?0:3));rim.position.set(-3.5,3.4,z+(fr?5:-5));rim.target.position.set(x,1,z);
      for(const q2 of live){if(q2.kind=='plus')q2.mesh.rotation.y=t*2.6+q2.z*.3;else if(q2.kind=='high')q2.mesh.visible=q2.z<z+.7;}}
    X.cine&&X.cine(cp,ct,x,y,z);
    end.position.z=z-73;cat.position.z=z-22;dust.position.set(0,Math.sin(t*.3)*.12,z);
    for(const k of['f','m'])if(ch[k].root.visible)ch[k].update(dt);if(sup.root.visible)sup.update(dt);
    const L=m=='run'&&!(act=='stop'&&st>.3)&&act!='caught'&&act!='win';if(snap){cam.position.copy(cp);look.copy(ct);}else{const e=L?7:4.2;cam.position.x=damp(cam.position.x,cp.x,e,dt);cam.position.y=damp(cam.position.y,cp.y,e,dt);if(L){const g=clamp(cam.position.z-cp.z+(z-(frame.z??z)),-6,6);cam.position.z=cp.z+damp(g,0,5,dt);}else cam.position.z=damp(cam.position.z,cp.z,4.2,dt);look.x=damp(look.x,ct.x,e+1,dt);look.y=damp(look.y,ct.y,e+1,dt);look.z=L?ct.z+damp(look.z-ct.z+(z-(frame.z??z)),0,6,dt):damp(look.z,ct.z,5,dt);}
    frame.z=z;const wo=m=='station'?1:0;vo=snap?wo:damp(vo,wo,4,dt);const{w,h}=cam.userData;if(vo>.001){if(port)cam.setViewOffset(w,h,0,h*.30*vo,w,h);else cam.setViewOffset(w,h,w*.24*vo,0,w,h);}else if(cam.view)cam.clearViewOffset();
    snap=false;cam.lookAt(look);cam.updateMatrixWorld();if(!X.skip){mirror();R.render(S,cam);}tune(dt,m);}
  const X={R,S,cam,ch,get sup(){return sup},mods,stations};
  let n=0,acc=0;function tune(dt,m){if(m!='run'||quality!='auto')return;n++;acc+=dt;if(n<70)return;const f=acc/n;n=acc=0;if(f>.024){if(dpr>1.3){dpr=Math.max(1.25,dpr*.75);resize();}else if(reflOn.value)reflOn.value=0;else if(dpr>.8){dpr=.8;resize();}}}
  resize();onProgress(1);
  const later=(async()=>{for(let i=0;i<3;i++)try{return await supReady();}catch(e){await new Promise(r=>setTimeout(r,2500));}})();
  return{frame,select,spawn,nextStation,reset,resize,later,LANE,get who(){return who},_:X};
}
