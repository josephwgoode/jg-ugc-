// Deterministic choreography + movement simulation. Units: feet. Baseline z=0, rim (0,5.25), half court z=47.
export const FPS=60;
export const mj=u=>{u=Math.min(1,Math.max(0,u));return u*u*u*(10-15*u+6*u*u)};
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), lerp=(a,b,u)=>a+(b-a)*u;
export const ss=(a,b,t)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)};
export const win=(t,a,b,i=.22,o=.22)=>ss(a,a+i,t)*(1-ss(b-o,b,t));
const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
// ---- player movement: overlapping minimum-jerk moves = smooth, human velocity curves
// m: [t0,t1,x,z] absolute destination   s: [t, stance, arms, face]
export const P={
 o1:{team:0,n:1,mdl:'a',h:.96,skin:1,you:1,at:[-12,27.4],m:[[7.9,9.7,1.5,27.2],[8.5,10.5,10,27.5]],
   s:[[-1,'bring','ready','rim'],[7.9,'cross','ready','rim'],[10.15,'bring','ready','rim']]},
 o2:{team:0,n:2,mdl:'b',h:.98,skin:1,at:[-21.6,6.4],m:[],s:[[-1,'ready','ready','ball']]},
 o3:{team:0,n:3,mdl:'a',h:1,skin:1.5,at:[22.3,7.2],m:[],s:[[-1,'ready','ready','ball']]},
 o4:{team:0,n:4,mdl:'b',h:1.03,skin:.84,at:[-7.4,11.6],m:[[4.35,6.0,-6.9,22.0]],s:[[-1,'ready','ready','ball'],[4.3,'jog','ready','x1'],[5.6,'screen','screen','x1']]},
 o5:{team:0,n:5,mdl:'a',h:1.06,skin:.9,at:[7.6,11.2],m:[[4.5,6.15,5.2,22.1]],s:[[-1,'ready','ready','ball'],[4.45,'jog','ready','x2'],[5.75,'screen','screen','x2']]},
 x1:{team:1,n:1,mdl:'b',h:.96,skin:.8,at:[-9.6,21.6],m:[[8.2,8.9,-9.15,22.4],[9.6,10.9,-8.9,20.8]],s:[[-1,'gap','wide','ball'],[6.0,'onball','onball','ball'],[9.5,'gap','wide','ball']]},
 x2:{team:1,n:2,mdl:'a',h:1,skin:1.25,at:[2.5,21.6],m:[[8.7,9.5,2.85,22.8]],s:[[-1,'gap','wide','ball'],[8.5,'onball','onball','ball']]},
 x3:{team:1,n:3,mdl:'b',h:1,skin:1.02,at:[-12,10],m:[[8.6,10.4,-8.8,9.4]],s:[[-1,'gap','wide','ball']]},
 x4:{team:1,n:4,mdl:'a',h:1.02,skin:1.6,at:[12.4,10],m:[],s:[[-1,'gap','wide','ball']]},
 x5:{team:1,n:5,mdl:'b',h:1.06,skin:.72,at:[0,12.6],m:[[8.8,10.4,1.1,12.4]],s:[[-1,'gap','wide','ball']]},
};
const B0=['drib','o1',-1,10.6];
// ---- branches: same possession up to the decision (10.5), then each defender's choice plays out. j: jumps [t0,t1,height,kind]
const TURN={o4:{s:[[14.9,'ready','ready','ball']]},x1:{s:[[14.9,'gap','wide','ball']]}};
export const BR={
 H:{ball:[B0,['hold','o1',10.6,11.2],['shot','o1',11.2,12.38,5.6],['drop',12.38]],
  o1:{j:[[10.9,11.52,1.45,'J']],s:[[10.45,'load','dip','rim'],[10.86,'air','set','rim'],[11.2,'air','follow','rim'],[11.5,'land','follow','rim'],[12.5,'ready','ready','ball']]},
  x4:{m:[[11.05,12.1,10.9,16.8]],s:[[11,'sprint','run','o1'],[11.3,'sprint','half','o1'],[11.7,'wall','contest','o1'],[12.5,'gap','wide','ball']]},
  x2:{s:[[11,'wall','contest','ball']]},x5:{m:[[11.4,12.3,1.2,9.8]]}},
 1:{ball:[B0,['drib','o1',10.6,12.65],['hold','o1',12.65,13.05],['pass','o1','o3',13.05,13.65,2.0],['hold','o3',13.65,14.27],['shot','o3',14.27,14.56,.55],['drop',14.56]],
  o1:{s:[[12.6,'pass','hold','o3'],[13.3,'ready','ready','ball']]},
  x4:{m:[[11.1,12.45,11.3,22.9],[13.2,14.5,9.6,18.6]],s:[[11.05,'sprint','run','o1'],[11.9,'onball','onball','o1'],[13.35,'gap','wide','ball']]},
  o3:{m:[[12.05,14.6,1.9,8.0]],j:[[13.98,14.62,1.75,'L']],s:[[11.95,'cut','ready','ball'],[12.9,'cut','catch','ball'],[13.62,'cut','gather','rim'],[13.95,'air','lay','rim'],[14.27,'air','layf','rim'],[14.7,'land','ready','rim']]},
  x5:{m:[[13.3,14.5,-1.6,9.6]],s:[[13.2,'gap','wide','ball'],[13.9,'wall','up','ball']]},x3:{m:[[13.4,14.8,-5.6,9]]}},
 2:{ball:[B0,['drib','o1',10.6,13.8],['hold','o1',13.8,14.62],['shot','o1',14.62,15.8,5.6],['drop',15.8]],
  o1:{j:[[14.32,14.94,1.45,'J']],s:[[13.75,'load','dip','rim'],[14.28,'air','set','rim'],[14.62,'air','follow','rim'],[14.92,'land','follow','rim'],[16,'ready','ready','ball']]},
  x4:{m:[[11.2,11.9,12.1,9.4],[14.35,15.5,10.9,17.2]],s:[[14.3,'sprint','run','o1'],[14.6,'sprint','half','o1'],[15.0,'wall','contest','o1'],[15.9,'gap','wide','ball']]},
  x2:{s:[[14.35,'wall','contest','ball']]},x5:{m:[[14.8,15.7,1.1,9.8]]}},
 3:{ball:[B0,['drib','o1',10.6,13.3],['hold','o1',13.3,13.75],['pass','o1','o5',13.75,14.4,2.6],['hold','o5',14.4,15.1],['shot','o5',15.1,15.38,.55],['drop',15.38]],
  o1:{s:[[13.25,'pass','hold','o5'],[14,'ready','ready','ball']]},
  x5:{m:[[11.3,12.3,7.7,16.6],[11.9,12.95,9.3,23.3],[14.1,15.4,7.2,19.6]],s:[[11.25,'sprint','run','o1'],[12.3,'onball','onball','o1'],[14.1,'gap','wide','ball']]},
  o5:{m:[[12.85,15.35,.9,8.5]],j:[[14.82,15.44,1.6,'L']],s:[[12.75,'cut','ready','ball'],[13.7,'cut','catch','ball'],[14.38,'cut','gather','rim'],[14.79,'air','lay','rim'],[15.1,'air','layf','rim'],[15.5,'land','ready','rim']]},
  x2:{m:[[13.5,15.5,-2.3,14.2]],s:[[13.45,'sprint','run','o5'],[15,'gap','wide','ball']]},x3:{m:[[14.3,15.4,-3.6,7.9]],s:[[14.9,'wall','up','ball']]},x4:{m:[[14.5,15.6,6.6,9.2]]}},
 0:{ball:[B0,['drib','o1',10.6,22]]},
};
// ---- reel time -> [branch, play time]. Rewinds are quintic, so speed eases from forward to reverse and back with no cut.
export const DUR=45.1,SEG=[[0,4.45,8.3,12.75,'H',1],[4.45,6.2,12.75,.2,'H',-1],[6.2,21.1,.2,15.1,1,1],[21.1,22.15,15.1,10.35,1,-1],[22.15,27.95,10.35,16.15,2,1],[27.95,28.85,16.15,10.35,2,-1],[28.85,34.75,10.35,16.25,3,1],[34.75,35.85,16.25,10.35,3,-1],[35.85,46,10.35,20.5,0,1]];
export function warp(t){let i=SEG.findIndex(s=>t<s[1]);if(i<0)i=SEG.length-1;const[a,b,p,q,br,d]=SEG[i];if(d>0)return{br,tau:p+(t-a),rate:1,k:0};
 const L=b-a,u=(t-a)/L,h=q-p,c3=10*h-10*L,c4=-15*h+15*L,c5=6*h-6*L,tau=p+L*u+c3*u**3+c4*u**4+c5*u**5,rate=(L+3*c3*u*u+4*c4*u**3+5*c5*u**4)/L;
 return{br:tau<10.47&&u>.5?SEG[i+1][4]:br,tau,rate,k:clamp(-rate/2.5,0,1)}}
