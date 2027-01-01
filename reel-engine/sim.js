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
 o1:{team:0,n:1,mdl:'a',h:.96,skin:1,at:[-8,26.5],m:[
   [.55,1.5,-7.2,27.2],[2.6,3.5,-1.2,22.6],[4.0,5.2,-1.6,23.4],[7.3,8.9,-9.5,26.2],[29.3,31.3,-3.4,22.9],[35.2,37,-8,25.6],[44.3,45.8,-7,26.6]],
   s:[[-1,'triple','hold','rim'],[.85,'ready','ready','ball'],[2.62,'drive','hold','rim'],[3.55,'triple','hold','rim'],[7.3,'bring','hold','rim'],[9,'triple','hold','rim'],[29.2,'drive','hold','rim'],[31.3,'triple','hold','rim'],[34.0,'pass','hold','o2'],[34.9,'ready','ready','ball']]},
 o2:{team:0,n:2,mdl:'b',h:.98,skin:1,at:[9,26],m:[[7.3,8.6,9.6,26],[44.9,45.5,9.2,25.4]],
   s:[[-1,'ready','ready','ball'],[34.0,'ready','catch','ball'],[34.85,'triple','hold','rim'],[37.1,'triple','pocket','rim'],[38.7,'triple','hold','o4'],[39.65,'ready','ready','ball'],[44.6,'ready','catch','ball'],[45.45,'triple','hold','rim']]},
 o3:{team:0,n:3,mdl:'a',h:1,skin:1.5,at:[-19.6,15.5],m:[[.9,1.85,-12.6,19.6],[2.5,4.2,-19.6,15.8],[35,36.5,-20,16.5]],
   s:[[-1,'ready','catch','ball'],[.85,'triple','hold','rim'],[.98,'drive','hold','rim'],[1.85,'triple','hold','o1'],[2.7,'ready','ready','ball']]},
 o4:{team:0,n:4,mdl:'b',h:1.0,skin:.84,at:[20,14.5],m:[[40.75,41.25,20.6,12.6],[41.4,42.1,20,14.2],[42.5,43.8,14.9,19.3],[44.9,46.5,17.5,18.5]],
   s:[[-1,'ready','ready','ball'],[38.9,'ready','catch','ball'],[39.6,'triple','hold','rim'],[40.5,'drive','hold','rim'],[43.8,'triple','hold','o2'],[45.4,'ready','ready','ball']]},
 o5:{team:0,n:5,mdl:'a',h:1.06,skin:.9,at:[-7.6,7.2],m:[[39,40.5,-7.0,7.8]],s:[[-1,'post','post','ball']]},
 x1:{team:1,n:1,mdl:'b',h:.96,skin:.8,at:[-7.2,23.6],m:[
   [.45,1.55,-9.6,19.9],[2.3,3.2,-3.6,20.3],[7.4,8.9,-8.1,23.5],[17.1,18,-8.3,23.8],[29.45,31.3,-4.3,20.1],[34.2,35.6,-2.5,19.2],[38.9,40.3,1.3,18.6],[44.6,45.8,-1.5,19.3]],
   s:[[-1,'onball','onball','ball'],[.8,'gap','wide','ball'],[2.2,'onball','onball','o1'],[3.3,'wall','up','ball'],[7.2,'onball','onball','o1'],[34.3,'gap','wide','ball']]},
 x2:{team:1,n:2,mdl:'a',h:1,skin:1.25,you:1,at:[2.2,18.6],m:[
   [2.7,3.35,.9,19.7],[7.4,9.2,7.6,23.4],[17.0,18.2,1.4,19.0],[30.2,30.72,-.75,20.25],[31.35,32.1,-.2,19.9],
   [35.2,36.75,7.5,23.2],[36.7,37.5,7.95,23.9],[38.95,40.3,11.6,15.9],[43.0,43.7,11.7,15.8],[44.85,46,7.7,22.9]],
   s:[[-1,'gap','point','mid:o2'],[2.8,'wall','up','o1'],[7.3,'onball','hug','o2'],[17,'gap','point','mid:o2'],[30.18,'stunt','stunt','o1'],[31.2,'gap','stunt','o1'],[35.15,'sprint','run','o2'],[36.62,'chop','half','o2'],[37.4,'wall','contest','o2'],[38.95,'gap','point','mid:o2'],[42.9,'wall','wide','ball'],[44.85,'sprint','run','o2'],[45.7,'onball','contest','o2']]},
 x3:{team:1,n:3,mdl:'b',h:1,skin:1.02,at:[-11.6,15.4],m:[[.35,1.0,-16.6,15.8],[1.0,1.85,-11.0,17.0],[2.5,3.9,-11.2,15.2],[7.4,9,-17.4,14.4],[17.05,18.3,-11.4,15.4],[34.3,35.8,-8.6,14.2],[38.9,40.4,-3.4,12.6],[44.7,46,-7.5,14]],
   s:[[-1,'gap','point','mid:o3'],[.4,'onball','onball','o3'],[1.6,'wall','up','o3'],[2.5,'gap','point','mid:o3'],[7.4,'onball','hug','o3'],[17,'gap','point','mid:o3']]},
 x4:{team:1,n:4,mdl:'a',h:1.02,skin:1.6,at:[8.2,13.2],m:[[7.4,9,17.6,13.4],[17.1,18.4,8.0,13.0],[34.4,35.8,11.2,14.4],[38.85,40.1,17.9,12.8],[40.8,41.3,18.9,11.0],[41.45,42.2,18.1,12.3],[42.55,43.8,15.0,16.6],[45.0,46.3,12.3,15.0]],
   s:[[-1,'gap','point','mid:o4'],[7.4,'onball','hug','o4'],[17,'gap','point','mid:o4'],[38.9,'sprint','run','o4'],[39.9,'onball','onball','o4'],[43.6,'wall','up','o4'],[45.1,'gap','point','mid:o4']]},
 x5:{team:1,n:5,mdl:'b',h:1.06,skin:.72,at:[-4.6,8.9],m:[[7.4,8.8,-5.1,8.0],[17.1,18.2,-4.6,9.0],[39,40.4,-4.2,8.4]],s:[[-1,'gap','wide','ball']]},
};
// ball script: hold / dribble by player, passes between
export const BALL=[['hold','o1',-1,.3],['pass','o1','o3',.3,.9],['hold','o3',.9,1.0],['drib','o3',1.0,1.75],['hold','o3',1.75,2.15],['pass','o3','o1',2.15,2.7],['drib','o1',2.7,3.4],['hold','o1',3.4,7.3],['drib','o1',7.3,9.0],['hold','o1',9.0,28.9],['drib','o1',28.9,31.35],['hold','o1',31.35,34.15],['pass','o1','o2',34.15,34.95],['hold','o2',34.95,39.0],['pass','o2','o4',39.0,39.65],['hold','o4',39.65,40.5],['drib','o4',40.5,43.85],['hold','o4',43.85,44.8],['pass','o4','o2',44.8,45.5],['hold','o2',45.5,99]];
// crouch, foot half-width, lean(pitch), sway
const ST={triple:[.875,.85,.26],ready:[.92,.72,.16],bring:[.94,.55,.1],drive:[.84,.6,.42],pass:[.9,.8,.22],post:[.86,1.05,.16],onball:[.79,1.2,.34],gap:[.82,1.2,.26],wall:[.92,.95,.06],stunt:[.77,1.15,.44],sprint:[.91,.4,.36],chop:[.82,.95,.22]};
// hands: [out,up,fwd] from chest (ft)  per L,R ; palm/elbow style
const AR={ready:[[.55,-.75,1.25],[.55,-.75,1.25]],catch:[[.35,-.1,1.65],[.35,-.1,1.65]],post:[[1.3,.2,.9],[1.5,.5,.5]],
 onball:[[1.75,-.55,1.25],[.95,.35,1.75]],wide:[[2.1,-.25,.8],[2.1,-.25,.8]],up:[[1.25,1.75,.55],[1.25,1.75,.55]],stunt:[[1.1,-.35,1.9],[1.7,-.5,1.0]],
 run:[[.5,-.9,.7],[.5,-.9,.7]],half:[[1.35,.7,1.2],[1.5,-.2,1.2]],contest:[[1.5,.15,.95],[.55,2.35,.75]],hug:[[1.3,-.2,1.5],[1.1,.25,1.6]],hold:[[.5,-.7,1.2],[.5,-.7,1.2]],pocket:[[.5,-.7,1.2],[.5,-.7,1.2]],point:[[2,0,1],[2,0,1]]};
