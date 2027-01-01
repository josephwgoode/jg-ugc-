import * as T from 'three';
import {reel,warp,DUR,mj,clamp,lerp,ss,win,P} from './sim.js';
import {build,PACK,RIM} from './scene.js';
const LIME='#BAF160',NAVY='#040718',BLUE='#2F6BE0',TEAL='#79CFC4',RED='#FF4B3A',GOLD='#FFC23D';
const W=1080,H=1920;
const back=u=>{u=clamp(u,0,1);const c=1.35;return 1+(c+1)*Math.pow(u-1,3)+c*Math.pow(u-1,2)};
// ================= camera: one continuous shot, no cuts =================
// [start,end, position, target, fov]  overlapping minimum-jerk moves
const CAM=[[0,0,[-8.5,9.5,64],[-8.5,4.0,17],44],
 [-.35,2.35,[13.5,8,59],[6.4,4.6,15],43],
 [2.7,4.3,[12.5,8.4,56],[5,5.4,12],43],
 [4.4,6.9,[0,74,62],[0,0,16.4],56],
 [8.9,11.4,[-.5,40,72],[-.4,.4,18.3],51],
 [11.4,13.4,[-2.5,25,68],[-1.8,1.9,20],47],
 [14.0,16.4,[12,31,71],[9.4,.8,16.2],49],
 [18.1,20.1,[11.5,10.5,41],[3.6,5.0,7.5],44],
 [21.0,22.5,[13,30,71],[10,.8,16.2],49],
 [24.0,26.2,[16,8.2,58.5],[6.8,4.6,15],43],
 [26.3,27.5,[14,8.6,55],[5,5.4,12],43],
 [27.9,29.4,[10,31,70],[6.6,1,16],47],
 [31.3,33.5,[7.5,10.5,41],[1.7,5.0,7.8],44],
 [34.7,36.7,[0,74,62],[0,0,16.4],56],
 [39.6,45.1,[0,50,74],[0,2,10],50]];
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
function mkFloor(){const A=()=>new Rib('#ffffff',56,.42);F={rings:{},a:[...Array(8)].map(A),w:[0,1,2].map(()=>new Rib(LIME,64,.3)),z2:new Rib(RED,40,.45),z3:new Rib(RED,60,.45),
  gapz:new Zone(LIME,[[6.6,12.5],[16.5,12.5],[16.5,23.5],[6.6,23.5]],.42),cutz:new Zone(LIME,[...Array(41)].map((_,i)=>[6.6+5.2*Math.cos(i/20*Math.PI),6.1+4.2*Math.sin(i/20*Math.PI)]),.5),divez:new Zone(LIME,[...Array(41)].map((_,i)=>[.6+5*Math.cos(i/20*Math.PI),11.2+5*Math.sin(i/20*Math.PI)]),.5),
  n:[1,2,3].map(k=>new FText(String(k),'#fff',5,4.6)),t2:new FText('2',RED,5.2,4.8),t3:new FText('3',RED,5.2,4.8),gap:new FText('GAP','#fff',6.6,3)};for(const id in P)F.rings[id]=new Rib('#fff',56,.3)}
