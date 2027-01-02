import * as T from 'three';
import {reel,warp,DUR,mj,clamp,lerp,ss,win,P} from './sim.js';
import {build,PACK,RIM} from './scene.js';
const LIME='#BAF160',NAVY='#040718',BLUE='#2F6BE0',TEAL='#79CFC4',RED='#FF4B3A',GOLD='#FFC23D';
const W=1080,H=1920;
const back=u=>{u=clamp(u,0,1);const c=1.35;return 1+(c+1)*Math.pow(u-1,3)+c*Math.pow(u-1,2)};
// ================= camera: one continuous shot, no cuts =================
// [start,end, position, target, fov]  overlapping minimum-jerk moves
const CAM=[[0,0,[-12,10.5,50],[-17.5,3.8,10],50],
 [-.5,3.5,[14,9,49],[18.2,5,9.5],50],
 [3.85,5.8,[0,50,74],[0,0,15],56],
 [8.8,10.4,[-5,31,59],[-5.5,0,11.5],50],
 [10.9,12.4,[0,31,60],[-.5,0,13],50],
 [12.6,14.2,[2.5,40,68],[1,0,13.5],55],
 [14.4,16.9,[15,18,57],[14.2,2.5,11],53],
 [16.9,18.3,[33,10.5,37],[16.4,5.6,12],60],
 [19.85,21.5,[-9,25,61],[-11,1.5,12],52],
 [22.0,24.5,[-10.5,10.5,41],[-4,4.8,8.5],45],
 [25.95,27.6,[0,38,68],[0,0,13],54],
 [28.3,30.2,[13,18,50],[10.5,2.2,12.5],50],
 [30.9,32.6,[25,9.5,25.5],[4,5.4,8],52],
 [34.05,35.9,[0,50,74],[0,0,15],56],
 [38.2,43.9,[0,44,68],[0,2,10],50]];
const camAt=t=>{let c=[...CAM[0][2],...CAM[0][3],CAM[0][4]],p=c.slice();for(const k of CAM.slice(1)){const q=[...k[2],...k[3],k[4]],u=mj((t-k[0])/(k[1]-k[0]));c=c.map((v,i)=>v+(q[i]-p[i])*u);p=q}
 c[0]+=.5*Math.sin(t*.55);c[1]+=.25*Math.sin(t*.43+1);c[2]+=.3*Math.sin(t*.37+2);return{p:c.slice(0,3),q:c.slice(3,6),fov:c[6]}};
// ================= floor graphics =================
let S,R,tl,ctx,cv,bl,bl2;const C=h=>new T.Color(h);
const VS=`attribute vec2 k;varying vec2 v;varying float al;uniform float off;void main(){v=k;al=k.x;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);gl_Position.z-=off*gl_Position.w;}`;
const FS=`varying vec2 v;uniform vec3 c;uniform float a,rev,dash,len,time,core;void main(){float e=abs(v.y);float d=fwidth(v.y);float b=1.-smoothstep(core-d,core+d,e);float g=pow(max(0.,1.-e),2.2)*.55;float s=v.x*len;float m=1.;if(dash>0.){float q=fract(s/dash-time);m=smoothstep(.0,.06,q)*(1.-smoothstep(.56,.62,q));}
 float r=1.-smoothstep(rev-.004,rev+.004,v.x);float o=(b+g*(1.-b))*a*r*mix(m,1.,0.);if(o<.004)discard;gl_FragColor=vec4(mix(c,vec3(1.),b*.04),o);\n#include <colorspace_fragment>\n}`;
class Rib{constructor(col,n=64,core=.42){this.n=n;this.g=new T.BufferGeometry();this.p=new Float32Array(n*6);this.k=new Float32Array(n*4);const ix=[];for(let i=0;i<n-1;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}this.g.setIndex(ix);this.g.setAttribute('position',new T.BufferAttribute(this.p,3));this.g.setAttribute('k',new T.BufferAttribute(this.k,2));
  this.u={c:{value:C(col)},a:{value:0},rev:{value:1},dash:{value:0},len:{value:1},time:{value:0},core:{value:core},off:{value:.0004}};this.o=new T.Mesh(this.g,new T.ShaderMaterial({uniforms:this.u,vertexShader:VS,fragmentShader:FS,transparent:true,depthWrite:false,side:T.DoubleSide}));this.o.frustumCulled=false;this.o.renderOrder=2;S.fx.add(this.o)}
 set(fn,w,a,{rev=1,dash=0,time=0,head=0,y=.035}={}){this.o.visible=a>.003&&rev>.001;if(!this.o.visible)return;const n=this.n,pt=[];let L=0;for(let i=0;i<n;i++){const q=fn(i/(n-1)*(head?rev:1));pt.push(q);if(i)L+=Math.hypot(q[0]-pt[i-1][0],q.at(-1)-pt[i-1].at(-1))}
  let l=0;for(let i=0;i<n;i++){const A=pt[Math.max(0,i-1)],B=pt[Math.min(n-1,i+1)];let dx=B[0]-A[0],dz=B.at(-1)-A.at(-1);const d=Math.hypot(dx,dz)||1;dx/=d;dz/=d;if(i)l+=Math.hypot(pt[i][0]-pt[i-1][0],pt[i].at(-1)-pt[i-1].at(-1));let ww=w;if(head&&L>.5){const r=(L-l)/head;if(r<1)ww=w*2.7*Math.max(0,r)}
   const Y=pt[i].length===3?pt[i][1]:y;this.p.set([pt[i][0]-dz*ww,Y,pt[i].at(-1)+dx*ww,pt[i][0]+dz*ww,Y,pt[i].at(-1)-dx*ww],i*6);this.k.set([l/(L||1),-1,l/(L||1),1],i*4)}
  this.g.attributes.position.needsUpdate=this.g.attributes.k.needsUpdate=true;const u=this.u;u.a.value=a;u.rev.value=head?2:rev;u.dash.value=dash;u.len.value=L;u.time.value=time}}
