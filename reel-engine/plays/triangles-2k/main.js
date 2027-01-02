import * as T from 'three';
import {reel,warp,DUR,mj,clamp,lerp,ss,win,P} from './sim.js';
import {build,PACK,RIM} from './scene.js';
const LIME='#BAF160',NAVY='#040718',BLUE='#2F6BE0',TEAL='#79CFC4',RED='#FF4B3A',GOLD='#FFC23D';
const W=1080,H=1920;
const back=u=>{u=clamp(u,0,1);const c=1.35;return 1+(c+1)*Math.pow(u-1,3)+c*Math.pow(u-1,2)};
// ================= camera: one continuous shot, no cuts =================
// [start,end, position, target, fov]  overlapping minimum-jerk moves
const CAM=[[0,0,[-7.5,12.5,43.5],[15.5,2.2,10.5],47],
 [.1,3.5,[-5.5,11.5,41],[16,2.6,10],45],
 [3.7,5.6,[6,31,52],[14.2,.5,15],50],
 [6.9,9.0,[8,29,49],[14.8,.5,13],50],
 [10.6,13.0,[9,38,45],[14.0,0,14.2],50],
 [14.4,16.6,[9,30,47],[14.6,.5,13.6],47],
 [17.0,18.6,[9,13,45],[13.6,2.6,9.5],52],
 [19.6,20.9,[10.5,10.5,42],[2.8,4.8,7.6],45],
 [22.1,24.2,[0,76,58],[0,0,16.6],56],
 [30.6,39.6,[0,54,72],[0,1,11],50]];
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
class Tri{constructor(col){this.z=new Zone(col,[[0,0],[1,0],[0,1]],.5);this.r=new Rib(col,120,.34)}
 set(A,B,C,a,t,rev=1,w=.34){const k=.84,cx=(A[0]+B[0]+C[0])/3,cz=(A[1]+B[1]+C[1])/3,q=[A,B,C].map(p=>[cx+(p[0]-cx)*k,cz+(p[1]-cz)*k]);const P=this.z.g.attributes.position;q.forEach((p,i)=>P.setXYZ(i,p[0],p[1],0));P.needsUpdate=true;this.z.set(a*ss(.55,1,rev),t);this.r.set(poly([...q,q[0]]),w,a,{rev})}}