const XZ=(r,id)=>[r[id].x,r[id].z];
const toward=(a,b,d)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[a[0]+(b[0]-a[0])*d/L,a[1]+(b[1]-a[1])*d/L]};
const poly=pts=>u=>{const q=u*(pts.length-1),i=Math.min(pts.length-2,Math.floor(q));return[lerp(pts[i][0],pts[i+1][0],q-i),lerp(pts[i][1],pts[i+1][1],q-i)]};
function floor(r,t){const f=F,o=id=>XZ(r,id),off=1-.85*r.play.k;
 const ring={},col={};for(const id in P){ring[id]=0;col[id]=P[id].team?RED:'#1F5BFF'}
 const R1=(id,c,...w)=>{const a=Math.max(...w.map(q=>win(t,q[0],q[1],.3,.35)));if(a>ring[id]){ring[id]=a;col[id]=c}};
 R1('o1',LIME,[7,9],[13.4,17],[24.3,27.2],[36.9,40.2]);for(const id of['o4','o5'])R1(id,LIME,[9.5,13.4]);for(const id of['x1','x2'])R1(id,RED,[11.5,14.2]);
 R1('x4',RED,[16.9,19.2]);R1('o3',LIME,[18.1,20.3]);R1('x4','#ffffff',[23,24.5]);R1('x5',RED,[29.8,32]);R1('o5',LIME,[31.3,33.6]);R1('x4',RED,[38.85,40.3]);R1('x5',RED,[38.95,40.3]);
 for(const id in P){const q=f.rings[id],a=ring[id]*off,p=1+.05*Math.sin(t*5),e=r[id];const mx=(e.f[0][0]+e.f[1][0])/2,mz=(e.f[0][2]+e.f[1][2])/2;q.u.c.value.set(col[id]);q.set(circ(lerp(mx,e.x,.5),lerp(mz,e.z,.5),1.75*p*lerp(1.5,1,clamp(a,0,1))),.24,a*.95,{})}
 // 2-3 shell
 {const a=win(t,6.35,9.1,.3,.5)*off,v=mj((t-6.35)/.7);f.z2.set(seg(toward(o('x1'),o('x2'),1.4),toward(o('x2'),o('x1'),1.4)),.34,a,{rev:v});f.z3.set(poly([toward(o('x3'),o('x5'),1.4),toward(o('x5'),o('x3'),1.4),toward(o('x5'),o('x4'),1.4),toward(o('x4'),o('x5'),1.4)]),.34,0);
  f.z3.set(poly([o('x3'),o('x5'),o('x4')]),.3,a,{rev:mj((t-6.6)/.8)});f.t2.set(-3.5,24.6,a*ss(6.7,7.1,t));f.t3.set(-6.2,15.3,a*ss(6.95,7.35,t))}
 const A=f.a;A.forEach(x=>x.o.visible=false);const arr=(i,fn,c,t0,t1,{w=.36,dash=0,d=.5}={})=>{const al=win(t,t0,t1,.12,.35)*off;if(al<=0)return;A[i].u.c.value.set(c);A[i].set(fn,w,al,{rev:mj((t-t0)/d),dash,time:t*1.6,head:1.5})};
 const OR='#FF6A00',BL='#1550FF';
 arr(0,seg([-10,27.4],[7.6,27.7],0),BL,.15,2.2,{d:1.2});
 arr(0,seg([-7.3,13.2],[-7,20]),BL,9.9,12.1,{d:.8});arr(1,seg([7.4,12.9],[5.4,20]),BL,10.05,12.25,{d:.8});
 f.gapz.set(win(t,13.35,15.6,.4,.6)*off,t);f.gap.set(11.5,17.4,win(t,13.6,15.5,.3,.5)*off);
 arr(2,seg([-10,27.4],[7.8,27.6],0),BL,13.9,16.5,{d:1.3});
 // read 1
 arr(3,seg([12.3,11.8],[11.6,19.4]),RED,17.15,18.7,{d:.6});f.cutz.set(win(t,17.9,20.0,.35,.5)*off,t);arr(4,seg([21.2,7.2],[6.0,7.5]),LIME,18.15,20.2,{d:.8,w:.42});arr(5,seg(toward(o('o1'),[9,7.4],1.6),[9,8.8]),OR,18.9,20.0,{dash:1.2,d:.5});
 // read 2
 {const a=win(t,24.3,26.9,.3,.5)*off;f.w.forEach((w,i)=>{const u=(t*.55+i/3)%1;w.set(circ(r.o1.x,r.o1.z,1.9+4*u),.2,a*(1-u)*Math.min(1,u*6),{})})}
 // read 3
 arr(3,poly([[.8,14],[7.2,17.2],[8.9,21.8]]),RED,30.1,31.9,{d:.8});f.divez.set(win(t,31,33.3,.35,.5)*off,t);arr(4,seg([4.8,20.3],[1.1,9.2]),LIME,31.4,33.7,{d:.7,w:.42});arr(5,seg(toward(o('o1'),[2.2,12.6],1.6),[3,13.8]),OR,32.3,33.5,{dash:1.2,d:.5});
 // recap: all three on one board
 arr(5,seg([21,7.2],[3.4,7.3]),LIME,36.75,45.2,{w:.46});arr(6,seg(toward(o('o1'),RIM,2.2),[.9,7.4],.1),OR,37.0,45.2,{w:.3,dash:1.2});arr(7,seg([4.7,20.2],[-.6,9.6]),LIME,37.25,45.2,{w:.46});
 const na=(a)=>win(t,a,45.2,.2,.1)*off;f.n[0].set(16.6,10.4,t>35?na(36.95):0);f.n[1].set(14.6,27.6,t>35?na(37.2):0);f.n[2].set(5.4,14.4,t>35?na(37.45):0);
 for(const[id,i]of[['x4',0],['x5',1]])if(t>38.8){const e=r[id],a=win(t,38.9,40.4,.2,.4);f.w[i].set(circ(e.x,e.z,2.7+.2*Math.sin(t*7)),.22,a,{dash:1.1,time:t*.5})}}