class Zone{constructor(col,pts,op=.3){const sh=new T.Shape(pts.map(p=>new T.Vector2(p[0],p[1])));this.g=new T.ShapeGeometry(sh,48);this.m=new T.ShaderMaterial({uniforms:{c:{value:C(col)},a:{value:0},t:{value:0},r:{value:99}},vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*viewMatrix*vec4(position.x,.022,position.y,1.);gl_Position.z-=.0003*gl_Position.w;}`,
  fragmentShader:`varying vec2 p;uniform vec3 c;uniform float a,t,r;void main(){float s=smoothstep(.42,.5,abs(fract((p.x+p.y)*.42-t*.35)-.5));float d=length(p-vec2(0.,5.25));float w=1.-smoothstep(r-1.5,r,d);gl_FragColor=vec4(c,a*(.75+.5*s)*w);\n#include <colorspace_fragment>\n}`,transparent:true,depthWrite:false,side:T.DoubleSide});this.o=new T.Mesh(this.g,this.m);this.o.frustumCulled=false;this.o.renderOrder=1;S.fx.add(this.o);this.op=op}
 set(a,t,r=99){this.o.visible=a>.003;this.m.uniforms.a.value=a*this.op;this.m.uniforms.t.value=t;this.m.uniforms.r.value=r}}
class FText{constructor(txt,col,w,h,bg){const c=document.createElement('canvas');c.width=1024;c.height=Math.round(1024*h/w);const g=c.getContext('2d');g.font=`italic 900 ${c.height*.92}px Barlow`;const m=g.measureText(txt).width;const f=Math.min(1,980/m);g.font=`italic 900 ${c.height*.92*f}px Barlow`;g.textAlign='center';g.textBaseline='middle';g.fillStyle=col;g.fillText(txt,508,c.height*.54);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;this.o=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));this.o.rotation.order='YXZ';this.o.rotation.x=-Math.PI/2;this.o.renderOrder=3;S.fx.add(this.o)}
 set(x,z,a,ry=0,sc=1){this.o.visible=a>.003;this.o.position.set(x,.045,z);this.o.rotation.y=ry;this.o.material.opacity=a;this.o.scale.setScalar(sc)}}
const circ=(x,z,r)=>u=>{const a=u*2*Math.PI;return[x+r*Math.cos(a),z+r*Math.sin(a)]},seg=(a,b,k=0)=>u=>{const dx=b[0]-a[0],dz=b[1]-a[1];const q=k*4*u*(1-u);return[lerp(a[0],b[0],u)-dz*q,lerp(a[1],b[1],u)+dx*q]};
const arcA=Math.asin(-5.25/PACK),packArc=u=>{const a=lerp(Math.PI-arcA,arcA,u);return[PACK*Math.cos(a),5.25+PACK*Math.sin(a)]};
let F;
function mkFloor(){const A=()=>new Rib('#ffffff',64,.42);const oval=(x,z,a,b)=>[...Array(41)].map((_,i)=>[x+a*Math.cos(i/20*Math.PI),z+b*Math.sin(i/20*Math.PI)]);F={rings:{},a:[...Array(9)].map(A),wing:new Zone(LIME,oval(22.7,9.9,3.2,3.2),.55),rim:new Zone(LIME,oval(-2.6,9,3.4,3.6),.5),hole:new Zone(LIME,oval(4.6,9.4,4,3.8),.5),n:[1,2,3].map(k=>new FText(String(k),'#fff',5,4.6))};for(const id in P)F.rings[id]=new Rib('#fff',56,.3)}
const XZ=(r,id)=>[r[id].x,r[id].z];
const toward=(a,b,d)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[a[0]+(b[0]-a[0])*d/L,a[1]+(b[1]-a[1])*d/L]};
const poly=pts=>u=>{const q=u*(pts.length-1),i=Math.min(pts.length-2,Math.floor(q));return[lerp(pts[i][0],pts[i+1][0],q-i),lerp(pts[i][1],pts[i+1][1],q-i)]};
const bez=pts=>{const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],0,p[1])));return u=>{const q=c.getPoint(clamp(u,0,1));return[q.x,q.z]}};
const RUNP=[[-20.6,7.6],[-16.4,12.3],[-10.6,16.9],[.4,19.6],[11.2,17.9],[20.9,11.4]],C1=[[-16.6,12.6],[-12,16.6],[-7.9,15.3],[-5,11.4],[-2.3,8.3]],C2=[[-7.4,18],[0,19.4],[4.6,17.4],[4.6,13],[2.2,8.6]],SL=[[11.2,12.9],[8.4,11.9],[5,9.8],[2.1,8]];
function floor(r,t){const f=F,o=id=>XZ(r,id),off=1-.85*r.play.k,ring={},col={};for(const id in P){ring[id]=0;col[id]=P[id].team?RED:'#1F5BFF'}
 const R1=(id,c,...w)=>{const a=Math.max(...w.map(q=>win(t,q[0],q[1],.3,.35)));if(a>ring[id]){ring[id]=a;col[id]=c}};
 R1('o2',LIME,[0,3.8],[7.5,9.3],[14.5,19.5],[21.2,25.6],[27.2,30.2]);R1('o5',LIME,[9.4,14.3]);R1('o4',LIME,[11.2,14.3]);R1('o3',LIME,[12.8,14.3],[30.3,33.8]);R1('x2',RED,[20.6,22.9]);R1('x4',RED,[28.7,31.2]);R1('x3',RED,[29.1,31.6]);
 for(const id in P){const q=f.rings[id],a=ring[id]*off,p=1+.05*Math.sin(t*5),e=r[id];const mx=(e.f[0][0]+e.f[1][0])/2,mz=(e.f[0][2]+e.f[1][2])/2;q.u.c.value.set(col[id]);q.set(circ(lerp(mx,e.x,.5),lerp(mz,e.z,.5),1.75*p*lerp(1.5,1,clamp(a,0,1))),.24,a*.95,{})}
 const A=f.a;A.forEach(x=>x.o.visible=false);const arr=(i,fn,c,t0,t1,{w=.36,dash=0,d=.5}={})=>{const al=win(t,t0,t1,.12,.35)*off;if(al<=0)return;A[i].u.c.value.set(c);A[i].set(fn,w,al,{rev:mj((t-t0)/d),dash,time:t*1.6,head:1.5})};const OR='#FF6A00',BL='#1550FF',TE='#5FE3FF';
 arr(0,bez(RUNP),LIME,.05,3.1,{d:1.5,w:.4});arr(1,seg([12.2,.1],[21.3,8.6]),OR,2.15,3.5,{dash:1.2,d:.4});
 arr(2,seg([-8.8,6.6],[-10.6,11.4]),BL,9.3,10.9,{d:.5,w:.42});arr(3,seg([7,6.8],[1.7,14.2]),BL,11.1,12.9,{d:.6,w:.42});arr(4,seg([20.5,6],[13.9,12.6]),BL,12.75,14.4,{d:.6,w:.42});
 const sn=i=>Math.max(win(t,[10.3,11.95,13.65][i],16.6,.25,.5),win(t,35.1,38.9,.3,.4)*0)*off;f.n[0].set(-14.4,15.2,sn(0));f.n[1].set(-.2,19.6,sn(1));f.n[2].set(15.6,16.6,sn(2));
 arr(0,bez(RUNP),LIME,14.35,17.5,{d:1.5,w:.44});arr(1,seg([12.2,.1],[21.3,8.6]),OR,16.95,18.0,{dash:1.2,d:.4});f.wing.set(win(t,16.3,19.4,.4,.5)*off,t);
 arr(5,bez(C1),LIME,21.75,24.6,{d:1.2,w:.44});arr(6,bez(C2),TE,23.0,24.7,{d:.9,w:.34,dash:1.6});f.rim.set(win(t,23.2,25.4,.35,.5)*off,t);arr(1,seg([10.2,-.9],[-3.2,9.1]),OR,23.75,24.75,{dash:1.2,d:.4});
 arr(0,bez(RUNP),'#9fb2ea',27.1,30.0,{d:1.5,w:.3});arr(7,bez(SL),LIME,30.5,33.2,{d:.8,w:.46});f.hole.set(win(t,30.9,33.6,.35,.5)*off,t);arr(1,seg([11.1,.1],[5.6,9]),OR,31.75,32.7,{dash:1.2,d:.35});
 arr(0,bez(RUNP),LIME,35.3,44,{d:.9,w:.42});arr(5,bez(C1),TE,36.05,44,{d:.7,w:.42});arr(7,bez(SL),'#FFC23D',36.6,44,{d:.6,w:.46})}