export const path=(p,t)=>{let x=p.at[0],z=p.at[1],px=x,pz=z;for(const[a,b,X,Z]of p.m){const u=mj((t-a)/(b-a));x+=(X-px)*u;z+=(Z-pz)*u;px=X;pz=Z}
 const k=p.n*1.7+(p.team?3:0);return[x+.07*Math.sin(t*1.1+k)+.04*Math.sin(t*2.3+2*k),z+.06*Math.sin(t*.9+2*k)+.03*Math.sin(t*2.9+k)]};
const key=(s,t)=>{let r=s[0];for(const k of s)if(t>=k[0])r=k;return r};
class Spr{constructor(v,w){this.v=v.slice();this.d=v.map(()=>0);this.w=w}step(T,dt,w=this.w){for(let i=0;i<this.v.length;i++){const a=w*w*(T[i]-this.v[i])-2*w*this.d[i];this.d[i]+=a*dt;this.v[i]+=this.d[i]*dt}return this.v}}
const loc=(s,l,u,f)=>{const S=Math.sin(s.yaw),C=Math.cos(s.yaw);return[s.x+C*l+S*f,u,s.z-S*l+C*f]};
export function simulate(dur){
 const dt=1/120,ids=Object.keys(P),st={},rec=[];
 const ballOwn=t=>{for(const b of BALL){const e=b[0]==='pass'?b[4]:b[3];if(t<e)return b}return BALL.at(-1)};
 const g=(id,t)=>path(P[id],t);
 const ballXZ=t=>{const b=ballOwn(t);if(b[0]==='pass'){const u=clamp((t-b[3])/(b[4]-b[3]),0,1),A=g(b[1],t),B=g(b[2],t);return[lerp(A[0],B[0],u),lerp(A[1],B[1],u)]}return g(b[1],t)};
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
   if(k[1]==='sprint'&&sp>4){const vd=Math.atan2(vx,vz);yT=yT+wrap(vd-yT)*ss(4,9,sp)*.85}
   const w=k[1]==='sprint'?11:8,e=wrap(yT-s.yaw);s.ys+=(w*w*e-2*w*s.ys)*dt;s.yaw+=s.ys*dt;
   const fw=[Math.sin(s.yaw),Math.cos(s.yaw)],lf=[fw[1],-fw[0]];
   s.c.step(S,dt);const[cr,hw,ln]=s.c.v;
   const af=ax*fw[0]+az*fw[1],al=ax*lf[0]+az*lf[1];
   s.lean.step([clamp(af*.0055,-.22,.3),clamp(al*.0055,-.25,.25)],dt);
   // ---- feet: plant, never slide. Path is known, so each step lands exactly where the body will be.
   const chop=k[1]==='chop'||(k[1]==='stunt'&&sp>1);const run=ss(6,13,sp);
   const swing=chop?.13:lerp(.27,.2,ss(2,14,sp));
   const need=s.f.map(f=>{const hx=s.x+lf[0]*f.s*hw+vx*.06,hz=s.z+lf[1]*f.s*hw+vz*.06;return Math.hypot(f.x-hx,f.z-hz)+Math.abs(wrap(f.yaw-(s.yaw+f.s*.28)))*.55});
   const busy=s.f.filter(f=>f.on).length;
   if(!busy||(run>.5&&busy===1&&s.f.find(f=>f.on)&&(t-s.f.find(f=>f.on).t0)>.75*swing)){
    let j=need[0]>need[1]?0:1;if(Math.abs(need[0]-need[1])<.25)j=s.f[0].last<s.f[1].last?0:1;
    const f=s.f[j],thr=chop?0:.42+.2*run;
    if(!f.on&&(need[j]>thr||chop)){const T=t+swing,la=swing*lerp(.45,.62,run);const q=path(p,T+la);
     const yL=s.yaw+clamp(s.ys*swing,-.6,.6)+f.s*.28*(1-run*.8);const w2=lerp(hw,.28,run);
     f.on=1;f.t0=t;f.t1=T;f.fx=f.x;f.fz=f.z;f.fy=f.yaw;f.tx=q[0]+lf[0]*f.s*w2;f.tz=q[1]+lf[1]*f.s*w2;f.ty=f.yaw+wrap(yL-f.yaw);f.last=t;
     f.hgt=chop?.22:lerp(.16+.05*Math.min(3,Math.hypot(f.tx-f.x,f.tz-f.z)),1.05,run);s.ph=f.s}}
   for(const f of s.f)if(f.on){const u=(t-f.t0)/(f.t1-f.t0);if(u>=1){f.on=0;f.x=f.tx;f.z=f.tz;f.y=0;f.yaw=f.ty;f.pitch=0;s.land=1}else{const q=mj(u);f.x=lerp(f.fx,f.tx,q);f.z=lerp(f.fz,f.tz,q);f.yaw=lerp(f.fy,f.ty,q);f.y=f.hgt*Math.pow(Math.sin(Math.PI*Math.pow(u,.8)),1.3);f.pitch=(.25+.6*run)*Math.sin(Math.PI*u)*(1-u*.9)}}
   // hips follow support; drop when a stride is long
   let hy=3.69*p.h*cr;const L=2.80*p.h*.985;
   for(const f of s.f){const dx=f.x-(s.x+lf[0]*f.s*.28),dz=f.z-(s.z+lf[1]*f.s*.28);const r=Math.sqrt(Math.max(.4,L*L-Math.min(dx*dx+dz*dz,L*L*.8)));hy=Math.min(hy,f.y+.54*p.h+r+.35*p.h)}
   s.hip.step([hy],dt);
   // ---- ball in hands
   const mine=own[0]!=='pass'&&own[1]===id;const ps=own[0]==='pass'&&own[1]===id,cat=own[0]==='pass'&&own[2]===id;
   const isH=mine&&own[0]==='hold',isD=mine&&own[0]==='drib';
   const loading=isH&&own[3]-t<.22;
   const tri=loading?[0,4.3,1.75]:k[2]==='pocket'?[-.25,4.85+.25*Math.sin((t-37)*3),1.0]:[-.55+.12*Math.sin(t*1.3),3.35+.12*Math.sin(t*1.9),1.15];
   s.bl.step([tri[0],tri[1]*p.h,tri[2]],dt,loading?16:9);
   s.wh.step([isH?1:0],dt,ps?30:18);s.wd.step([isD?1:0],dt,18);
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
  const B=own[1],so=st[B],hp=s=>loc(s,s.bl.v[0],s.bl.v[1]-(.9-s.c.v[0])*2.2,s.bl.v[2]);
  const PER=.56,dr=(s,t0,te)=>{const n=Math.max(1,Math.round((te-t0)/PER)),u=(t-t0)/((te-t0)/n);const H=3.0,y=.4+(H-.4)*Math.pow(Math.abs(Math.cos(Math.PI*u)),.75);return loc(s,-1.05,y,1.25+.03*s.sp)};
  if(own[0]==='pass'){const u=clamp((t-own[3])/(own[4]-own[3]),0,1);if(relT!==own[3]){relT=own[3];rel=bp.slice()}
   const c=st[own[2]],T=loc(c,0,4.25*P[own[2]].h-(.9-c.c.v[0])*2,1.85);bp=[0,1,2].map(j=>lerp(rel[j],T[j],u));bp[1]+=1.1*4*u*(1-u);c.bl.v=[0,T[1]+(.9-c.c.v[0])*2.2,1.85];c.bl.d=[0,0,0];spin+=dt*14}
  else if(own[0]==='drib'){const q=dr(so,own[2],own[3]),h=hp(so),w=ss(own[2],own[2]+.16,t)*(1-ss(own[3]-.1,own[3],t));bp=q.map((v,j)=>lerp(h[j],v,w));spin+=dt*6;
   if(t>own[3]-.12){so.bl.v=[-.8,3.1,1.25]}}
  else bp=hp(so);
  if(i%2===0&&t>=-1e-6){const R={t,b:bp.slice(),spin,own:own[0]==='pass'?null:B,drib:own[0]==='drib'};
   for(const id of ids){const s=st[id];R[id]={x:s.x,z:s.z,yaw:s.yaw,c:s.c.v[0],ln:s.c.v[2],la:s.lean.v[0],lr:s.lean.v[1],hy:s.hip.v[0],sp:s.sp,hl:s.hl.v.slice(),hr:s.hr.v.slice(),wh:clamp(s.wh.v[0],0,1),wd:clamp(s.wd.v[0],0,1),f:s.f.map(f=>[f.x,f.y,f.z,f.yaw,f.pitch]),arm:key(P[id].s,t)[2]}}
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