const mix=(a,b,u)=>typeof a==='number'?a+(b-a)*u:Array.isArray(a)?a.map((v,i)=>mix(v,b[i],u)):a&&typeof a==='object'?Object.fromEntries(Object.keys(a).map(k=>[k,mix(a[k],b[k],u)])):a;
let SIM;export function reel(){SIM??=Object.fromEntries(Object.keys(BR).map(k=>[k,simulate(20.6,BR[k])]));const out=[];for(let i=0;i<=DUR*60+1;i++){const w=warp(i/60),R=SIM[w.br],f=clamp(w.tau*60,0,R.length-1.001),a=Math.floor(f);const r=f-a<1e-4?{...R[a]}:mix(R[a],R[a+1],f-a);r.play=w;out.push(r)}return out}
// crouch, foot half-width, lean(pitch), sway
const ST={cross:[.84,.6,.3],jog:[.92,.45,.24],cut:[.9,.42,.34],screen:[.9,1.15,.02],load:[.8,.62,.24],air:[1,.5,.0],land:[.86,.7,.12],triple:[.875,.85,.26],ready:[.92,.72,.16],bring:[.94,.55,.1],drive:[.84,.6,.42],pass:[.9,.8,.22],post:[.86,1.05,.16],onball:[.79,1.2,.34],gap:[.82,1.2,.26],wall:[.92,.95,.06],stunt:[.77,1.15,.44],sprint:[.91,.4,.36],chop:[.82,.95,.22]};
// hands: [out,up,fwd] from chest (ft)  per L,R ; palm/elbow style
const AR={screen:[[.2,-.45,.72],[.2,-.7,.72]],dip:[[.5,-.7,1.1],[.5,-.7,1.1]],set:[[.35,1.5,.9],[.35,1.5,.9]],follow:[[.75,1.55,.9],[.3,2.25,1.15]],gather:[[.5,-.5,1.1],[.5,-.5,1.1]],lay:[[.4,1.6,1],[.4,1.6,1]],layf:[[.9,.2,.9],[.15,2.4,1.0]],ready:[[.55,-.75,1.25],[.55,-.75,1.25]],catch:[[.35,-.1,1.65],[.35,-.1,1.65]],post:[[1.3,.2,.9],[1.5,.5,.5]],
 onball:[[1.75,-.55,1.25],[.95,.35,1.75]],wide:[[2.1,-.25,.8],[2.1,-.25,.8]],up:[[1.25,1.75,.55],[1.25,1.75,.55]],stunt:[[1.1,-.35,1.9],[1.7,-.5,1.0]],
 run:[[.5,-.9,.7],[.5,-.9,.7]],half:[[1.35,.7,1.2],[1.5,-.2,1.2]],contest:[[1.5,.15,.95],[.55,2.35,.75]],hug:[[1.3,-.2,1.5],[1.1,.25,1.6]],hold:[[.5,-.7,1.2],[.5,-.7,1.2]],pocket:[[.5,-.7,1.2],[.5,-.7,1.2]],point:[[2,0,1],[2,0,1]]};