// ================= HUD =================
const font=(w,s,i)=>`${i?'italic ':''}${w} ${s}px Barlow`,inter=(w,s)=>`${w} ${s}px Inter`;
const rr=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r)};
const sk=(x,y,w,h,k)=>{ctx.beginPath();ctx.moveTo(x+k,y);ctx.lineTo(x+w+k,y);ctx.lineTo(x+w-k,y+h);ctx.lineTo(x-k,y+h);ctx.closePath()};
const BEATS=[[0,'3 SCREENS. |1 SHOOTER.','BASELINE INBOUNDS PLAY / TRY TO GUARD IT',0],[4.55,'RUN IT: |TRIPLE','EVERYBODY STARTS LOW / SHOOTER IN THE CORNER',0],[9.15,'3 SCREENS |IN A ROW','5 GOES FIRST / THEN 4 / THEN 3',1],[14.4,'RUN OFF |ALL THREE','CORNER TO CORNER',2],[17.0,'PASS. |THREE BALL.','SHOOT IT ON THE CATCH',2],[20.35,'CURL |IT','HIS MAN IS CHASING HIM',3],[26.65,'THEY |JUMP OUT','EVERYBODY HELPS ON THE SHOOTER',4],[30.35,'SLIP |IT','3 CUTS TO THE RIM / NOBODY HOME',4],[35.1,'READ |WHO HELPS','SHOOT IT / CURL IT / SLIP IT',4],[38.55,'',' ',4]];
const TABS=[['SETUP'],['SCREENS'],['1  ?','1  SHOOT',17.3],['2  ?','2  CURL',21.9],['3  ?','3  SLIP',30.95]];
function header(t){
 const e=1-ss(38.35,38.75,t);if(e<=0)return;const g=ctx.createLinearGradient(0,0,0,565);g.addColorStop(0,'rgba(5,11,44,.96)');g.addColorStop(.74,'rgba(6,14,54,.86)');g.addColorStop(1,'rgba(6,14,54,0)');ctx.globalAlpha=e;ctx.fillStyle=g;ctx.fillRect(0,0,W,565);
 ctx.fillStyle=TEAL;ctx.beginPath();ctx.arc(70,191,9+1.5*Math.sin(t*5),0,7);ctx.fill();ctx.font=inter(800,27);ctx.letterSpacing='6px';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText('COACH JOE GOODE',95,192);ctx.letterSpacing='0px';
 let n=0;for(let i=0;i<BEATS.length;i++)if(t>=BEATS[i][0])n=i;
 for(const i of[n-1,n]){if(i<0||!BEATS[i][1])continue;const[t0,ti,su]=BEATS[i];const o=i===n?0:mj((t-BEATS[n][0])/.34),inn=i===0?1:mj((t-t0-.10)/.5);if(o>=1)continue;
  const[a,b]=ti.split('|');let fs=150;ctx.font=font(900,fs,1);const wd=ctx.measureText(a+b).width;if(wd>930){fs*=930/wd;ctx.font=font(900,fs,1)}
  ctx.save();ctx.beginPath();ctx.rect(0,222,W,150);ctx.clip();const y=302+(1-inn)*150-o*150;ctx.fillStyle='#fff';ctx.fillText(a,62,y);const wa=ctx.measureText(a).width;ctx.fillStyle=LIME;ctx.fillText(b,62+wa,y);ctx.restore();
  ctx.save();ctx.beginPath();ctx.rect(0,374,W,46);ctx.clip();ctx.font=inter(800,26);ctx.letterSpacing='1.5px';let sw=ctx.measureText(su).width;if(sw>950)ctx.font=inter(800,26*950/sw);ctx.fillStyle=TEAL;const in2=i===0?1:mj((t-t0-.2)/.5);ctx.fillText(su,64,397+(1-in2)*46-o*46);ctx.letterSpacing='0px';ctx.restore()}
 // tabs with a sliding highlight
 const tv=ss(.3,.8,t);if(tv>0){ctx.globalAlpha=e*tv;const x0=60,g=10,w=(960-4*g)/5,y=440;let pos=0;{let prev=0;for(let i=1;i<BEATS.length;i++){const u=mj((t-BEATS[i][0]-.05)/.5);pos+=(BEATS[i][3]-prev)*u;prev=BEATS[i][3]}}
  for(let i=0;i<5;i++){rr(x0+i*(w+g),y,w,58,14);ctx.fillStyle='rgba(14,24,59,.88)';ctx.fill();ctx.strokeStyle='rgba(140,165,235,.35)';ctx.lineWidth=2;ctx.stroke()}
  rr(x0+pos*(w+g),y,w,58,14);ctx.fillStyle=BLUE;ctx.shadowColor='rgba(47,107,224,.9)';ctx.shadowBlur=22;ctx.fill();ctx.shadowBlur=0;rr(x0+pos*(w+g)+28,y+64,w-56,5,3);ctx.fillStyle=LIME;ctx.fill();
  ctx.textAlign='center';ctx.font=inter(800,23);for(let i=0;i<5;i++){ctx.fillStyle=Math.abs(pos-i)<.5?'#fff':'rgba(190,205,245,.72)';const Tb=TABS[i],X=x0+i*(w+g)+w/2;if(!Tb[1])ctx.fillText(Tb[0],X,y+30);else{const u=mj((t-Tb[2])/.4),b=ctx.globalAlpha;ctx.globalAlpha=b*(1-u);if(u<1)ctx.fillText(Tb[0],X,y+30-u*22);ctx.globalAlpha=b*u;if(u>0){if(u>=1&&Math.abs(pos-i)>.5)ctx.fillStyle=LIME;ctx.fillText(Tb[1],X,y+52-u*22)}ctx.globalAlpha=b}}}
 ctx.globalAlpha=1;ctx.textAlign='left'}