function mkFloor(){const A=()=>new Rib('#ffffff',64,.42);const oval=(x,z,a,b)=>[...Array(41)].map((_,i)=>[x+a*Math.cos(i/20*Math.PI),z+b*Math.sin(i/20*Math.PI)]);F={rings:{},a:[...Array(8)].map(A),w:[new Rib(LIME,64,.3)],gap:new Zone(LIME,oval(21.4,14.4,3.1,3.6),.55),t:[...Array(4)].map(()=>new Tri(LIME)),op:new Zone(LIME,oval(8.6,3.3,3.2,2.9),.55)};for(const id in P)F.rings[id]=new Rib('#fff',56,.3)}
const XZ=(r,id)=>[r[id].x,r[id].z];
const toward=(a,b,d)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[a[0]+(b[0]-a[0])*d/L,a[1]+(b[1]-a[1])*d/L]};
const poly=pts=>u=>{const q=u*(pts.length-1),i=Math.min(pts.length-2,Math.floor(q));return[lerp(pts[i][0],pts[i+1][0],q-i),lerp(pts[i][1],pts[i+1][1],q-i)]};
const bez=pts=>{const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],0,p[1])));return u=>{const q=c.getPoint(clamp(u,0,1));return[q.x,q.z]}};
function floor(r,t){const f=F,o=id=>XZ(r,id),off=1-.85*r.play.k,ring={},col={};for(const id in P){ring[id]=0;col[id]=P[id].team?RED:'#1F5BFF'}
 const R1=(id,c,...w)=>{const a=Math.max(...w.map(q=>win(t,q[0],q[1],.3,.35)));if(a>ring[id]){ring[id]=a;col[id]=c}};
 R1('o2',RED,[.3,3.7],[5.3,7.1],[8.2,9.9]);R1('x4',RED,[.5,3.7],[8.4,9.9]);R1('x2',RED,[5.9,7.1]);R1('o2',LIME,[4.0,5.2],[10.2,19.6],[25.3,33.4]);R1('x2',RED,[12.8,19]);R1('x4',RED,[12.8,19]);R1('o4',LIME,[18.1,21.2],[27.3,33.4]);R1('o3',LIME,[25.3,33.4]);R1('o5',LIME,[26.4,33.4]);
 for(const id in P){const q=f.rings[id],a=ring[id]*off,p=1+.05*Math.sin(t*5),e=r[id];const mx=(e.f[0][0]+e.f[1][0])/2,mz=(e.f[0][2]+e.f[1][2])/2;q.u.c.value.set(col[id]);q.set(circ(lerp(mx,e.x,.5),lerp(mz,e.z,.5),1.75*p*lerp(1.5,1,clamp(a,0,1))),.24,a*.95,{})}
 const A=f.a;A.forEach(x=>x.o.visible=false);const arr=(i,fn,c,t0,t1,{w=.36,dash=0,d=.5}={})=>{const al=win(t,t0,t1,.12,.35)*off;if(al<=0)return;A[i].u.c.value.set(c);A[i].set(fn,w,al,{rev:mj((t-t0)/d),dash,time:t*1.6,head:1.5})};const OR='#FF6A00',BL='#1550FF';
 const near=(a,b)=>{const p=o(a),q=o(b);return seg(toward(p,q,1.9),toward(q,p,1.9))};
 arr(0,seg([20.2,8.4],[14.4,20.6]),BL,3.9,5.5,{d:1.1,w:.42});arr(1,near('x2','o2'),RED,6.05,7.1,{d:.3,w:.4});
 arr(0,seg([14.6,20.6],[20.2,8.6]),BL,7.0,8.6,{d:1.1,w:.42});arr(1,near('x4','o2'),RED,8.5,9.85,{d:.3,w:.4});
 f.gap.set(win(t,10.15,12.4,.35,.6)*off,t);f.op.set(win(t,18.2,20.3,.3,.4)*off,t);
 arr(2,seg([3.2,29.6],[19.6,15.6]),OR,12.85,13.9,{dash:1.2,d:.5});arr(3,near('x2','o2'),RED,17.1,18.1,{d:.4,w:.42});arr(4,near('x4','o2'),RED,17.15,18.1,{d:.4,w:.42});
 arr(5,seg([20.2,13.2],[9.8,4.2]),OR,19.6,20.6,{dash:1.2,d:.4});
 const T3=(i,a,b,c,t0,t1)=>{const v=win(t,t0,t1,.12,.4)*off;f.t[i].set(o(a),o(b),o(c),v,t,mj((t-t0)/.7))};
 if(t<22.5){T3(0,'o2','x2','x4',11.6,17.5);for(const i of[1,2,3])f.t[i].set([0,0],[1,0],[0,1],0,t)}else{T3(0,'o2','x2','x4',25.3,39.6);T3(1,'o3','x1','x3',25.4,39.6);T3(2,'o5','x2','x5',26.45,39.6);T3(3,'o4','x5','x4',27.4,39.6)}
 const B=[[25.9,26.55,'o2','o5'],[27.0,27.6,'o5','o4'],[30.85,31.5,'o4','o2'],[32.55,33.2,'o2','o1']];B.forEach(([a,b,p,q],i)=>arr(6+i%2,near(p,q),OR,a,b+.25,{dash:1.2,d:.4}));arr(5,near('o1','o2'),OR,25.05,26.0,{dash:1.2,d:.4})}