export const path=(p,t)=>{let x=p.at[0],z=p.at[1],px=x,pz=z;for(const[a,b,X,Z]of p.m){const u=mj((t-a)/(b-a));x+=(X-px)*u;z+=(Z-pz)*u;px=X;pz=Z}
 const k=p.n*1.7+(p.team?3:0);return[x+.07*Math.sin(t*1.1+k)+.04*Math.sin(t*2.3+2*k),z+.06*Math.sin(t*.9+2*k)+.03*Math.sin(t*2.9+k)]};
const key=(s,t)=>{let r=s[0];for(const k of s)if(t>=k[0])r=k;return r};
class Spr{constructor(v,w){this.v=v.slice();this.d=v.map(()=>0);this.w=w}step(T,dt,w=this.w){for(let i=0;i<this.v.length;i++){const a=w*w*(T[i]-this.v[i])-2*w*this.d[i];this.d[i]+=a*dt;this.v[i]+=this.d[i]*dt}return this.v}}
const loc=(s,l,u,f)=>{const S=Math.sin(s.yaw),C=Math.cos(s.yaw);return[s.x+C*l+S*f,u,s.z-S*l+C*f]};
export function simulate(dur,V){const B0P=P;{}
 const Q=Object.fromEntries(Object.keys(B0P).map(id=>{const e=V[id]||{};return[id,{...B0P[id],m:[...B0P[id].m,...(e.m||[])],s:[...B0P[id].s,...(e.s||[])],j:e.j||[]}]}));return sim2(dur,Q,V.ball)}