// labels pinned to players:  [t0,t1, id|[x,y,z], text, style, rise, dx]
const L=[[.15,1.1,'o2','SHOOTER','l',1],[4.95,6.4,'o1','INBOUNDER','b',.9],[7.5,9.1,'o2','SHOOTER','l',1],[9.45,10.25,'o5','THE 5','b',1],[10.3,11.25,'o5','SCREEN 1','l',1],[11.3,11.95,'o4','THE 4','b',1],[12.0,12.8,'o4','SCREEN 2','l',1],[12.8,13.6,'o3','THE 3','b',1],[13.7,14.6,'o3','SCREEN 3','l',1],[15.7,16.7,'x2','STUCK','r',1],[16.95,17.6,'o1','PASS','o',.8],
 [20.7,22.0,'x2','CHASING','r',1],[22.2,23.3,'o2','CURL','l',1],[23.6,24.7,[4.7,1,15],'OR CURL HERE','w',0],[23.75,24.5,'o1','PASS','o',.8],[29.15,30.4,'x4','HELP','r',1],[29.35,30.9,'x3','HELP','r',1],[30.95,32.0,'o3','SLIP','l',1],[31.8,32.5,'o1','PASS','o',.8],
 [35.35,38.4,[21.5,1,13],'SHOOT','l',0],[36.1,38.4,[-4.6,1,12],'CURL','w',0],[36.65,38.4,[6.8,1,11.4],'SLIP','o',0]];
