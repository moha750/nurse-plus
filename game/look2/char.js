import * as T from './three.js';
export const buf=(s,A=Uint8Array)=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new A(u.buffer);};
export const tex=(src,srgb=true,flip=false)=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const t=new T.Texture(i);t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.flipY=flip;t.anisotropy=8;t.needsUpdate=true;ok(t);};i.onerror=no;i.src=src;});
const unpl=(s,A,c=1)=>{const d=buf(s);if(A.BYTES_PER_ELEMENT==1){const n=d.length/c,r=new Uint8Array(d.length);for(let k=0;k<c;k++)for(let i=0,p=0;i<n;i++)r[i*c+k]=p=p+d[k*n+i]&255;return new A(r.buffer);}
  const N=d.length/2,n=N/c,r=new Uint16Array(N);for(let k=0;k<c;k++)for(let i=0,p=0;i<n;i++){const z=d[k*n+i]|d[N+k*n+i]<<8;r[i*c+k]=p=p+(z&1?-(z+1>>1):z>>1)&65535;}return new A(r.buffer);};
const undelta=(w,s)=>{const d=buf(s,Int8Array);if(!w.ord)return d;const o=buf(w.ord,Uint16Array),p=buf(w.pa,Int16Array),n=w.nv,r=new Int8Array(d.length);for(let k=0;k<w.K;k++)for(let c=0;c<3;c++){const a=(k*3+c)*n,b=k*3*n+c;for(let i=0;i<n;i++)r[b+o[i]*3]=d[a+i]+(p[i]>=0?r[b+p[i]*3]:0);}return r;};
const q0=new T.Quaternion(),q1=new T.Quaternion(),q2=new T.Quaternion();
/* شخصية: هيكل وحركات ولبس محسوب مسبقًا. الطبقات تُمزج فوق بعضها فلا توجد قفزة بين حركة وأخرى */
export class Char{
  static async make(d,opt={}){const c=new Char();c.d=d;const n=d.bones.length,t=await Promise.all(d.t.map((x,i)=>tex(x,i==0||i==3)));
    const g=new T.BufferGeometry(),v=unpl(d.v,Uint16Array,3),N=v.length/3,P=new Float32Array(v.length),n8=unpl(d.n,Int8Array,3),Nn=new Float32Array(v.length),cc=unpl(d.c,Uint8Array),C=new Uint8Array(v.length);
    for(let i=0;i<N;i++)for(let k=0;k<3;k++){P[i*3+k]=v[i*3+k]*d.sc[k]+d.mn[k];Nn[i*3+k]=n8[i*3+k]/127;C[i*3+k]=cc[i];}
    const at=(k,a,s,m)=>g.setAttribute(k,new T.BufferAttribute(a,s,m));at('position',P,3);at('normal',Nn,3);at('uv',unpl(d.u,Uint16Array,2),2,true);at('color',C,3,true);at('skinIndex',unpl(d.j,Uint8Array,4),4);at('skinWeight',unpl(d.w,Uint8Array,4),4,true);g.setIndex(new T.BufferAttribute(unpl(d.f,Uint16Array,3),1));
    g.attributes.position.setUsage(T.DynamicDrawUsage);g.attributes.normal.setUsage(T.DynamicDrawUsage);
    const bones=d.bones.map((nm,i)=>{const b=new T.Bone();b.name=nm;return b;});d.par.forEach((p,i)=>{const J=d.J[i],o=p<0?[0,0,0]:d.J[p];bones[i].position.set(J[0]-o[0],J[1]-o[1],J[2]-o[2]);if(p>=0)bones[p].add(bones[i]);});
    const root=new T.Group(),inner=new T.Group();root.add(inner);inner.add(bones[0]);const inv=d.J.map(j=>new T.Matrix4().makeTranslation(-j[0],-j[1],-j[2])),sk=new T.Skeleton(bones,inv);
    c.mat=new T.MeshPhysicalMaterial({map:t[0],normalMap:t[1],roughnessMap:t[2],aoMap:t[2],metalness:0,vertexColors:true,sheen:.14,sheenRoughness:.55,sheenColor:new T.Color('#b8bccb'),envMapIntensity:1.15,specularIntensity:.35,normalScale:new T.Vector2(1.15,1.15)});
    const m=new T.SkinnedMesh(g,c.mat);m.bind(sk,new T.Matrix4());m.frustumCulled=false;m.castShadow=m.receiveShadow=true;inner.add(m);
    const eg=new T.BufferGeometry(),e=d.eye;eg.setAttribute('position',new T.BufferAttribute(buf(e.v,Float32Array),3));eg.setAttribute('normal',new T.BufferAttribute(buf(e.n,Float32Array),3));eg.setAttribute('uv',new T.BufferAttribute(buf(e.u,Float32Array),2));eg.setIndex(new T.BufferAttribute(buf(e.f,Uint16Array),1));eg.translate(-d.J[e.h][0],-d.J[e.h][1],-d.J[e.h][2]);
    const em=new T.Mesh(eg,new T.MeshPhysicalMaterial({map:t[3],roughness:.08,clearcoat:1,envMapIntensity:1.2}));bones[e.h].add(em);
    const w=d.cloth;c.cl={K:w.K,nv:w.nv,b:undelta(w,w.b),bn:undelta(w,w.bn),sp:w.sp,sn:w.sn,co:buf(w.co,Float32Array),gi:unpl(w.gi,Int16Array),inn:unpl(w.inn,Uint8Array),base:Float32Array.from(buf(w.base,Int8Array),x=>x/127),o:new Float32Array(w.nv*3),on:new Float32Array(w.nv*3),k:new Float32Array(w.K)};
    c.P0=P.slice();c.list=[];for(let i=0;i<N;i++)if(c.cl.gi[i]>=0)c.list.push(i);c.list=Int32Array.from(c.list);
    c.clips={};for(const k in d.clips){const q=d.clips[k];c.clips[k]={T:q.T,n:q.n,o:q.o,r:unpl(q.r,Int16Array,d.bones.length*4),p:buf(q.p,Float32Array)};}
    c.g=g;c.bones=bones;c.root=root;c.inner=inner;c.mesh=m;c.L=[];c.n=n;c.Q=new Float32Array(n*4);c.pos=new Float32Array(3);c.dip=0;return c;}
  has(k){return !!this.clips[k];}
  /* u: مدى التقدّم من 0 إلى 1. الحركات الدائرية تستمر من نفسها */
  play(name,{fade=.15,loop=false,speed=1,t=0,driven=false}={}){const top=this.L[this.L.length-1];if(top&&top.name==name&&(loop||driven)){top.speed=speed;return top;}const l={name,c:this.clips[name],t,a:this.L.length?0:1,fade:Math.max(fade,.001),loop,speed,driven};this.L.push(l);if(this.L.length>4)this.L.shift();return l;}
  get top(){return this.L[this.L.length-1];}
  update(dt,cloth=true){const K=this.cl.K,ck=this.cl.k;let first=true;
    for(const l of this.L){if(!l.driven){l.t+=dt*l.speed/l.c.T;if(l.loop)l.t-=Math.floor(l.t);else l.t=Math.min(l.t,1);}l.a=Math.min(1,l.a+dt/l.fade);}
    for(let i=this.L.length-1;i>0;i--)if(this.L[i].a>=1){this.L.splice(0,i);break;}
    for(const l of this.L){const c=l.c,f=Math.min(Math.max(l.t,0),1)*(c.n-1),i=Math.min(f|0,c.n-2),u=f-i,a=first?1:l.a*l.a*(3-2*l.a),n=this.n;
      for(let b=0;b<n;b++){const o=(i*n+b)*4,p=o+n*4,r=c.r,s=1/32767;q0.set(r[o]*s,r[o+1]*s,r[o+2]*s,r[o+3]*s);q1.set(r[p]*s,r[p+1]*s,r[p+2]*s,r[p+3]*s);q0.slerp(q1,u);if(!first){q2.fromArray(this.Q,b*4);q0.copy(q2.slerp(q0,a));}q0.toArray(this.Q,b*4);}
      for(let k=0;k<3;k++){const v=c.p[i*3+k]*(1-u)+c.p[i*3+3+k]*u;this.pos[k]=first?v:this.pos[k]+(v-this.pos[k])*a;}
      const A=(c.o+i)*K,B=A+K,co=this.cl.co;for(let k=0;k<K;k++){const v=co[A+k]*(1-u)+co[B+k]*u;ck[k]=first?v:ck[k]+(v-ck[k])*a;}first=false;}
    for(let b=0;b<this.n;b++)this.bones[b].quaternion.fromArray(this.Q,b*4).normalize();
    this.bones[1].position.fromArray(this.pos);this.dip*=Math.exp(-dt*11);this.bones[1].position.y-=Math.sin(Math.min(1,this.dip)*Math.PI*.5)*.05;
    if(cloth)this.cloth();}
  cloth(){const{K,nv,b,bn,sp,sn,o,on,k,base,gi,inn}=this.cl,n=nv*3;o.fill(0);on.set(base);
    for(let j=0;j<K;j++){const a=k[j]*sp[j],c=k[j]*sn[j],s=j*n;if(Math.abs(a)*127<2e-4&&Math.abs(c)*127<4e-3)continue;for(let i=0;i<n;i++){o[i]+=a*b[s+i];on[i]+=c*bn[s+i];}}
    const P=this.g.attributes.position.array,N=this.g.attributes.normal.array,P0=this.P0,L=this.list;
    for(let q=0;q<L.length;q++){const i=L[q]*3,g=gi[L[q]]*3,s=inn[L[q]]?-1:1;P[i]=P0[i]+o[g];P[i+1]=P0[i+1]+o[g+1];P[i+2]=P0[i+2]+o[g+2];N[i]=s*on[g];N[i+1]=s*on[g+1];N[i+2]=s*on[g+2];}
    this.g.attributes.position.needsUpdate=true;this.g.attributes.normal.needsUpdate=true;}
}