// ================= HUD =================
const font=(w,s,i)=>`${i?'italic ':''}${w} ${s}px Barlow`,inter=(w,s)=>`${w} ${s}px Inter`;
const rr=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r)};
const sk=(x,y,w,h,k)=>{ctx.beginPath();ctx.moveTo(x+k,y);ctx.lineTo(x+w+k,y);ctx.lineTo(x+w-k,y+h);ctx.lineTo(x-k,y+h);ctx.closePath()};
const BEATS=[[0,'BEAT THE |2-3 ZONE','2 SCREENS / 3 WAYS TO SCORE',0],[6.0,'READ |ONE DEFENDER','POINT GUARD / ONE READ AT A TIME',0],[9.05,'TWO |SCREENS','BOTH BIGS COME UP / SCREEN THE TOP TWO',1],[13.3,'HIT THE |GAP','DRIBBLE PAST BOTH SCREENS',1],[15.85,'READ 1: |HE STEPS UP','WATCH THE LOW DEFENDER',2],[18.15,'CUT |BEHIND','CORNER CUTS / EASY FINISH',2],[21.5,'READ 2: |HE STAYS','LOW DEFENDER STAYS HOME',3],[24.2,'OPEN |THREE','WIDE OPEN / SHOOT IT',3],[28.25,'READ 3: |MIDDLE OUT','WATCH THE MIDDLE DEFENDER',4],[31.3,'SCREENER |DIVES','FILL THE SPACE HE LEFT',4],[35.1,'SAME PLAY. |3 ANSWERS.','CUT / THREE / DIVE',4],[37.75,'READ THE |DEFENDER','DON\u2019T CALL THE SHOT',4],[40.25,'',' ',4]];
const TABS=[['SETUP'],['SCREENS'],['1  ?','1  CUT',18.6],['2  ?','2  THREE',25.6],['3  ?','3  DIVE',32]];
function header(t){
 const e=1-ss(40.0,40.4,t);if(e<=0)return;const g=ctx.createLinearGradient(0,0,0,565);g.addColorStop(0,'rgba(5,11,44,.96)');g.addColorStop(.74,'rgba(6,14,54,.86)');g.addColorStop(1,'rgba(6,14,54,0)');ctx.globalAlpha=e;ctx.fillStyle=g;ctx.fillRect(0,0,W,565);
 ctx.fillStyle=TEAL;ctx.beginPath();ctx.arc(70,191,9+1.5*Math.sin(t*5),0,7);ctx.fill();ctx.font=inter(800,27);ctx.letterSpacing='6px';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText('COACH JOE GOODE',95,192);ctx.letterSpacing='0px';
 let n=0;for(let i=0;i<BEATS.length;i++)if(t>=BEATS[i][0])n=i;
 for(const i of[n-1,n]){if(i<0||!BEATS[i][1])continue;const[t0,ti,su]=BEATS[i];const o=i===n?0:mj((t-BEATS[n][0])/.34),inn=i===0?1:mj((t-t0-.10)/.5);if(o>=1)continue;
  const[a,b]=ti.split('|');let fs=150;ctx.font=font(900,fs,1);const wd=ctx.measureText(a+b).width;if(wd>930){fs*=930/wd;ctx.font=font(900,fs,1)}
  ctx.save();ctx.beginPath();ctx.rect(0,222,W,150);ctx.clip();const y=302+(1-inn)*150-o*150;ctx.fillStyle='#fff';ctx.fillText(a,62,y);const wa=ctx.measureText(a).width;ctx.fillStyle=LIME;ctx.fillText(b,62+wa,y);ctx.restore();
  ctx.save();ctx.beginPath();ctx.rect(0,374,W,46);ctx.clip();ctx.font=inter(800,26);ctx.letterSpacing='1.5px';let sw=ctx.measureText(su).width;if(sw>950)ctx.font=inter(800,26*950/sw);ctx.fillStyle=TEAL;const in2=i===0?1:mj((t-t0-.2)/.5);ctx.fillText(su,64,397+(1-in2)*46-o*46);ctx.letterSpacing='0px';ctx.restore()}
 // tabs with a sliding highlight
 const tv=ss(.3,.8,t);if(tv>0){ctx.globalAlpha=e*tv;const x0=60,g=10,w=(960-4*g)/5,y=440;let pos=0;{let prev=0;for(let i=1;i<12;i++){const u=mj((t-BEATS[i][0]-.05)/.5);pos+=(BEATS[i][3]-prev)*u;prev=BEATS[i][3]}}
  for(let i=0;i<5;i++){rr(x0+i*(w+g),y,w,58,14);ctx.fillStyle='rgba(14,24,59,.88)';ctx.fill();ctx.strokeStyle='rgba(140,165,235,.35)';ctx.lineWidth=2;ctx.stroke()}
  rr(x0+pos*(w+g),y,w,58,14);ctx.fillStyle=BLUE;ctx.shadowColor='rgba(47,107,224,.9)';ctx.shadowBlur=22;ctx.fill();ctx.shadowBlur=0;rr(x0+pos*(w+g)+28,y+64,w-56,5,3);ctx.fillStyle=LIME;ctx.fill();
  ctx.textAlign='center';ctx.font=inter(800,23);for(let i=0;i<5;i++){ctx.fillStyle=Math.abs(pos-i)<.5?'#fff':'rgba(190,205,245,.72)';const Tb=TABS[i],X=x0+i*(w+g)+w/2;if(!Tb[1])ctx.fillText(Tb[0],X,y+30);else{const u=mj((t-Tb[2])/.4),b=ctx.globalAlpha;ctx.globalAlpha=b*(1-u);if(u<1)ctx.fillText(Tb[0],X,y+30-u*22);ctx.globalAlpha=b*u;if(u>0){if(u>=1&&Math.abs(pos-i)>.5)ctx.fillStyle=LIME;ctx.fillText(Tb[1],X,y+52-u*22)}ctx.globalAlpha=b}}}
 ctx.globalAlpha=1;ctx.textAlign='left'}