const SW={o:['#FF9A3D','#1b0d00'],b:['#2F6BE0','#fff'],l:[LIME,NAVY],L:[LIME,NAVY],r:[RED,'#fff'],w:['#fff',NAVY]};
function headOf(r,id){if(id==='hug'){const c=toward(XZ(r,'o2'),RIM,2.9);return[c[0],1,c[1]]}if(Array.isArray(id))return id;const h=S.pl[id].head;return[h.x,h.y+.35,h.z]}
function labels(r,t){for(const[a,b,id,tx,st,up]of L){const v=win(t,a,b,.01,.18)*(1-r.play.k);if(r.play.k>.95)continue;if(t<a||t>b)continue;const k=back((t-a)/.3);const p=S.proj(...headOf(r,id));if(p[2]>1)continue;const big=st==='L'?1.9:1;const fs=42*big;ctx.font=font(900,fs,1);const w=ctx.measureText(tx).width+44*big,h=58*big;let x=clamp(p[0],w/2+22,W-w/2-22),y=p[1]-26-up*26-h/2;y=Math.max(y,552);
  ctx.save();ctx.globalAlpha=v;ctx.translate(x,y+h/2);ctx.scale(k,k);ctx.translate(0,-h/2);ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=16;ctx.shadowOffsetY=5;sk(-w/2,-h/2,w,h,9);ctx.fillStyle=SW[st][0];ctx.fill();if(!big-1){ctx.beginPath();ctx.moveTo(-12,h/2-1);ctx.lineTo(12,h/2-1);ctx.lineTo(0,h/2+15);ctx.fill()}ctx.shadowColor='transparent';ctx.fillStyle=SW[st][1];ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(tx,-2,3*big);ctx.restore()}
 // YOU marker, 2K style
 const yv=0;if(yv>0){const p=S.proj(...headOf(r,'o1'));const y=p[1]-34+5*Math.sin(t*5);ctx.globalAlpha=yv;ctx.fillStyle=GOLD;ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(p[0]-20,y-20);ctx.lineTo(p[0]+20,y-20);ctx.lineTo(p[0],y+6);ctx.fill();ctx.font=font(900,48,1);ctx.textAlign='center';ctx.fillText('YOU',p[0]-2,y-44);ctx.shadowBlur=0;ctx.globalAlpha=1}
 ctx.textAlign='left'}