function sim2(dur,P,BALL){
 const dt=1/120,ids=Object.keys(P),st={},rec=[];
 const ballOwn=t=>{for(const b of BALL){const e=b[0]==='pass'?b[4]:b[0]==='drop'?99:b[3];if(t<e)return b}return BALL.at(-1)};
 const g=(id,t)=>path(P[id],t);
 const ballXZ=t=>{const b=ballOwn(t);if(b[0]==='pass'){const u=clamp((t-b[3])/(b[4]-b[3]),0,1),A=g(b[1],t),B=g(b[2],t);return[lerp(A[0],B[0],u),lerp(A[1],B[1],u)]}if(b[0]==='drop')return[0,5.25];if(b[0]==='shot'){const u=clamp((t-b[2])/(b[3]-b[2]),0,1),A=g(b[1],t);return[A[0]*(1-u),lerp(A[1],5.25,u)]}return g(b[1],t)};
 const faceT=(id,f,t)=>{const me=g(id,t);let T;if(f==='rim')T=[0,5.25];else if(f==='ball')T=ballXZ(t);else if(f.startsWith('mid:')){const b=ballXZ(t),m=g(f.slice(4),t);const a=Math.atan2(b[0]-me[0],b[1]-me[1]),c=Math.atan2(m[0]-me[0],m[1]-me[1]);return a+wrap(c-a)*.45}else T=g(f,t);
  return Math.atan2(T[0]-me[0],T[1]-me[1])};
 for(const id of ids){const p=P[id],[x,z]=path(p,-1),k=key(p.s,-1),yaw=faceT(id,k[3],-1);
  st[id]={x,z,yaw,ys:0,c:new Spr(ST[k[1]],6),lean:new Spr([0,0],7),hl:new Spr(AR[k[2]][0],13),hr:new Spr(AR[k[2]][1],13),bl:new Spr([-.4,3.5,1.2],12),hip:new Spr([3.69*.88],16),wh:new Spr([0],16),wd:new Spr([0],16),ph:0,
   f:[1,-1].map(s=>({s,x:x+Math.cos(yaw)*s*.9,z:z-Math.sin(yaw)*s*.9,y:0,yaw:yaw+s*.25,pitch:0,on:0,t0:0,t1:0,fx:0,fz:0,tx:0,tz:0,fy:0,ty:0,last:-9})),vx:0,vz:0}}
 let bp=[0,3,0],rel=null,relT=-1,spin=0;
 const N=Math.round((dur+1)*120);
 for(let i=0;i<=N;i++){const t=-1+i*dt;
  const own=ballOwn(t),bxz=ballXZ(t);
  for(const id of ids){const p=P[id],s=st[id],k=key(p.s,t),S=ST[k[1]];
   const a=path(p,t),b=path(p,t+.02),vx=(b[0]-a[0])/.02,vz=(b[1]-a[1])/.02,sp=Math.hypot(vx,vz);
   const c0=path(p,t-.05),c1=path(p,t+.05),ax=(c1[0]-2*a[0]+c0[0])/.0025,az=(c1[1]-2*a[1]+c0[1])/.0025;
   s.x=a[0];s.z=a[1];s.vx=vx;s.vz=vz;s.sp=sp;
   let yT=faceT(id,k[3],t);
   if((k[1]==='sprint'||k[1]==='cut'||k[1]==='cross'||k[1]==='jog')&&sp>2){const vd=Math.atan2(vx,vz);yT=yT+wrap(vd-yT)*ss(k[1]==='sprint'?4:2.5,9,sp)*(k[1]==='cross'?.6:k[1]==='jog'?.8:.85)}
   const w=k[1]==='sprint'?11:8,e=wrap(yT-s.yaw);s.ys+=(w*w*e-2*w*s.ys)*dt;s.yaw+=s.ys*dt;
   const fw=[Math.sin(s.yaw),Math.cos(s.yaw)],lf=[fw[1],-fw[0]];
   s.c.step(S,dt);const[cr,hw,ln]=s.c.v;
   const af=ax*fw[0]+az*fw[1],al=ax*lf[0]+az*lf[1];
   s.lean.step([clamp(af*.0055,-.22,.3),clamp(al*.0055,-.25,.25)],dt);
   const J=p.j.find(j=>t>=j[0]&&t<j[1]),ju=J?(t-J[0])/(J[1]-J[0]):0,jy=J?4*J[2]*ju*(1-ju):0;s.jy=jy;
   if(J&&s.J!==J){s.J=J;const q=path(p,J[1]+.02);for(const f of s.f){const w=J[3]==='L'?.35:.5;Object.assign(f,{on:1,jump:1,t0:J[0],t1:J[1],fx:f.x,fz:f.z,fy:f.yaw,y0:f.y,tx:q[0]+lf[0]*f.s*w,tz:q[1]+lf[1]*f.s*w,ty:f.yaw+wrap(s.yaw+f.s*.15-f.yaw),last:t,knee:J[3]==='L'?(f.s<0?1.25:.25):.12})}}
   // ---- feet: plant, never slide. Path is known, so each step lands exactly where the body will be.
   const chop=k[1]==='chop'||(k[1]==='stunt'&&sp>1);const run=ss(6,13,sp);
   const swing=chop?.13:lerp(.27,.2,ss(2,14,sp));
   const need=s.f.map(f=>{const hx=s.x+lf[0]*f.s*hw+vx*.06,hz=s.z+lf[1]*f.s*hw+vz*.06;return Math.hypot(f.x-hx,f.z-hz)+Math.abs(wrap(f.yaw-(s.yaw+f.s*.28)))*.55});
   const busy=s.f.filter(f=>f.on).length;
   if(!J&&(!busy||(run>.5&&busy===1&&s.f.find(f=>f.on)&&(t-s.f.find(f=>f.on).t0)>.75*swing))){
    let j=need[0]>need[1]?0:1;if(Math.abs(need[0]-need[1])<.25)j=s.f[0].last<s.f[1].last?0:1;
    const f=s.f[j],thr=chop?0:.42+.2*run;
    if(!f.on&&(need[j]>thr||chop)){const T=t+swing,la=swing*lerp(.45,.62,run);const q=path(p,T+la);
     const yL=s.yaw+clamp(s.ys*swing,-.6,.6)+f.s*.28*(1-run*.8);const w2=lerp(hw,.28,run);
     f.on=1;f.t0=t;f.t1=T;f.fx=f.x;f.fz=f.z;f.fy=f.yaw;f.tx=q[0]+lf[0]*f.s*w2;f.tz=q[1]+lf[1]*f.s*w2;f.ty=f.yaw+wrap(yL-f.yaw);f.last=t;
     f.hgt=chop?.22:lerp(.16+.05*Math.min(3,Math.hypot(f.tx-f.x,f.tz-f.z)),1.05,run);s.ph=f.s}}
   for(const f of s.f)if(f.on){const u=(t-f.t0)/(f.t1-f.t0);if(f.jump){if(u>=1){f.on=0;f.jump=0;f.x=f.tx;f.z=f.tz;f.y=0;f.yaw=f.ty;f.pitch=0}else{const q=u*u*(3-2*u);f.x=lerp(f.fx,f.tx,q);f.z=lerp(f.fz,f.tz,q);f.yaw=lerp(f.fy,f.ty,q);f.y=s.jy+f.knee*Math.sin(Math.PI*Math.min(1,u*1.05))**1.3+f.y0*(1-u)**3;f.pitch=.75*Math.sin(Math.PI*Math.pow(u,.75))}}else if(u>=1){f.on=0;f.x=f.tx;f.z=f.tz;f.y=0;f.yaw=f.ty;f.pitch=0;s.land=1}else{const q=mj(u);f.x=lerp(f.fx,f.tx,q);f.z=lerp(f.fz,f.tz,q);f.yaw=lerp(f.fy,f.ty,q);f.y=f.hgt*Math.pow(Math.sin(Math.PI*Math.pow(u,.8)),1.3);f.pitch=(.25+.6*run)*Math.sin(Math.PI*u)*(1-u*.9)}}
   // hips follow support; drop when a stride is long
   let hy=3.69*p.h*cr;const L=2.80*p.h*.985;
   for(const f of s.f){const dx=f.x-(s.x+lf[0]*f.s*.28),dz=f.z-(s.z+lf[1]*f.s*.28);const r=Math.sqrt(Math.max(.4,L*L-Math.min(dx*dx+dz*dz,L*L*.8)));hy=Math.min(hy,f.y-s.jy+.54*p.h+r+.35*p.h)}
   s.hip.step([hy],dt);
   // ---- ball in hands
   const mine=own[0]!=='pass'&&own[1]===id;const ps=own[0]==='pass'&&own[1]===id,cat=own[0]==='pass'&&own[2]===id;
   const isH=mine&&own[0]==='hold',isD=mine&&own[0]==='drib';
   const nx=BALL[BALL.indexOf(own)+1],shoot=isH&&nx&&nx[0]==='shot';const loading=isH&&!shoot&&own[3]-t<.22;const ah=k[2]==='set'?[-.3,6.95,.95]:k[2]==='lay'?[-.55,7.35,1.35]:k[2]==='dip'?[-.35,3.0,1.15]:k[2]==='gather'?[-.5,3.7,1.15]:null;
   const tri=ah?ah:loading?[0,4.3,1.75]:k[2]==='pocket'?[-.25,4.85+.25*Math.sin((t-37)*3),1.0]:[-.55+.12*Math.sin(t*1.3),3.35+.12*Math.sin(t*1.9),1.15];
   s.bl.step([tri[0],tri[1]*p.h,tri[2]],dt,ah&&ah[1]>6?13:loading?16:ah?12:9);
   s.wh.step([isH?1:0],dt,ps||own[0]==='shot'?30:18);s.wd.step([isD?1:0],dt,18);
   // ---- hands
   let HL=AR[k[2]][0],HR=AR[k[2]][1];
   if(k[2]==='point'){const o=g(k[3].slice(4),t),toL=(T)=>{const d=[T[0]-s.x,T[1]-s.z],n=Math.hypot(...d)||1;return[(d[0]*lf[0]+d[1]*lf[1])/n,(d[0]*fw[0]+d[1]*fw[1])/n]};
    let A=toL(bxz),B=toL(o);if(A[0]<B[0])[A,B]=[B,A];HL=[Math.max(.7,A[0]*2.25),-.3,Math.max(.35,A[1]*2.1)];HR=[Math.max(.7,-B[0]*2.25),-.3,Math.max(.35,B[1]*2.1)]}
   if(k[2]==='run'||(k[2]==='ready'&&sp>5)){const ph=(s.f[0].x-s.f[1].x)*fw[0]+(s.f[0].z-s.f[1].z)*fw[1],q=clamp(ph/3.2,-1,1);HL=[.55,-.75-.25*q,.35-1.0*q];HR=[.55,-.75+.25*q,.35+1.0*q]}
   if(ps){HL=[.3,.1,2.1];HR=[.3,.1,2.1]}
   if(cat){const u=clamp((t-own[3])/(own[4]-own[3]),0,1);HL=HR=[.35,-.1+.1*u,1.75]}
   const wob=(q)=>[.09*Math.sin(t*4.1+q+p.n),.11*Math.sin(t*5.3+2*q+p.n),.08*Math.sin(t*3.7+q)],a1=p.team?1:.25;
   const wl=wob(0),wr=wob(2);
   s.hl.step(HL.map((v,j)=>v+wl[j]*a1),dt,ps?26:12);s.hr.step(HR.map((v,j)=>v+wr[j]*a1),dt,ps?26:12);
  }
  // ---- ball position
  const B=own[0]==='drop'?null:own[1],so=st[B],hp=s=>loc(s,s.bl.v[0],s.bl.v[1]-(.9-s.c.v[0])*2.2+s.jy,s.bl.v[2]);
  const PER=.56,dr=(s,t0,te)=>{const n=Math.max(1,Math.round((te-t0)/PER)),u=(t-t0)/((te-t0)/n);const H=3.0,y=.4+(H-.4)*Math.pow(Math.abs(Math.cos(Math.PI*u)),.75);return loc(s,-1.05,y,1.25+.03*s.sp)};
  if(own[0]==='pass'){const u=clamp((t-own[3])/(own[4]-own[3]),0,1);if(relT!==own[3]){relT=own[3];rel=bp.slice()}
   const c=st[own[2]],T=loc(c,0,4.25*P[own[2]].h-(.9-c.c.v[0])*2,1.85);bp=[0,1,2].map(j=>lerp(rel[j],T[j],u));bp[1]+=(own[5]??1.1)*4*u*(1-u);c.bl.v=[0,T[1]+(.9-c.c.v[0])*2.2,1.85];c.bl.d=[0,0,0];spin+=dt*14}
  else if(own[0]==='shot'){const u=clamp((t-own[2])/(own[3]-own[2]),0,1);if(relT!==own[2]){relT=own[2];rel=bp.slice()}bp=[lerp(rel[0],0,u),lerp(rel[1],10,u)+own[4]*4*u*(1-u),lerp(rel[2],5.25,u)];spin-=dt*11}
  else if(own[0]==='drop'){let q=t-own[1],y=10,v=-7.5;const d=.24;const a=Math.min(q,d);y=10-7.5*a;if(q>d){let r=q-d;y=10-7.5*d;v=-5;for(let b=0;b<6;b++){const A=16.1,T=(v+Math.sqrt(v*v+4*A*(y-.41)))/(2*A);if(r<T){y=y+v*r-A*r*r;break}r-=T;y=.41;v=(2*A*T-v)*.62}}bp=[.9*Math.max(0,q-d),y,5.25+2.2*Math.max(0,q-d)];spin+=dt*4}
  else if(own[0]==='drib'){const bi=BALL.indexOf(own),pc=BALL[bi-1]?.[0]==='drib',nc=BALL[bi+1]?.[0]==='drib';const q=dr(so,own[2],own[3]),h=hp(so),w=(pc?1:ss(own[2],own[2]+.16,t))*(nc?1:1-ss(own[3]-.1,own[3],t));bp=q.map((v,j)=>lerp(h[j],v,w));spin+=dt*6;
   if(!nc&&t>own[3]-.12){so.bl.v=[-.8,3.1,1.25]}}
  else bp=hp(so);
  if(i%2===0&&t>=-1e-6){const R={t,b:bp.slice(),spin,own:own[0]==='pass'||own[0]==='shot'?null:B,drib:own[0]==='drib',net:own[0]==='drop'?t-own[1]:-1};
   for(const id of ids){const s=st[id];R[id]={x:s.x,z:s.z,yaw:s.yaw,c:s.c.v[0],ln:s.c.v[2],la:s.lean.v[0],lr:s.lean.v[1],hy:s.hip.v[0]+s.jy,jy:s.jy,sp:s.sp,hl:s.hl.v.slice(),hr:s.hr.v.slice(),wh:clamp(s.wh.v[0],0,1),wd:clamp(s.wd.v[0],0,1),f:s.f.map(f=>[f.x,f.y,f.z,f.yaw,f.pitch]),arm:key(P[id].s,t)[2]}}
   rec.push(R)}
 }
 return smooth(rec,ids);
}
// temporal low-pass on every pose channel: planted shoes stay planted (constant in = constant out), all snaps become eased
function smooth(rec,ids){const G=sg=>{const r=Math.ceil(sg*3),k=[];let m=0;for(let i=-r;i<=r;i++){const w=Math.exp(-i*i/(2*sg*sg));k.push(w);m+=w}return[r,k.map(v=>v/m)]};const g3=G(2.6),g2=G(1.3);
 const run=(get,set,[r,k])=>{const v=rec.map(get),n=v.length;rec.forEach((f,i)=>{let a=0;for(let j=-r;j<=r;j++)a+=v[clamp(i+j,0,n-1)]*k[j+r];set(f,a)})};
 for(const id of ids){for(const q of['x','z','yaw','c','ln','la','lr','hy','sp','wh','wd'])run(f=>f[id][q],(f,a)=>f[id][q]=a,g3);for(const h of['hl','hr'])for(let j=0;j<3;j++)run(f=>f[id][h][j],(f,a)=>f[id][h][j]=a,g3);for(let e=0;e<2;e++)for(let j=0;j<5;j++)run(f=>f[id].f[e][j],(f,a)=>f[id].f[e][j]=a,g3)}
 for(let j=0;j<3;j++){const raw=rec.map(f=>f.b[j]),dr=rec.map(f=>f.drib?0:1);run(f=>f.b[j],(f,a)=>f.b[j]=a,j===1?g2:g3);if(j===1)rec.forEach((f,i)=>{if(f.drib)f.b[1]=lerp(f.b[1],raw[i],1-clamp((raw[i]-.4)/1.2,0,1))})}
 return rec}