// labels pinned to players:  [t0,t1, id|[x,y,z], text, style, rise, dx]
const L=[[.25,1.6,'o5','SCREEN','l',.9],[7.75,9.0,'o1','YOUR POINT GUARD','b',1.9],[9.75,11.3,'o4','SCREENER','l',1],[9.9,11.3,'o5','SCREENER','l',1],[12.2,13.9,'x1','STUCK','r',1],[12.35,13.9,'x2','STUCK','r',1],
 [17.05,18.2,'x4','LOW DEFENDER','r',1],[18.3,19.25,'o3','CUT','l',1],[19.0,19.6,'o1','PASS','o',1],[23.1,24.4,'x4','STAYS HOME','w',1],[24.45,26.0,'o1','WIDE OPEN','l',2.0],[29.85,31.2,'x5','MIDDLE DEFENDER','r',1],[31.45,32.7,'o5','DIVE','l',1],[32.2,32.85,'o1','PASS','o',1],
 [36.9,38.9,[16.6,1,5.4],'CUT','l',.2],[37.15,40.1,[15.2,1,24.4],'THREE','o',.2],[37.4,38.9,[-2.4,1,16.6],'DIVE','l',.2],[39.0,40.1,'x4','READ HIM','r',1],[39.1,40.1,'x5','OR HIM','r',1]];