// badge popups
const BD=[[13.95,15.9,'BRICK WALL','wall'],[18.6,19.95,'DEADEYE','eye'],[24.75,26.0,'LAYUP MIXMASTER','hand'],[32.7,34.1,'PAINT PRODIGY','shield']];
function badges(t){for(const[a,b,n,ic]of BD){if(t<a||t>b)continue;const i=mj((t-a)/.45),o=mj((t-b+.35)/.35),x=lerp(-560,54,i)-o*640,y=1276;
  ctx.save();ctx.translate(x,y);ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=24;ctx.font=font(900,46,1);const w=Math.max(300,ctx.measureText(n).width+190);const g=ctx.createLinearGradient(0,0,w,0);g.addColorStop(0,'rgba(58,16,110,.97)');g.addColorStop(1,'rgba(14,16,60,.90)');sk(10,0,w,112,10);ctx.fillStyle=g;ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#C77BFF';ctx.fillRect(4,108,(w-8)*clamp((t-a-.3)/.8,0,1),5);
  const hx=(R,c)=>{ctx.beginPath();for(let q=0;q<6;q++){const A=q*Math.PI/3+Math.PI/6;ctx[q?'lineTo':'moveTo'](74+R*Math.cos(A),56+R*Math.sin(A))}ctx.closePath();ctx.fillStyle=c;ctx.fill()};const pu=1+.05*Math.sin((t-a)*9)*Math.exp(-(t-a)*2);ctx.save();ctx.translate(74,56);ctx.rotate((1-back((t-a-.15)/.5))*1.2);ctx.scale(pu,pu);ctx.translate(-74,-56);const hg=ctx.createLinearGradient(20,0,130,112);hg.addColorStop(0,'#E9B8FF');hg.addColorStop(.5,'#9B3DF0');hg.addColorStop(1,'#4A0E96');hx(64,'#fff');hx(58,hg);hx(44,'#2a0a5e');
  ctx.strokeStyle='#fff';ctx.fillStyle='#fff';ctx.lineWidth=6;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();if(ic==='wall'){for(const[q,z,e]of[[50,38,22],[76,38,22],[50,52,10],[64,52,22],[90,52,8],[50,66,22],[76,66,22]])ctx.rect(q,z,e,9);ctx.fill()}else if(ic==='eye'){ctx.ellipse(74,56,26,15,0,0,7);ctx.stroke();ctx.beginPath();ctx.arc(74,56,7,0,7);ctx.fill()}else if(ic==='hand'){for(let q=0;q<4;q++){ctx.moveTo(61+q*9,58);ctx.lineTo(60+q*9.5,[40,34,34,40][q])}ctx.moveTo(56,66);ctx.lineTo(50,56);ctx.stroke();rr(57,56,36,24,8);ctx.fill()}else if(ic==='lock'){rr(54,52,40,30,6);ctx.fill();ctx.beginPath();ctx.arc(74,52,13,Math.PI,0);ctx.stroke()}else{ctx.moveTo(74,32);ctx.lineTo(97,41);ctx.quadraticCurveTo(97,70,74,82);ctx.quadraticCurveTo(51,70,51,41);ctx.closePath();ctx.stroke()}ctx.restore();
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font=inter(800,21);ctx.letterSpacing='3px';ctx.fillStyle='#D9A6FF';ctx.fillText('HALL OF FAME',156,34);ctx.letterSpacing='0px';ctx.font=font(900,46,1);ctx.fillStyle='#fff';ctx.fillText(n,154,74);ctx.restore()}}
// shot meter on the closeout: smothered
const GRN='#3BFF6B';function meter(r,t){for(const[t0,rel,id]of[[17.75,18.45,'o2'],[24.3,24.75,'o2'],[32.1,32.62,'o3']]){const a=win(t,t0,rel+1.15,.12,.3);if(!a)continue;const h=S.pl[id].head,p=S.proj(h.x,h.y-1.2,h.z);const x=p[0]+118>W-170?p[0]-165:p[0]+118,y=p[1]-40,HH=230,g=t>=rel,pu=g?Math.exp(-(t-rel)*3.5):0;ctx.save();ctx.globalAlpha=a;
 if(g){ctx.shadowColor=GRN;ctx.shadowBlur=20+50*pu}const u=g?.86:.86*Math.pow(clamp((t-t0)/(rel-t0),0,1),1.25);ctx.fillStyle='rgba(5,9,30,.82)';rr(x,y,36,HH,18);ctx.fill();ctx.strokeStyle=g?GRN:'#fff';ctx.lineWidth=4+5*pu;ctx.stroke();ctx.shadowBlur=0;ctx.save();rr(x+4,y+4,28,HH-8,14);ctx.clip();ctx.fillStyle='rgba(59,255,107,.35)';ctx.fillRect(x,y+HH*.10,36,HH*.12);ctx.fillStyle=g?GRN:'#fff';ctx.fillRect(x,y+HH-HH*u,36,HH*u);ctx.restore();
 if(g){const q=back((t-rel)/.26);ctx.translate(clamp(x-330,190,W-190),y-165);ctx.scale(q,q);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=font(900,76,1);ctx.lineWidth=12;ctx.lineJoin='round';ctx.strokeStyle='rgba(4,7,24,.9)';ctx.strokeText('GREEN!',0,0);ctx.fillStyle=GRN;ctx.fillText('GREEN!',0,0);ctx.font=inter(800,24);ctx.lineWidth=7;ctx.strokeText('EXCELLENT TIMING',0,50);ctx.fillStyle='#fff';ctx.fillText('EXCELLENT TIMING',0,50)}ctx.restore()}}
// instant-replay rewind
function rewind(r,t){const k=r.play.k;if(k<.02)return;ctx.save();
 for(let i=0;i<9;i++){const h=18+((i*37)%60),y=((i*211+t*2600*(i%2?1:-1))%H+H)%H,dx=(i%2?1:-1)*k*(10+(i*13)%22);ctx.drawImage(cv,0,y,W,Math.min(h,H-y),dx,y,W,Math.min(h,H-y))}
 ctx.globalAlpha=.16*k;ctx.fillStyle='#3a62ff';ctx.fillRect(0,0,W,H);ctx.globalAlpha=.20*k;ctx.fillStyle='#02041a';for(let y=(t*240)%8;y<H;y+=8)ctx.fillRect(0,y,W,3);
 ctx.globalAlpha=k;ctx.translate(W/2,960);ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=24;ctx.font=font(900,104,1);ctx.textAlign='center';ctx.textBaseline='middle';const w=ctx.measureText('REWIND').width;ctx.fillStyle='#fff';ctx.fillText('REWIND',60,4);ctx.fillStyle=LIME;for(let i=0;i<2;i++){const x=60-w/2-44-i*58-((t*3)%1)*10;ctx.beginPath();ctx.moveTo(x,-36);ctx.lineTo(x-54,0);ctx.lineTo(x,36);ctx.fill()}ctx.restore()}