// ================= HUD =================
const font=(w,s,i)=>`${i?'italic ':''}${w} ${s}px Barlow`,inter=(w,s)=>`${w} ${s}px Inter`;
const rr=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r)};
const sk=(x,y,w,h,k)=>{ctx.beginPath();ctx.moveTo(x+k,y);ctx.lineTo(x+w+k,y);ctx.lineTo(x+w-k,y+h);ctx.lineTo(x-k,y+h);ctx.closePath()};
const BEATS=[[0,'WRONG |SPOT','HOW TO BEAT A 2-3 ZONE',0],[3.95,'WATCH |THE WING','WHERE HE STANDS DECIDES WHO GUARDS HIM',0],[5.2,'TOO |HIGH','THE TOP DEFENDER GUARDS YOU',1],[7.5,'TOO |LOW','THE BOTTOM DEFENDER GUARDS YOU',2],[10.15,'STAND IN |THE GAP','BETWEEN TWO DEFENDERS',3],[11.65,'MAKE A |TRIANGLE','YOU + TWO DEFENDERS',3],[17.1,'BOTH |JUMP OUT?','SOMEBODY ELSE IS WIDE OPEN',3],[19.8,'PASS. |LAYUP.','SHORT CORNER / EASY FINISH',3],[23.45,'EVERY |SPOT','WINGS / HIGH POST / SHORT CORNER',4],[30.9,'MAKE IT |CHOOSE','DON\u2019T MATCH UP WITH THE ZONE',4],[33.65,'',' ',4]];
const TABS=[['WRONG SPOT'],['TOO HIGH'],['TOO LOW'],['THE GAP'],['EVERY SPOT']];
function header(t){
 const e=1-ss(33.45,33.85,t);if(e<=0)return;const g=ctx.createLinearGradient(0,0,0,565);g.addColorStop(0,'rgba(5,11,44,.96)');g.addColorStop(.74,'rgba(6,14,54,.86)');g.addColorStop(1,'rgba(6,14,54,0)');ctx.globalAlpha=e;ctx.fillStyle=g;ctx.fillRect(0,0,W,565);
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
const L=[[.45,3.5,'o2','WRONG SPOT','r',1],[4.1,5.2,'o2','THE WING','b',1],[5.35,7.0,'o2','TOO HIGH','r',1],[7.7,9.6,'o2','TOO LOW','r',1],[10.9,12.9,'o2','IN THE GAP','l',1],[14.85,16.8,'x2','MINE?','r',1],[15.25,16.8,'x4','YOURS?','r',1],[18.3,19.75,'o4','WIDE OPEN','l',1],[19.65,20.15,'o2','PASS','o',.8],
 [25.5,26.9,'o2','WING','l',.6],[25.5,26.9,'o3','WING','l',.6],[26.55,27.9,'o5','HIGH POST','l',.6],[27.5,28.9,'o4','SHORT CORNER','l',.6]];
const SW={o:['#FF9A3D','#1b0d00'],b:['#2F6BE0','#fff'],l:[LIME,NAVY],L:[LIME,NAVY],r:[RED,'#fff'],w:['#fff',NAVY]};
function headOf(r,id){if(id==='hug'){const c=toward(XZ(r,'o2'),RIM,2.9);return[c[0],1,c[1]]}if(Array.isArray(id))return id;const h=S.pl[id].head;return[h.x,h.y+.35,h.z]}
function labels(r,t){for(const[a,b,id,tx,st,up]of L){const v=win(t,a,b,.01,.18)*(1-r.play.k);if(r.play.k>.95)continue;if(t<a||t>b)continue;const k=back((t-a)/.3);const p=S.proj(...headOf(r,id));if(p[2]>1)continue;const big=st==='L'?1.9:1;const fs=42*big;ctx.font=font(900,fs,1);const w=ctx.measureText(tx).width+44*big,h=58*big;let x=clamp(p[0],w/2+22,W-w/2-22),y=p[1]-26-up*26-h/2;y=Math.max(y,552);
  ctx.save();ctx.globalAlpha=v;ctx.translate(x,y+h/2);ctx.scale(k,k);ctx.translate(0,-h/2);ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=16;ctx.shadowOffsetY=5;sk(-w/2,-h/2,w,h,9);ctx.fillStyle=SW[st][0];ctx.fill();if(!big-1){ctx.beginPath();ctx.moveTo(-12,h/2-1);ctx.lineTo(12,h/2-1);ctx.lineTo(0,h/2+15);ctx.fill()}ctx.shadowColor='transparent';ctx.fillStyle=SW[st][1];ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(tx,-2,3*big);ctx.restore()}
 // YOU marker, 2K style
 const yv=0;if(yv>0){const p=S.proj(...headOf(r,'o1'));const y=p[1]-34+5*Math.sin(t*5);ctx.globalAlpha=yv;ctx.fillStyle=GOLD;ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(p[0]-20,y-20);ctx.lineTo(p[0]+20,y-20);ctx.lineTo(p[0],y+6);ctx.fill();ctx.font=font(900,48,1);ctx.textAlign='center';ctx.fillText('YOU',p[0]-2,y-44);ctx.shadowBlur=0;ctx.globalAlpha=1}
 ctx.textAlign='left'}
// badge popups
const BD=[[12.0,13.9,'FLOOR SPACER','eye'],[20.15,21.9,'DIMER','hand'],[28.6,30.6,'ZONE BUSTER','shield']];
function badges(t){for(const[a,b,n,ic]of BD){if(t<a||t>b)continue;const i=mj((t-a)/.45),o=mj((t-b+.35)/.35),x=lerp(-560,54,i)-o*640,y=1276;
  ctx.save();ctx.translate(x,y);ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=24;ctx.font=font(900,46,1);const w=Math.max(300,ctx.measureText(n).width+190);const g=ctx.createLinearGradient(0,0,w,0);g.addColorStop(0,'rgba(58,16,110,.97)');g.addColorStop(1,'rgba(14,16,60,.90)');sk(10,0,w,112,10);ctx.fillStyle=g;ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#C77BFF';ctx.fillRect(4,108,(w-8)*clamp((t-a-.3)/.8,0,1),5);
  const hx=(R,c)=>{ctx.beginPath();for(let q=0;q<6;q++){const A=q*Math.PI/3+Math.PI/6;ctx[q?'lineTo':'moveTo'](74+R*Math.cos(A),56+R*Math.sin(A))}ctx.closePath();ctx.fillStyle=c;ctx.fill()};const pu=1+.05*Math.sin((t-a)*9)*Math.exp(-(t-a)*2);ctx.save();ctx.translate(74,56);ctx.rotate((1-back((t-a-.15)/.5))*1.2);ctx.scale(pu,pu);ctx.translate(-74,-56);const hg=ctx.createLinearGradient(20,0,130,112);hg.addColorStop(0,'#E9B8FF');hg.addColorStop(.5,'#9B3DF0');hg.addColorStop(1,'#4A0E96');hx(64,'#fff');hx(58,hg);hx(44,'#2a0a5e');
  ctx.strokeStyle='#fff';ctx.fillStyle='#fff';ctx.lineWidth=6;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();if(ic==='wall'){for(const[q,z,e]of[[50,38,22],[76,38,22],[50,52,10],[64,52,22],[90,52,8],[50,66,22],[76,66,22]])ctx.rect(q,z,e,9);ctx.fill()}else if(ic==='eye'){ctx.ellipse(74,56,26,15,0,0,7);ctx.stroke();ctx.beginPath();ctx.arc(74,56,7,0,7);ctx.fill()}else if(ic==='hand'){for(let q=0;q<4;q++){ctx.moveTo(61+q*9,58);ctx.lineTo(60+q*9.5,[40,34,34,40][q])}ctx.moveTo(56,66);ctx.lineTo(50,56);ctx.stroke();rr(57,56,36,24,8);ctx.fill()}else if(ic==='lock'){rr(54,52,40,30,6);ctx.fill();ctx.beginPath();ctx.arc(74,52,13,Math.PI,0);ctx.stroke()}else{ctx.moveTo(74,32);ctx.lineTo(97,41);ctx.quadraticCurveTo(97,70,74,82);ctx.quadraticCurveTo(51,70,51,41);ctx.closePath();ctx.stroke()}ctx.restore();
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font=inter(800,21);ctx.letterSpacing='3px';ctx.fillStyle='#D9A6FF';ctx.fillText('HALL OF FAME',156,34);ctx.letterSpacing='0px';ctx.font=font(900,46,1);ctx.fillStyle='#fff';ctx.fillText(n,154,74);ctx.restore()}}
// shot meter on the closeout: smothered
const GRN='#3BFF6B';function meter(r,t){for(const[t0,rel,id]of[[20.35,20.86,'o4']]){const a=win(t,t0,rel+1.15,.12,.3);if(!a)continue;const h=S.pl[id].head,p=S.proj(h.x,h.y-1.2,h.z);const x=Math.min(p[0]+118,W-170),y=p[1]-40,HH=230,g=t>=rel,pu=g?Math.exp(-(t-rel)*3.5):0;ctx.save();ctx.globalAlpha=a;
 if(g){ctx.shadowColor=GRN;ctx.shadowBlur=20+50*pu}const u=g?.86:.86*Math.pow(clamp((t-t0)/(rel-t0),0,1),1.25);ctx.fillStyle='rgba(5,9,30,.82)';rr(x,y,36,HH,18);ctx.fill();ctx.strokeStyle=g?GRN:'#fff';ctx.lineWidth=4+5*pu;ctx.stroke();ctx.shadowBlur=0;ctx.save();rr(x+4,y+4,28,HH-8,14);ctx.clip();ctx.fillStyle='rgba(59,255,107,.35)';ctx.fillRect(x,y+HH*.10,36,HH*.12);ctx.fillStyle=g?GRN:'#fff';ctx.fillRect(x,y+HH-HH*u,36,HH*u);ctx.restore();
 if(g){const q=back((t-rel)/.26);ctx.translate(clamp(x-330,190,W-190),y-40);ctx.scale(q,q);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=font(900,76,1);ctx.lineWidth=12;ctx.lineJoin='round';ctx.strokeStyle='rgba(4,7,24,.9)';ctx.strokeText('GREEN!',0,0);ctx.fillStyle=GRN;ctx.fillText('GREEN!',0,0);ctx.font=inter(800,24);ctx.lineWidth=7;ctx.strokeText('EXCELLENT TIMING',0,50);ctx.fillStyle='#fff';ctx.fillText('EXCELLENT TIMING',0,50)}ctx.restore()}}
// instant-replay rewind
function rewind(r,t){const k=r.play.k;if(k<.02)return;ctx.save();
 for(let i=0;i<9;i++){const h=18+((i*37)%60),y=((i*211+t*2600*(i%2?1:-1))%H+H)%H,dx=(i%2?1:-1)*k*(10+(i*13)%22);ctx.drawImage(cv,0,y,W,Math.min(h,H-y),dx,y,W,Math.min(h,H-y))}
 ctx.globalAlpha=.16*k;ctx.fillStyle='#3a62ff';ctx.fillRect(0,0,W,H);ctx.globalAlpha=.20*k;ctx.fillStyle='#02041a';for(let y=(t*240)%8;y<H;y+=8)ctx.fillRect(0,y,W,3);
 ctx.globalAlpha=k;ctx.translate(W/2,960);ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=24;ctx.font=font(900,104,1);ctx.textAlign='center';ctx.textBaseline='middle';const w=ctx.measureText('REWIND').width;ctx.fillStyle='#fff';ctx.fillText('REWIND',60,4);ctx.fillStyle=LIME;for(let i=0;i<2;i++){const x=60-w/2-44-i*58-((t*3)%1)*10;ctx.beginPath();ctx.moveTo(x,-36);ctx.lineTo(x-54,0);ctx.lineTo(x,36);ctx.fill()}ctx.restore()}
const DEF=[[11.0,82],[13.7,87],[18.6,91],[21.1,95],[28.5,97],[32.9,99]];
function bug(t,r){const pl=r.play,mk={1:[21.13,2]}[pl.br],pts=mk&&pl.tau>=mk[0]?mk[1]:0,cu=r.play.cu;const e=mj((t-.2)/.7)*(1-mj((t-33.5)/.4));if(e<=0)return;const y=1556+(1-e)*160,x=60,h=70;ctx.save();ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=18;rr(x,y,960,h,12);ctx.fillStyle='rgba(6,11,40,.94)';ctx.fill();ctx.shadowBlur=0;ctx.save();rr(x,y,960,h,12);ctx.clip();
 ctx.fillStyle='#1d4fd0';ctx.fillRect(x,y,178,h);ctx.fillStyle='#c41f1a';ctx.fillRect(x+178,y,178,h);ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(x+104,y,74,h);ctx.fillRect(x+282,y,74,h);ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font=font(900,42,1);ctx.fillText('BLU',x+51,y+37);ctx.fillText('RED',x+229,y+37);ctx.font=font(900,50);ctx.fillStyle=pts?LIME:'#fff';ctx.fillText(String(97+pts),x+141,y+38);ctx.fillStyle='#fff';ctx.fillText('98',x+319,y+38);
 const c=Math.max(0,24.9-pl.tau);ctx.font=font(700,40);ctx.fillStyle='#b9c8f5';ctx.fillText('4TH',x+398,y+37);ctx.fillStyle='#fff';ctx.textAlign='left';ctx.font=font(900,46);ctx.fillText(c>=10?'0:'+String(Math.floor(c)).padStart(2,'0'):c.toFixed(1),x+436,y+38);ctx.fillStyle='#FF5A3C';ctx.textAlign='center';ctx.fillText(String(Math.max(1,Math.ceil(c-.9))),x+554,y+38);
 let d=74,pu=0,p0=74;for(const[a,v]of DEF){const u=mj((t-a)/.7);d+=(v-p0)*u;p0=v;if(t>a)pu=Math.max(pu,Math.exp(-(t-a)*3))}ctx.fillStyle='rgba(255,255,255,.14)';ctx.fillRect(x+594,y+14,2,h-28);ctx.textAlign='left';ctx.font=inter(800,20);ctx.letterSpacing='1px';ctx.fillStyle='#b9c8f5';ctx.fillText('PLAY IQ',x+614,y+23);ctx.letterSpacing='0px';rr(x+614,y+40,240,14,7);ctx.fillStyle='rgba(255,255,255,.15)';ctx.fill();const g=ctx.createLinearGradient(x+614,0,x+854,0);g.addColorStop(0,BLUE);g.addColorStop(1,LIME);rr(x+614,y+40,240*clamp((d-60)/39,0,1),14,7);ctx.fillStyle=g;ctx.fill();ctx.translate(x+906,y+37);ctx.scale(1+pu*.25,1+pu*.25);ctx.textAlign='center';ctx.font=font(900,58,1);ctx.fillStyle=pu>.05?LIME:'#fff';ctx.fillText(String(Math.round(d)),0,2);ctx.restore();ctx.restore()}
// captions, word by word
let CH;function mkCap(){CH=[];let c=[];const w=tl.words;w.forEach((q,i)=>{c.push(q);const n=w[i+1];const len=c.reduce((a,b)=>a+b.w.length+1,0);if(!n||n.l!==q.l||/[.?!]$/.test(q.w)&&(len>7||n.s-q.e>.12)||len+n.w.length>27){CH.push(c);c=[]}});CH.forEach((c,i)=>{c.a=c[0].s-.06;c.b=Math.min(c.at(-1).e+.45,CH[i+1]?CH[i+1][0].s-.06:99)})}
function caps(t){const c=CH.find(c=>t>=c.a&&t<c.b);if(!c)return;const y=1452,fs=50;ctx.font=inter(800,fs);const sp=15,ws=c.map(w=>ctx.measureText(w.w).width),tw=ws.reduce((a,b)=>a+b,0)+sp*(c.length-1);const k=lerp(.93,1,mj((t-c.a)/.16)),a=ss(c.a,c.a+.08,t);ctx.save();ctx.globalAlpha=a;ctx.translate(W/2,y);ctx.scale(k,k);rr(-tw/2-34,-48,tw+68,96,22);ctx.fillStyle='rgba(4,7,24,.90)';ctx.fill();ctx.strokeStyle='rgba(150,175,245,.22)';ctx.lineWidth=2;ctx.stroke();let x=-tw/2;ctx.textAlign='left';ctx.textBaseline='middle';
 c.forEach((w,i)=>{const on=t>=w.s-.03,nx=c[i+1],act=on&&(!nx||t<nx.s-.03);ctx.fillStyle=act?LIME:on?'#fff':'rgba(255,255,255,.38)';ctx.fillText(w.w,x,3);x+=ws[i]+sp});ctx.restore()}
function foot(t){ctx.globalAlpha=.9*(1-ss(33.4,33.8,t))*ss(.2,.8,t);ctx.fillStyle='rgba(160,185,250,.35)';ctx.fillRect(60,1650,960,2);ctx.font='600 21px Inter';ctx.letterSpacing='3px';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='rgba(215,226,255,.85)';ctx.fillText('ZONE OFFENSE / COACH JOE GOODE',60,1676);ctx.letterSpacing='0px';ctx.globalAlpha=1}
function end(t){const a=ss(33.7,34.3,t);if(!a)return;ctx.globalAlpha=a;const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(8,21,63,.95)');g.addColorStop(.42,'rgba(15,36,105,.80)');g.addColorStop(.62,'rgba(24,48,136,.38)');g.addColorStop(1,'rgba(4,7,24,.90)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;
 ctx.textAlign='center';ctx.textBaseline='middle';const ln=(tx,y,fs,t0,col)=>{const u=mj((t-t0)/.55);if(u<=0)return;ctx.save();ctx.beginPath();ctx.rect(0,y-fs*.56,W,fs*1.08);ctx.clip();ctx.font=font(900,fs,1);const w=ctx.measureText(tx).width;if(w>950)ctx.font=font(900,fs*950/w,1);ctx.fillStyle=col;ctx.fillText(tx,W/2-4,y+(1-u)*fs*1.1);ctx.restore()};
 const u0=ss(34,34.5,t);ctx.globalAlpha=u0;ctx.fillStyle=TEAL;ctx.beginPath();ctx.arc(W/2-206,352,9,0,7);ctx.fill();ctx.font=inter(800,30);ctx.letterSpacing='7px';ctx.fillStyle='#fff';ctx.fillText('COACH JOE GOODE',W/2+14,353);ctx.letterSpacing='0px';ctx.globalAlpha=1;
 ln('STAND IN',500,200,34.05,'#fff');ln('THE GAP.',684,222,34.25,LIME);
 const q=back((t-34.85)/.4);if(t>34.85){ctx.save();ctx.translate(W/2,862);ctx.scale(q,q);ctx.font=font(900,74,1);const tx='SEND THIS TO A TEAMMATE.',w=ctx.measureText(tx).width+80;sk(-w/2,-56,w,112,14);ctx.fillStyle=LIME;ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=30;ctx.fill();ctx.shadowBlur=0;ctx.fillStyle=NAVY;ctx.fillText(tx,-3,5);ctx.restore()}
 ctx.textAlign='left'}
let vig,nav;
export function frame(t){const i=clamp(Math.round(t*60),0,R.length-1),r=R[i];const c=camAt(t);c.clock=Math.max(1,Math.ceil(24-r.play.tau));c.hype=Math.max(win(t,20.6,22.3,.2,.5),win(t,34.2,39.6,.5,.1));floor(r,t);S.draw(r,t,c);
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