const SW={o:['#FF9A3D','#1b0d00'],b:['#2F6BE0','#fff'],l:[LIME,NAVY],L:[LIME,NAVY],r:[RED,'#fff'],w:['#fff',NAVY]};
function headOf(r,id){if(id==='hug'){const c=toward(XZ(r,'o2'),RIM,2.9);return[c[0],1,c[1]]}if(Array.isArray(id))return id;const h=S.pl[id].head;return[h.x,h.y+.35,h.z]}
function labels(r,t){for(const[a,b,id,tx,st,up]of L){const v=win(t,a,b,.01,.18)*(1-r.play.k);if(r.play.k>.95)continue;if(t<a||t>b)continue;const k=back((t-a)/.3);const p=S.proj(...headOf(r,id));if(p[2]>1)continue;const big=st==='L'?1.9:1;const fs=42*big;ctx.font=font(900,fs,1);const w=ctx.measureText(tx).width+44*big,h=58*big;let x=clamp(p[0],w/2+22,W-w/2-22),y=p[1]-26-up*26-h/2;y=Math.max(y,552);
  ctx.save();ctx.globalAlpha=v;ctx.translate(x,y+h/2);ctx.scale(k,k);ctx.translate(0,-h/2);ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=16;ctx.shadowOffsetY=5;sk(-w/2,-h/2,w,h,9);ctx.fillStyle=SW[st][0];ctx.fill();if(!big-1){ctx.beginPath();ctx.moveTo(-12,h/2-1);ctx.lineTo(12,h/2-1);ctx.lineTo(0,h/2+15);ctx.fill()}ctx.shadowColor='transparent';ctx.fillStyle=SW[st][1];ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(tx,-2,3*big);ctx.restore()}
 // YOU marker, 2K style
 const yv=Math.max(win(t,6.5,7.6,.3,.2),win(t,14.2,16.8,.3,.3),win(t,22.3,23.1,.2,.2))*(1-r.play.k);if(yv>0){const p=S.proj(...headOf(r,'o1'));const y=p[1]-34+5*Math.sin(t*5);ctx.globalAlpha=yv;ctx.fillStyle=GOLD;ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(p[0]-20,y-20);ctx.lineTo(p[0]+20,y-20);ctx.lineTo(p[0],y+6);ctx.fill();ctx.font=font(900,48,1);ctx.textAlign='center';ctx.fillText('YOU',p[0]-2,y-44);ctx.shadowBlur=0;ctx.globalAlpha=1}
 ctx.textAlign='left'}