const DEF=[[2.6,78],[13.9,84],[18.5,90],[24.9,94],[32.75,97],[36.7,99]];
function bug(t,r){const pl=r.play,mk={1:[14.85,3],2:[12.6,2],3:[14.0,2]}[pl.br],pts=mk&&pl.tau>=mk[0]?mk[1]:0,cu=r.play.cu;const e=mj((t-.2)/.7)*(1-mj((t-38.45)/.4));if(e<=0)return;const y=1556+(1-e)*160,x=60,h=70;ctx.save();ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=18;rr(x,y,960,h,12);ctx.fillStyle='rgba(6,11,40,.94)';ctx.fill();ctx.shadowBlur=0;ctx.save();rr(x,y,960,h,12);ctx.clip();
 ctx.fillStyle='#1d4fd0';ctx.fillRect(x,y,178,h);ctx.fillStyle='#c41f1a';ctx.fillRect(x+178,y,178,h);ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(x+104,y,74,h);ctx.fillRect(x+282,y,74,h);ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font=font(900,42,1);ctx.fillText('BLU',x+51,y+37);ctx.fillText('RED',x+229,y+37);ctx.font=font(900,50);ctx.fillStyle=pts?LIME:'#fff';ctx.fillText(String(97+pts),x+141,y+38);ctx.fillStyle='#fff';ctx.fillText('98',x+319,y+38);
 const c=Math.max(0,4-Math.max(0,pl.tau-({1:12.9,2:11.95,3:13.36}[pl.br]??99)));ctx.font=font(700,40);ctx.fillStyle='#b9c8f5';ctx.fillText('4TH',x+398,y+37);ctx.fillStyle='#fff';ctx.textAlign='left';ctx.font=font(900,46);ctx.fillText(c>=10?'0:'+String(Math.floor(c)).padStart(2,'0'):c.toFixed(1),x+436,y+38);ctx.fillStyle='#FF5A3C';ctx.textAlign='center';ctx.fillText(String(Math.max(1,Math.ceil(c))),x+554,y+38);
 let d=74,pu=0,p0=74;for(const[a,v]of DEF){const u=mj((t-a)/.7);d+=(v-p0)*u;p0=v;if(t>a)pu=Math.max(pu,Math.exp(-(t-a)*3))}ctx.fillStyle='rgba(255,255,255,.14)';ctx.fillRect(x+594,y+14,2,h-28);ctx.textAlign='left';ctx.font=inter(800,20);ctx.letterSpacing='1px';ctx.fillStyle='#b9c8f5';ctx.fillText('PLAY IQ',x+614,y+23);ctx.letterSpacing='0px';rr(x+614,y+40,240,14,7);ctx.fillStyle='rgba(255,255,255,.15)';ctx.fill();const g=ctx.createLinearGradient(x+614,0,x+854,0);g.addColorStop(0,BLUE);g.addColorStop(1,LIME);rr(x+614,y+40,240*clamp((d-60)/39,0,1),14,7);ctx.fillStyle=g;ctx.fill();ctx.translate(x+906,y+37);ctx.scale(1+pu*.25,1+pu*.25);ctx.textAlign='center';ctx.font=font(900,58,1);ctx.fillStyle=pu>.05?LIME:'#fff';ctx.fillText(String(Math.round(d)),0,2);ctx.restore();ctx.restore()}
// captions, word by word
let CH;function mkCap(){CH=[];let c=[];const w=tl.words;w.forEach((q,i)=>{c.push(q);const n=w[i+1];const len=c.reduce((a,b)=>a+b.w.length+1,0);if(!n||n.l!==q.l||/[.?!]$/.test(q.w)&&(len>7||n.s-q.e>.12)||len+n.w.length>27){CH.push(c);c=[]}});CH.forEach((c,i)=>{c.a=c[0].s-.06;c.b=Math.min(c.at(-1).e+.45,CH[i+1]?CH[i+1][0].s-.06:99)})}
function caps(t){const c=CH.find(c=>t>=c.a&&t<c.b);if(!c)return;const y=1452,fs=50;ctx.font=inter(800,fs);const sp=15,ws=c.map(w=>ctx.measureText(w.w).width),tw=ws.reduce((a,b)=>a+b,0)+sp*(c.length-1);const k=lerp(.93,1,mj((t-c.a)/.16)),a=ss(c.a,c.a+.08,t);ctx.save();ctx.globalAlpha=a;ctx.translate(W/2,y);ctx.scale(k,k);rr(-tw/2-34,-48,tw+68,96,22);ctx.fillStyle='rgba(4,7,24,.90)';ctx.fill();ctx.strokeStyle='rgba(150,175,245,.22)';ctx.lineWidth=2;ctx.stroke();let x=-tw/2;ctx.textAlign='left';ctx.textBaseline='middle';
 c.forEach((w,i)=>{const on=t>=w.s-.03,nx=c[i+1],act=on&&(!nx||t<nx.s-.03);ctx.fillStyle=act?LIME:on?'#fff':'rgba(255,255,255,.38)';ctx.fillText(w.w,x,3);x+=ws[i]+sp});ctx.restore()}
function foot(t){ctx.globalAlpha=.9*(1-ss(38.25,38.65,t))*ss(.2,.8,t);ctx.fillStyle='rgba(160,185,250,.35)';ctx.fillRect(60,1650,960,2);ctx.font='600 21px Inter';ctx.letterSpacing='3px';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='rgba(215,226,255,.85)';ctx.fillText('INBOUNDS PLAY / COACH JOE GOODE',60,1676);ctx.letterSpacing='0px';ctx.globalAlpha=1}
function end(t){const a=ss(38.55,39.15,t);if(!a)return;ctx.globalAlpha=a;const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(8,21,63,.95)');g.addColorStop(.42,'rgba(15,36,105,.80)');g.addColorStop(.62,'rgba(24,48,136,.38)');g.addColorStop(1,'rgba(4,7,24,.90)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;
 ctx.textAlign='center';ctx.textBaseline='middle';const ln=(tx,y,fs,t0,col)=>{const u=mj((t-t0)/.55);if(u<=0)return;ctx.save();ctx.beginPath();ctx.rect(0,y-fs*.56,W,fs*1.08);ctx.clip();ctx.font=font(900,fs,1);const w=ctx.measureText(tx).width;if(w>950)ctx.font=font(900,fs*950/w,1);ctx.fillStyle=col;ctx.fillText(tx,W/2-4,y+(1-u)*fs*1.1);ctx.restore()};
 const u0=ss(38.8,39.3,t);ctx.globalAlpha=u0;ctx.fillStyle=TEAL;ctx.beginPath();ctx.arc(W/2-206,352,9,0,7);ctx.fill();ctx.font=inter(800,30);ctx.letterSpacing='7px';ctx.fillStyle='#fff';ctx.fillText('COACH JOE GOODE',W/2+14,353);ctx.letterSpacing='0px';ctx.globalAlpha=1;
 ln('HOW WOULD',500,200,38.8,'#fff');ln('YOU GUARD IT?',684,222,39.0,LIME);
 const q=back((t-40.2)/.4);if(t>40.2){ctx.save();ctx.translate(W/2,862);ctx.scale(q,q);ctx.font=font(900,74,1);const tx='DROP YOUR ANSWER BELOW.',w=ctx.measureText(tx).width+80;sk(-w/2,-56,w,112,14);ctx.fillStyle=LIME;ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=30;ctx.fill();ctx.shadowBlur=0;ctx.fillStyle=NAVY;ctx.fillText(tx,-3,5);ctx.restore()}
 ctx.textAlign='left'}
let vig,nav;
export function frame(t){const i=clamp(Math.round(t*60),0,R.length-1),r=R[i];const c=camAt(t);c.clock=Math.max(1,Math.ceil(4-Math.max(0,r.play.tau-({1:12.9,2:11.95,3:13.36}[r.play.br]??99))));c.hype=Math.max(win(t,2.6,4,.3,.5),win(t,18.4,20.1,.2,.5),win(t,24.7,26.1,.2,.5),win(t,32.5,34.2,.2,.5),win(t,39,43.9,.5,.1));floor(r,t);S.draw(r,t,c);
 ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.drawImage(S.gl.domElement,0,0);
 // bloom
 bl2.globalCompositeOperation='source-over';bl2.filter='brightness(.72) contrast(2.3) blur(5px)';bl2.drawImage(S.gl.domElement,0,0,270,480);bl2.filter='none';ctx.globalCompositeOperation='screen';ctx.globalAlpha=.24;ctx.imageSmoothingQuality='medium';ctx.drawImage(bl,0,0,W,H);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
 ctx.fillStyle=vig;ctx.fillRect(0,0,W,H);ctx.fillStyle=nav;ctx.fillRect(0,1300,W,620);
 labels(r,t);meter(r,t);rewind(r,t);header(t);badges(t);bug(t,r);foot(t);end(t);caps(t);
 const fi=1-ss(0,.12,t);if(0&&fi){ctx.fillStyle=`rgba(4,7,24,${fi})`;ctx.fillRect(0,0,W,H)}}
export async function init(){for(const f of['italic 900','italic 800','900','700'])await document.fonts.load(f+' 40px Barlow');for(const w of[600,800])await document.fonts.load(w+' 30px Inter');
 S=await build(W,H);R=reel();tl=await(await fetch('/assets/timeline.json')).json();mkCap();mkFloor();cv=document.createElement('canvas');cv.width=W;cv.height=H;ctx=cv.getContext('2d',{willReadFrequently:true});document.body.append(cv);bl=document.createElement('canvas');bl.width=270;bl.height=480;bl2=bl.getContext('2d');
 vig=ctx.createRadialGradient(W/2,H*.5,H*.28,W/2,H*.5,H*.66);vig.addColorStop(0,'rgba(2,4,18,0)');vig.addColorStop(1,'rgba(2,4,18,.62)');nav=ctx.createLinearGradient(0,1300,0,1920);nav.addColorStop(0,'rgba(5,10,40,0)');nav.addColorStop(.5,'rgba(5,10,40,.72)');nav.addColorStop(1,'rgba(4,7,24,.97)');
 window.R=R;window.S=S;window.ready=1}
window.frame_=frame;
window.grab=async(t,sc=1,q=.95)=>{frame(t);let c=cv;if(sc!==1){c=document.createElement('canvas');c.width=W*sc;c.height=H*sc;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(cv,0,0,c.width,c.height)}const b=await new Promise(r=>c.toBlob(r,'image/jpeg',q));const a=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode.apply(null,a.subarray(i,i+32768));return btoa(s)};
init().catch(e=>console.log('INIT',e.stack));