// badge popups
const BD=[[2.95,4.6,'LIMITLESS RANGE','eye'],[12.1,14.0,'BRICK WALL','wall'],[19.95,21.25,'LAYUP MIXMASTER','hand'],[26.45,28.1,'DEADEYE','eye'],[33.5,34.95,'PHYSICAL FINISHER','shield']];
function badges(t){for(const[a,b,n,ic]of BD){if(t<a||t>b)continue;const i=mj((t-a)/.45),o=mj((t-b+.35)/.35),x=lerp(-560,54,i)-o*640,y=1276;
  ctx.save();ctx.translate(x,y);ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=24;ctx.font=font(900,46,1);const w=Math.max(300,ctx.measureText(n).width+190);const g=ctx.createLinearGradient(0,0,w,0);g.addColorStop(0,'rgba(58,16,110,.97)');g.addColorStop(1,'rgba(14,16,60,.90)');sk(10,0,w,112,10);ctx.fillStyle=g;ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#C77BFF';ctx.fillRect(4,108,(w-8)*clamp((t-a-.3)/.8,0,1),5);
  const hx=(R,c)=>{ctx.beginPath();for(let q=0;q<6;q++){const A=q*Math.PI/3+Math.PI/6;ctx[q?'lineTo':'moveTo'](74+R*Math.cos(A),56+R*Math.sin(A))}ctx.closePath();ctx.fillStyle=c;ctx.fill()};const pu=1+.05*Math.sin((t-a)*9)*Math.exp(-(t-a)*2);ctx.save();ctx.translate(74,56);ctx.rotate((1-back((t-a-.15)/.5))*1.2);ctx.scale(pu,pu);ctx.translate(-74,-56);const hg=ctx.createLinearGradient(20,0,130,112);hg.addColorStop(0,'#E9B8FF');hg.addColorStop(.5,'#9B3DF0');hg.addColorStop(1,'#4A0E96');hx(64,'#fff');hx(58,hg);hx(44,'#2a0a5e');
  ctx.strokeStyle='#fff';ctx.fillStyle='#fff';ctx.lineWidth=6;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();if(ic==='wall'){for(const[q,z,e]of[[50,38,22],[76,38,22],[50,52,10],[64,52,22],[90,52,8],[50,66,22],[76,66,22]])ctx.rect(q,z,e,9);ctx.fill()}else if(ic==='eye'){ctx.ellipse(74,56,26,15,0,0,7);ctx.stroke();ctx.beginPath();ctx.arc(74,56,7,0,7);ctx.fill()}else if(ic==='hand'){for(let q=0;q<4;q++){ctx.moveTo(61+q*9,58);ctx.lineTo(60+q*9.5,[40,34,34,40][q])}ctx.moveTo(56,66);ctx.lineTo(50,56);ctx.stroke();rr(57,56,36,24,8);ctx.fill()}else if(ic==='lock'){rr(54,52,40,30,6);ctx.fill();ctx.beginPath();ctx.arc(74,52,13,Math.PI,0);ctx.stroke()}else{ctx.moveTo(74,32);ctx.lineTo(97,41);ctx.quadraticCurveTo(97,70,74,82);ctx.quadraticCurveTo(51,70,51,41);ctx.closePath();ctx.stroke()}ctx.restore();
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font=inter(800,21);ctx.letterSpacing='3px';ctx.fillStyle='#D9A6FF';ctx.fillText('HALL OF FAME',156,34);ctx.letterSpacing='0px';ctx.font=font(900,46,1);ctx.fillStyle='#fff';ctx.fillText(n,154,74);ctx.restore()}}
// shot meter on the closeout: smothered
const GRN='#3BFF6B';function meter(r,t){for(const[t0,rel]of[[2.18,2.9],[25.6,26.42]]){const a=win(t,t0,rel+1.15,.12,.3);if(!a)continue;const h=S.pl.o1.head,p=S.proj(h.x,h.y-1.2,h.z);const x=Math.min(p[0]+118,W-170),y=p[1]-40,HH=230,g=t>=rel,pu=g?Math.exp(-(t-rel)*3.5):0;ctx.save();ctx.globalAlpha=a;
 if(g){ctx.shadowColor=GRN;ctx.shadowBlur=20+50*pu}const u=g?.86:.86*Math.pow(clamp((t-t0)/(rel-t0),0,1),1.25);ctx.fillStyle='rgba(5,9,30,.82)';rr(x,y,36,HH,18);ctx.fill();ctx.strokeStyle=g?GRN:'#fff';ctx.lineWidth=4+5*pu;ctx.stroke();ctx.shadowBlur=0;ctx.save();rr(x+4,y+4,28,HH-8,14);ctx.clip();ctx.fillStyle='rgba(59,255,107,.35)';ctx.fillRect(x,y+HH*.10,36,HH*.12);ctx.fillStyle=g?GRN:'#fff';ctx.fillRect(x,y+HH-HH*u,36,HH*u);ctx.restore();
 if(g){const q=back((t-rel)/.26);ctx.translate(clamp(x-330,190,W-190),y-40);ctx.scale(q,q);ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=font(900,76,1);ctx.lineWidth=12;ctx.lineJoin='round';ctx.strokeStyle='rgba(4,7,24,.9)';ctx.strokeText('GREEN!',0,0);ctx.fillStyle=GRN;ctx.fillText('GREEN!',0,0);ctx.font=inter(800,24);ctx.lineWidth=7;ctx.strokeText('EXCELLENT RELEASE',0,50);ctx.fillStyle='#fff';ctx.fillText('EXCELLENT RELEASE',0,50)}ctx.restore()}}
// instant-replay rewind
function rewind(r,t){const k=r.play.k;if(k<.02)return;ctx.save();
 for(let i=0;i<9;i++){const h=18+((i*37)%60),y=((i*211+t*2600*(i%2?1:-1))%H+H)%H,dx=(i%2?1:-1)*k*(10+(i*13)%22);ctx.drawImage(cv,0,y,W,Math.min(h,H-y),dx,y,W,Math.min(h,H-y))}
 ctx.globalAlpha=.16*k;ctx.fillStyle='#3a62ff';ctx.fillRect(0,0,W,H);ctx.globalAlpha=.20*k;ctx.fillStyle='#02041a';for(let y=(t*240)%8;y<H;y+=8)ctx.fillRect(0,y,W,3);
 ctx.globalAlpha=k;ctx.translate(W/2,960);ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=24;ctx.font=font(900,104,1);ctx.textAlign='center';ctx.textBaseline='middle';const w=ctx.measureText('REWIND').width;ctx.fillStyle='#fff';ctx.fillText('REWIND',60,4);ctx.fillStyle=LIME;for(let i=0;i<2;i++){const x=60-w/2-44-i*58-((t*3)%1)*10;ctx.beginPath();ctx.moveTo(x,-36);ctx.lineTo(x-54,0);ctx.lineTo(x,36);ctx.fill()}ctx.restore()}
const DEF=[[2.9,80],[12.3,84],[15.3,88],[20.5,92],[27.6,95],[33.9,97],[39.2,99]];
function bug(t,r){const pl=r.play,mk={H:[12.38,3],1:[14.56,2],2:[15.8,3],3:[15.38,2]}[pl.br],pts=mk&&pl.tau>=mk[0]?mk[1]:0,cu=r.play.cu;const e=mj((t-.2)/.7)*(1-mj((t-40)/.4));if(e<=0)return;const y=1556+(1-e)*160,x=60,h=70;ctx.save();ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=18;rr(x,y,960,h,12);ctx.fillStyle='rgba(6,11,40,.94)';ctx.fill();ctx.shadowBlur=0;ctx.save();rr(x,y,960,h,12);ctx.clip();
 ctx.fillStyle='#1d4fd0';ctx.fillRect(x,y,178,h);ctx.fillStyle='#c41f1a';ctx.fillRect(x+178,y,178,h);ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(x+104,y,74,h);ctx.fillRect(x+282,y,74,h);ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font=font(900,42,1);ctx.fillText('BLU',x+51,y+37);ctx.fillText('RED',x+229,y+37);ctx.font=font(900,50);ctx.fillStyle=pts?LIME:'#fff';ctx.fillText(String(97+pts),x+141,y+38);ctx.fillStyle='#fff';ctx.fillText('99',x+319,y+38);
 const c=Math.max(0,24.9-pl.tau);ctx.font=font(700,40);ctx.fillStyle='#b9c8f5';ctx.fillText('4TH',x+398,y+37);ctx.fillStyle='#fff';ctx.textAlign='left';ctx.font=font(900,46);ctx.fillText(c>=10?'0:'+String(Math.floor(c)).padStart(2,'0'):c.toFixed(1),x+436,y+38);ctx.fillStyle='#FF5A3C';ctx.textAlign='center';ctx.fillText(String(Math.max(1,Math.ceil(24-pl.tau))),x+554,y+38);
 let d=74,pu=0,p0=74;for(const[a,v]of DEF){const u=mj((t-a)/.7);d+=(v-p0)*u;p0=v;if(t>a)pu=Math.max(pu,Math.exp(-(t-a)*3))}ctx.fillStyle='rgba(255,255,255,.14)';ctx.fillRect(x+594,y+14,2,h-28);ctx.textAlign='left';ctx.font=inter(800,20);ctx.letterSpacing='1px';ctx.fillStyle='#b9c8f5';ctx.fillText('PLAY IQ',x+614,y+23);ctx.letterSpacing='0px';rr(x+614,y+40,240,14,7);ctx.fillStyle='rgba(255,255,255,.15)';ctx.fill();const g=ctx.createLinearGradient(x+614,0,x+854,0);g.addColorStop(0,BLUE);g.addColorStop(1,LIME);rr(x+614,y+40,240*clamp((d-60)/39,0,1),14,7);ctx.fillStyle=g;ctx.fill();ctx.translate(x+906,y+37);ctx.scale(1+pu*.25,1+pu*.25);ctx.textAlign='center';ctx.font=font(900,58,1);ctx.fillStyle=pu>.05?LIME:'#fff';ctx.fillText(String(Math.round(d)),0,2);ctx.restore();ctx.restore()}
// captions, word by word
let CH;function mkCap(){CH=[];let c=[];const w=tl.words;w.forEach((q,i)=>{c.push(q);const n=w[i+1];const len=c.reduce((a,b)=>a+b.w.length+1,0);if(!n||n.l!==q.l||/[.?!]$/.test(q.w)&&(len>7||n.s-q.e>.12)||len+n.w.length>27){CH.push(c);c=[]}});CH.forEach((c,i)=>{c.a=c[0].s-.06;c.b=Math.min(c.at(-1).e+.45,CH[i+1]?CH[i+1][0].s-.06:99)})}
function caps(t){const c=CH.find(c=>t>=c.a&&t<c.b);if(!c)return;const y=1452,fs=50;ctx.font=inter(800,fs);const sp=15,ws=c.map(w=>ctx.measureText(w.w).width),tw=ws.reduce((a,b)=>a+b,0)+sp*(c.length-1);const k=lerp(.93,1,mj((t-c.a)/.16)),a=ss(c.a,c.a+.08,t);ctx.save();ctx.globalAlpha=a;ctx.translate(W/2,y);ctx.scale(k,k);rr(-tw/2-34,-48,tw+68,96,22);ctx.fillStyle='rgba(4,7,24,.90)';ctx.fill();ctx.strokeStyle='rgba(150,175,245,.22)';ctx.lineWidth=2;ctx.stroke();let x=-tw/2;ctx.textAlign='left';ctx.textBaseline='middle';
 c.forEach((w,i)=>{const on=t>=w.s-.03,nx=c[i+1],act=on&&(!nx||t<nx.s-.03);ctx.fillStyle=act?LIME:on?'#fff':'rgba(255,255,255,.38)';ctx.fillText(w.w,x,3);x+=ws[i]+sp});ctx.restore()}
function foot(t){ctx.globalAlpha=.9*(1-ss(39.9,40.3,t))*ss(.2,.8,t);ctx.fillStyle='rgba(160,185,250,.35)';ctx.fillRect(60,1650,960,2);ctx.font='600 21px Inter';ctx.letterSpacing='3px';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='rgba(215,226,255,.85)';ctx.fillText('SAVE THIS PLAY / COACH JOE GOODE',60,1676);ctx.letterSpacing='0px';ctx.globalAlpha=1}
function end(t){const a=ss(40.2,40.8,t);if(!a)return;ctx.globalAlpha=a;const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(8,21,63,.95)');g.addColorStop(.42,'rgba(15,36,105,.80)');g.addColorStop(.62,'rgba(24,48,136,.38)');g.addColorStop(1,'rgba(4,7,24,.90)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;
 ctx.textAlign='center';ctx.textBaseline='middle';const ln=(tx,y,fs,t0,col)=>{const u=mj((t-t0)/.55);if(u<=0)return;ctx.save();ctx.beginPath();ctx.rect(0,y-fs*.56,W,fs*1.08);ctx.clip();ctx.font=font(900,fs,1);const w=ctx.measureText(tx).width;if(w>950)ctx.font=font(900,fs*950/w,1);ctx.fillStyle=col;ctx.fillText(tx,W/2-4,y+(1-u)*fs*1.1);ctx.restore()};
 const u0=ss(40.5,41,t);ctx.globalAlpha=u0;ctx.fillStyle=TEAL;ctx.beginPath();ctx.arc(W/2-206,352,9,0,7);ctx.fill();ctx.font=inter(800,30);ctx.letterSpacing='7px';ctx.fillStyle='#fff';ctx.fillText('COACH JOE GOODE',W/2+14,353);ctx.letterSpacing='0px';ctx.globalAlpha=1;
 ln('STARING AT',500,190,40.55,'#fff');ln('A ZONE?',684,232,40.75,LIME);
 const q=back((t-41.5)/.4);if(t>41.5){ctx.save();ctx.translate(W/2,862);ctx.scale(q,q);ctx.font=font(900,74,1);const tx='SEND THIS TO YOUR PG.',w=ctx.measureText(tx).width+80;sk(-w/2,-56,w,112,14);ctx.fillStyle=LIME;ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=30;ctx.fill();ctx.shadowBlur=0;ctx.fillStyle=NAVY;ctx.fillText(tx,-3,5);ctx.restore()}
 ctx.textAlign='left'}
let vig,nav;
export function frame(t){const i=clamp(Math.round(t*60),0,R.length-1),r=R[i];const c=camAt(t);c.clock=Math.max(1,Math.ceil(24-r.play.tau));c.hype=Math.max(win(t,3.0,4.9,.4,.5),win(t,20.3,21.6,.2,.5),win(t,26.9,28.4,.4,.5),win(t,33.6,35.2,.2,.5),win(t,40.6,45.2,.5,.1));floor(r,t);S.draw(r,t,c);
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
