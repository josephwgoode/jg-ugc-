import * as T from 'three';
import {simulate,mj,clamp,lerp,ss,win,P} from './sim.js';
import {build,PACK,RIM} from './scene.js';
const LIME='#BAF160',NAVY='#040718',BLUE='#2F6BE0',TEAL='#79CFC4',RED='#FF4B3A',GOLD='#FFC23D';
const DUR=51.1,W=1080,H=1920;
const back=u=>{u=clamp(u,0,1);const c=1.35;return 1+(c+1)*Math.pow(u-1,3)+c*Math.pow(u-1,2)};
// ================= camera: one continuous shot, no cuts =================
// [start,end, position, target, fov]  overlapping minimum-jerk moves
const CAM=[[0,0,[-10,19,68],[-9.4,3.2,16.5],43],
 [1.5,3.6,[-4.5,11,55],[-3.2,4.2,15],42],
 [3.2,5.8,[1.5,7.8,45],[-.9,4.4,15],42],
 [6.4,10.0,[0,72,62],[0,0,14.6],48.5],
 [11.6,15,[0,77,57],[0,0,14.8],48.5],
 [18.6,21.6,[-6,31,75],[-.4,1.2,17],46],
 [22.8,27.4,[5,24,75],[.2,1.6,18],45],
 [28.4,30.4,[5,13,54],[-2.6,3.2,19],43],
 [33.4,36.0,[16,11.5,54],[7,3.0,22],44],
 [36.2,38.0,[15,9,45],[8.7,3.6,22.3],43],
 [38.5,41.0,[7,20,54],[14.2,2.2,12.8],45],
 [41.8,44.0,[10.5,18,55],[11,2.4,14.5],45],
 [44.2,46.9,[0,74,60],[0,0,14.4],48.5],
 [46.6,51.1,[0,50,72],[0,2,9],46]];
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
function mkFloor(){F={packD:new Rib('#050b2c',140,.55),pack:new Rib(LIME,140,.52),packG:new Rib(LIME,140,0),meas:new Rib('#ffffff',20,.4),rings:{},a:[...Array(6)].map(()=>new Rib('#ffffff',56,.42)),see1:new Rib(LIME,24,.4),see2:new Rib(LIME,24,.4),x1:new Rib(RED,16,.5),x2:new Rib(RED,16,.5),spot:new Rib(LIME,64,.3),half:new Rib(LIME,24,.5),pulse:new Rib(LIME,140,.2)};
 for(const id in P)F.rings[id]=new Rib(P[id].team?RED:'#5B93FF',56,.3);
 const pz=[];for(let i=0;i<=60;i++)pz.push(packArc(i/60));F.zone=new Zone(LIME,pz,.26);
 F.base=new Zone(RED,[[15.5,.1],[24.9,.1],[24.9,9.5],[15.5,9.5]],.62);F.packD.o.renderOrder=1.5;F.packG.o.renderOrder=1.8;F.nb=new FText('NO HELP','#fff',8.2,2.6);F.t16=new FText('16 FT','#fff',6.4,2.9);F.tp=new FText('THE PACK LINE','#fff',11.5,2.3);F.gap=new FText('GAP',LIME,4.2,2)}
const XZ=(r,id)=>[r[id].x,r[id].z];
const toward=(a,b,d)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[a[0]+(b[0]-a[0])*d/L,a[1]+(b[1]-a[1])*d/L]};
function floor(r,t){const f=F;const o=id=>XZ(r,id);
 // pack line
 const pv=win(t,7.75,29.6,.1,.8)*1+win(t,38.9,51.5,.8,.1)+win(t,2.6,7.0,.6,.5)*0;const rev=mj((t-7.75)/1.5),dim=lerp(1,.45,win(t,24,29.4,.8,.5));
 f.packD.set(packArc,1.15,pv*dim*.5,{rev:t>30?1:rev,y:.028});f.pack.set(packArc,.62,pv*dim,{rev:t>30?1:rev});f.packG.set(packArc,1.15,pv*dim*(.55+.2*Math.sin(t*3)),{rev:t>30?1:rev});
 {const u=(t-12.4)/1.1;f.pulse.set(q=>{const[x,z]=packArc(q),k=1+.1*mj(u);return[x*k,5.25+(z-5.25)*k]},.5,t>12.4?(1-clamp(u,0,1))*.8:0)}
 f.zone.set(win(t,17.0,19.4,.7,.6)+win(t,43.2,51.3,1.0,.1),t,t<30?lerp(0,17,mj((t-17)/1)):lerp(0,17,mj((t-43.2)/1.2)));
 f.tp.set(-.2,23.35,win(t,8.2,17.6,.5,.5),0,lerp(.9,1,mj((t-8.2)/.7)));
 const ma=win(t,12.65,17,.3,.5);f.meas.set(u=>[lerp(0,-PACK*.28,u),lerp(5.25,5.25+PACK*.96,u)],.13,ma,{rev:mj((t-12.65)/.8)});f.t16.set(1.7,10.9,ma*ss(13,13.4,t),0);
 // player rings
 const ring={};for(const id in P)ring[id]=.0;
 ring.x2=Math.max(win(t,8.7,45.8,.4,.6),0);
 if(t>14.2&&t<17.1)ring.x1=win(t,14.2,17.2,.3,.4);for(const id of['x2','x3','x4','x5'])ring[id]=Math.max(ring[id],win(t,17.0,19.5,.35,.5),win(t,43.4,47,.5,.4));
 ring.x4=Math.max(ring.x4,win(t,39.4,44,.3,.4));ring.o1=Math.max(win(t,20,23.4,.3,.3),win(t,26.8,33.8,.4,.4),win(t,16.6,17.6,.2,.3));ring.o2=win(t,23.9,38.9,.4,.4);
 for(const id in P){const q=f.rings[id],a=ring[id],p=1+.05*Math.sin(t*5);const mx=(r[id].f[0][0]+r[id].f[1][0])/2,mz=(r[id].f[0][2]+r[id].f[1][2])/2;q.u.c.value.set(id==='x2'?(t>8.7&&t<17.2?GOLD:LIME):P[id].team?(t>14&&t<17.2?'#ffffff':LIME):'#1F5BFF');q.set(circ(lerp(mx,r[id].x,.5),lerp(mz,r[id].z,.5),1.75*p*lerp(1.5,1,clamp(a,0,1))),.2,a*.95,{})}
 // arrows:   [t0,t1,from,to,color,dash,width,curve]
 const A=f.a;A.forEach(x=>x.o.visible=false);const arr=(i,a,b,col,t0,t1,{w=.36,dash=0,k=0,d=.45,g0=1.6,g1=1.6}={})=>{const al=win(t,t0,t1,.12,.35);if(al<=0)return;A[i].u.c.value.set(col);const p=toward(a,b,g0),q=toward(b,a,g1);A[i].set(seg(p,q,k),w,al,{rev:mj((t-t0)/d),dash,time:t*1.6,head:1.5})};
 arr(0,[-8,26.5],[-19.6,15.5],'#FF6A00',.3,1.5,{dash:1.2});arr(1,[-18.6,15.9],[-11.4,20.4],'#1550FF',1.05,2.3,{g0:.5,g1:.2});
 arr(2,[-12.6,19.6],[-7.2,27.2],'#FF6A00',2.15,3.1,{dash:1.2});arr(3,[-6.6,26.6],[-.6,21.0],'#1550FF',2.7,4.2,{g0:.5,g1:.2});
 // free pass vs drive
 arr(0,o('o1'),o('o2'),'#FF6A00',19.9,22.2,{dash:1.3,d:.7});arr(1,o('o1'),[-.5,9],RED,22.35,24.0,{w:.5,d:.55});
 // gap
 arr(2,o('o1'),o('o2'),'#1b2c66',24.2,29.2,{dash:1.0,w:.2,d:.5});
 {const m=[(r.o1.x+r.o2.x)/2,(r.o1.z+r.o2.z)/2];const h=win(t,26.85,28.5,.25,.3);f.half.set(u=>[m[0]+(u-.5)*.8*0,m[1]+(u-.5)*3],.2,h);}
 {const a=win(t,28.0,29.5,.25,.35),e=o('x2');f.see1.set(seg(toward(e,o('o1'),1.6),toward(o('o1'),e,1.6)),.16,a,{rev:mj((t-28)/.45),dash:.8,time:t*2});f.see2.set(seg(toward(e,o('o2'),1.6),toward(o('o2'),e,1.6)),.16,a,{rev:mj((t-28.12)/.45),dash:.8,time:t*2})}
 // wrong spot: hugging
 {const a=win(t,24.9,26.4,.15,.3),c=toward(o('o2'),RIM,2.9),s=1.5*back((t-24.9)/.3);f.x1.set(seg([c[0]-s,c[1]-s],[c[0]+s,c[1]+s]),.34,a);f.x2.set(seg([c[0]+s,c[1]-s],[c[0]-s,c[1]+s]),.34,a)}
 {const a=win(t,26.2,29.4,.25,.4);f.spot.set(circ(r.x2.x,r.x2.z,2.35+.12*Math.sin(t*4)),.17,a*.8,{dash:1.1,time:t*.35});f.gap.set(r.x2.x,r.x2.z+3.3,a)}
 // drive + stunt
 arr(3,[-9.3,25.8],[-2.6,20.8],'#1550FF',29.3,31.9,{g0:1.3,g1:0,d:1.2});arr(4,[2.0,18.6],[-1.3,20.9],LIME,30.2,31.9,{g0:.4,g1:0,w:.4,d:.35});
 // kick + closeout
 arr(0,o('o1'),o('o2'),'#FF6A00',34.1,35.3,{dash:1.2,d:.7});arr(5,[1.0,19.4],[7.0,22.9],LIME,35.35,37.3,{g0:.5,g1:0,w:.4,d:.8});
 // baseline
 f.base.set(win(t,40.1,43.6,.3,.6),t);f.nb.set(0,0,0);arr(4,[20,11.3],[15.2,18.6],LIME,42.5,44.4,{g0:.3,g1:0,w:.42,d:.9});arr(3,[20.6,12.3],[20.9,5.6],RED,40.6,42.3,{g0:.2,g1:0,w:.4,d:.45})
 arr(2,[14.9,19.3],o('o2'),'#FF6A00',44.7,46,{dash:1.2,d:.7});}
// ================= HUD =================
const font=(w,s,i)=>`${i?'italic ':''}${w} ${s}px Barlow`,inter=(w,s)=>`${w} ${s}px Inter`;
const rr=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r)};
const sk=(x,y,w,h,k)=>{ctx.beginPath();ctx.moveTo(x+k,y);ctx.lineTo(x+w+k,y);ctx.lineTo(x+w-k,y+h);ctx.lineTo(x-k,y+h);ctx.closePath()};
const BEATS=[[0,'PASS. DRIVE. |WALL.','PACK LINE DEFENSE / 5 ON 5 / HALF COURT',-1],[7.25,'THE |PACK LINE','TEAM DEFENSE / NOBODY PLAYS ALONE',-1],[12,'ONE OUT. |FOUR IN.','THE LINE IS 16 FEET FROM THE BASKET',0],[19.25,'GIVE UP THE |PASS','A PASS DOESN\u2019T HURT YOU / A DRIVE DOES',0],[23.8,'LIVE IN THE |GAP','HALFWAY TO THE BALL / SEE BOTH',1],[29.2,'STUNT. |STOP HIM.','ONE HARD STEP AT THE DRIVE',2],[34.05,'CLOSE |OUT','SPRINT / CHOP YOUR FEET / HAND UP',3],[39.2,'NO |BASELINE','SEND HIM MIDDLE / THE PACK IS WAITING',4],[44.6,'NEVER THE |PAINT','GIVE UP THE PASS / WALL OFF THE RIM',4],[46.75,'',' ',5]];
const TABS=['THE LINE','THE GAP','STUNT','CLOSE OUT','BASELINE'];
function header(t){
 const e=1-ss(46.5,46.9,t);if(e<=0)return;const g=ctx.createLinearGradient(0,0,0,565);g.addColorStop(0,'rgba(5,11,44,.96)');g.addColorStop(.74,'rgba(6,14,54,.86)');g.addColorStop(1,'rgba(6,14,54,0)');ctx.globalAlpha=e;ctx.fillStyle=g;ctx.fillRect(0,0,W,565);
 ctx.fillStyle=TEAL;ctx.beginPath();ctx.arc(70,191,9+1.5*Math.sin(t*5),0,7);ctx.fill();ctx.font=inter(800,27);ctx.letterSpacing='6px';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText('COACH JOE GOODE',95,192);ctx.letterSpacing='0px';
 let n=0;for(let i=0;i<BEATS.length;i++)if(t>=BEATS[i][0])n=i;
 for(const i of[n-1,n]){if(i<0||!BEATS[i][1])continue;const[t0,ti,su]=BEATS[i];const o=i===n?0:mj((t-BEATS[n][0])/.34),inn=i===0?1:mj((t-t0-.10)/.5);if(o>=1)continue;
  const[a,b]=ti.split('|');let fs=150;ctx.font=font(900,fs,1);const wd=ctx.measureText(a+b).width;if(wd>930){fs*=930/wd;ctx.font=font(900,fs,1)}
  ctx.save();ctx.beginPath();ctx.rect(0,222,W,150);ctx.clip();const y=302+(1-inn)*150-o*150;ctx.fillStyle='#fff';ctx.fillText(a,62,y);const wa=ctx.measureText(a).width;ctx.fillStyle=LIME;ctx.fillText(b,62+wa,y);ctx.restore();
  ctx.save();ctx.beginPath();ctx.rect(0,374,W,46);ctx.clip();ctx.font=inter(800,26);ctx.letterSpacing='1.5px';let sw=ctx.measureText(su).width;if(sw>950)ctx.font=inter(800,26*950/sw);ctx.fillStyle=TEAL;const in2=i===0?1:mj((t-t0-.2)/.5);ctx.fillText(su,64,397+(1-in2)*46-o*46);ctx.letterSpacing='0px';ctx.restore()}
 // tabs with a sliding highlight
 const tv=ss(11.6,12.1,t);if(tv>0){ctx.globalAlpha=e*tv;const x0=60,g=10,w=(960-4*g)/5,y=440;let pos=0;{let prev=0;for(let i=2;i<9;i++){const u=mj((t-BEATS[i][0]-.05)/.5);pos+=(BEATS[i][3]-prev)*u;prev=BEATS[i][3]}}
  for(let i=0;i<5;i++){rr(x0+i*(w+g),y,w,58,14);ctx.fillStyle='rgba(14,24,59,.88)';ctx.fill();ctx.strokeStyle='rgba(140,165,235,.35)';ctx.lineWidth=2;ctx.stroke()}
  rr(x0+pos*(w+g),y,w,58,14);ctx.fillStyle=BLUE;ctx.shadowColor='rgba(47,107,224,.9)';ctx.shadowBlur=22;ctx.fill();ctx.shadowBlur=0;rr(x0+pos*(w+g)+28,y+64,w-56,5,3);ctx.fillStyle=LIME;ctx.fill();
  ctx.textAlign='center';ctx.font=inter(800,23);for(let i=0;i<5;i++){ctx.fillStyle=Math.abs(pos-i)<.5?'#fff':'rgba(190,205,245,.72)';ctx.fillText(TABS[i],x0+i*(w+g)+w/2,y+30)}}
 ctx.globalAlpha=1;ctx.textAlign='left'}
// labels pinned to players:  [t0,t1, id|[x,y,z], text, style, rise, dx]
const L=[[.38,1.15,'o3','PASS','o',1],[1.1,1.85,'o3','DRIVE','b',1],[1.74,2.65,'x1','WALL','l',1.3],[2.25,2.95,'o1','PASS','o',1],[2.9,3.5,'o1','DRIVE','b',1],[3.35,4.6,'x2','WALL','l',1.6],
 [14.3,17.05,'x1','OUTSIDE','w',1],[17.45,19.5,'x3','INSIDE','l',.6],[17.55,19.5,'x5','INSIDE','l',.6],[17.35,19.5,'x2','INSIDE','l',.6],[17.65,19.5,'x4','INSIDE','l',.6],
 [20.0,22.25,'o2','FREE PASS','o',1],[22.45,23.9,[-.5,3.5,12.5],'THIS HURTS','r',.6],[24.0,29.3,'o2','YOUR MAN','b',1],[24.1,29.0,'o1','THE BALL','o',1],[24.95,26.3,'hug','DON\u2019T HUG','r',.3],[26.3,28.2,'x2','IN THE GAP','l',1.1],[28.3,29.45,'x2','SEES BOTH','l',1.1],
 [29.4,30.7,'o1','DRIVES','b',1.1],[30.3,32.0,'x2','ONE HARD STEP','l',1.1],[32.35,33.9,'o1','HAS TO STOP','r',1.1],[33.3,34.25,'x2','THAT\u2019S A STUNT','l',1.1],
 [34.3,35.5,'o2','YOUR MAN','b',1.2],[35.45,36.6,'x2','SPRINT','l',1.1],[36.68,37.4,'x2','CHOP YOUR FEET','l',1.1],[37.46,39.0,'x2','HAND UP','l',2.1],
 [39.4,40.5,'x4','ON THE BALL','l',1.2],[40.6,41.5,'x4','TAKE IT AWAY','r',1.2],[41.55,42.65,'x4','NO HELP DOWN THERE','r',1.2],[42.7,44.4,'o4','MIDDLE','b',1.1],[43.7,44.75,[0,1,12.2],'THE PACK','L',0]];
const SW={o:['#FF9A3D','#1b0d00'],b:['#2F6BE0','#fff'],l:[LIME,NAVY],L:[LIME,NAVY],r:[RED,'#fff'],w:['#fff',NAVY]};
function headOf(r,id){if(id==='hug'){const c=toward(XZ(r,'o2'),RIM,2.9);return[c[0],1,c[1]]}if(Array.isArray(id))return id;const h=S.pl[id].head;return[h.x,h.y+.35,h.z]}
function labels(r,t){for(const[a,b,id,tx,st,up]of L){const v=win(t,a,b,.01,.18);if(t<a||t>b)continue;const k=back((t-a)/.3);const p=S.proj(...headOf(r,id));if(p[2]>1)continue;const big=st==='L'?1.9:1;const fs=42*big;ctx.font=font(900,fs,1);const w=ctx.measureText(tx).width+44*big,h=58*big;let x=clamp(p[0],w/2+22,W-w/2-22),y=p[1]-26-up*26-h/2;y=Math.max(y,552);
  ctx.save();ctx.globalAlpha=v;ctx.translate(x,y+h/2);ctx.scale(k,k);ctx.translate(0,-h/2);ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=16;ctx.shadowOffsetY=5;sk(-w/2,-h/2,w,h,9);ctx.fillStyle=SW[st][0];ctx.fill();if(!big-1){ctx.beginPath();ctx.moveTo(-12,h/2-1);ctx.lineTo(12,h/2-1);ctx.lineTo(0,h/2+15);ctx.fill()}ctx.shadowColor='transparent';ctx.fillStyle=SW[st][1];ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(tx,-2,3*big);ctx.restore()}
 // YOU marker, 2K style
 const yv=Math.max(win(t,8.85,17.2,.3,.3),win(t,19.5,22.3,.3,.2),0);if(yv>0){const p=S.proj(...headOf(r,'x2'));const y=p[1]-34+5*Math.sin(t*5);ctx.globalAlpha=yv;ctx.fillStyle=GOLD;ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(p[0]-20,y-20);ctx.lineTo(p[0]+20,y-20);ctx.lineTo(p[0],y+6);ctx.fill();ctx.font=font(900,48,1);ctx.textAlign='center';ctx.fillText('YOU',p[0]-2,y-44);ctx.shadowBlur=0;ctx.globalAlpha=1}
 ctx.textAlign='left'}
// badge popups
const BD=[[4.95,7.1,'IMMOVABLE ENFORCER','wall'],[28.5,30.6,'OFF-BALL PEST','eye'],[37.5,39.2,'CHALLENGER','hand'],[41.2,43.3,'ON-BALL MENACE','lock'],[45.0,46.7,'PAINT PATROLLER','shield']];
function badges(t){for(const[a,b,n,ic]of BD){if(t<a||t>b)continue;const i=mj((t-a)/.45),o=mj((t-b+.35)/.35),x=lerp(-560,54,i)-o*640,y=1276;
  ctx.save();ctx.translate(x,y);ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=24;ctx.font=font(900,46,1);const w=Math.max(300,ctx.measureText(n).width+190);const g=ctx.createLinearGradient(0,0,w,0);g.addColorStop(0,'rgba(58,16,110,.97)');g.addColorStop(1,'rgba(14,16,60,.90)');sk(10,0,w,112,10);ctx.fillStyle=g;ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#C77BFF';ctx.fillRect(4,108,(w-8)*clamp((t-a-.3)/.8,0,1),5);
  const hx=(R,c)=>{ctx.beginPath();for(let q=0;q<6;q++){const A=q*Math.PI/3+Math.PI/6;ctx[q?'lineTo':'moveTo'](74+R*Math.cos(A),56+R*Math.sin(A))}ctx.closePath();ctx.fillStyle=c;ctx.fill()};const pu=1+.05*Math.sin((t-a)*9)*Math.exp(-(t-a)*2);ctx.save();ctx.translate(74,56);ctx.rotate((1-back((t-a-.15)/.5))*1.2);ctx.scale(pu,pu);ctx.translate(-74,-56);const hg=ctx.createLinearGradient(20,0,130,112);hg.addColorStop(0,'#E9B8FF');hg.addColorStop(.5,'#9B3DF0');hg.addColorStop(1,'#4A0E96');hx(64,'#fff');hx(58,hg);hx(44,'#2a0a5e');
  ctx.strokeStyle='#fff';ctx.fillStyle='#fff';ctx.lineWidth=6;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();if(ic==='wall'){for(const[q,z,e]of[[50,38,22],[76,38,22],[50,52,10],[64,52,22],[90,52,8],[50,66,22],[76,66,22]])ctx.rect(q,z,e,9);ctx.fill()}else if(ic==='eye'){ctx.ellipse(74,56,26,15,0,0,7);ctx.stroke();ctx.beginPath();ctx.arc(74,56,7,0,7);ctx.fill()}else if(ic==='hand'){for(let q=0;q<4;q++){ctx.moveTo(61+q*9,58);ctx.lineTo(60+q*9.5,[40,34,34,40][q])}ctx.moveTo(56,66);ctx.lineTo(50,56);ctx.stroke();rr(57,56,36,24,8);ctx.fill()}else if(ic==='lock'){rr(54,52,40,30,6);ctx.fill();ctx.beginPath();ctx.arc(74,52,13,Math.PI,0);ctx.stroke()}else{ctx.moveTo(74,32);ctx.lineTo(97,41);ctx.quadraticCurveTo(97,70,74,82);ctx.quadraticCurveTo(51,70,51,41);ctx.closePath();ctx.stroke()}ctx.restore();
  ctx.textAlign='left';ctx.textBaseline='middle';ctx.font=inter(800,21);ctx.letterSpacing='3px';ctx.fillStyle='#D9A6FF';ctx.fillText('HALL OF FAME',156,34);ctx.letterSpacing='0px';ctx.font=font(900,46,1);ctx.fillStyle='#fff';ctx.fillText(n,154,74);ctx.restore()}}
// shot meter on the closeout: smothered
function meter(r,t){const a=win(t,37.3,39.1,.15,.25);if(!a)return;const h=S.pl.o2.head,p=S.proj(h.x,h.y-1,h.z);const x=Math.min(p[0]+120,W-190),y=p[1]-20,HH=210;ctx.globalAlpha=a;const u=mj((t-37.45)/.75)*.52;ctx.fillStyle='rgba(5,9,30,.82)';rr(x,y,34,HH,17);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.stroke();ctx.fillStyle='rgba(120,130,160,.55)';ctx.fillRect(x+2,y+34,30,16);ctx.save();rr(x+4,y+4,26,HH-8,13);ctx.clip();ctx.fillStyle=RED;ctx.fillRect(x,y+HH-HH*u,34,HH*u);ctx.restore();
 const q=back((t-38.05)/.28);if(t>38.05){ctx.save();ctx.translate(Math.min(x,W-210)+20,y+HH+44);ctx.scale(q,q);ctx.textAlign='center';ctx.font=font(900,48,1);ctx.lineWidth=10;ctx.strokeStyle='rgba(4,7,24,.9)';ctx.strokeText('SMOTHERED',0,0);ctx.fillStyle=RED;ctx.fillText('SMOTHERED',0,0);ctx.restore()}ctx.globalAlpha=1}
const DEF=[[3.4,80],[13.9,84],[19.6,87],[26.6,90],[31,93],[37.5,95],[43.8,97],[45.9,99]];
function bug(t){const e=mj((t-.2)/.7)*(1-mj((t-46.5)/.4));if(e<=0)return;const y=1556+(1-e)*160,x=60,h=70;ctx.save();ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=18;rr(x,y,960,h,12);ctx.fillStyle='rgba(6,11,40,.94)';ctx.fill();ctx.shadowBlur=0;ctx.save();rr(x,y,960,h,12);ctx.clip();
 ctx.fillStyle='#1d4fd0';ctx.fillRect(x,y,178,h);ctx.fillStyle='#c41f1a';ctx.fillRect(x+178,y,178,h);ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(x+104,y,74,h);ctx.fillRect(x+282,y,74,h);ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font=font(900,42,1);ctx.fillText('BLU',x+51,y+37);ctx.fillText('RED',x+229,y+37);ctx.font=font(900,50);ctx.fillText('98',x+141,y+38);ctx.fillText('99',x+319,y+38);
 const c=Math.max(0,DUR-t);ctx.font=font(700,40);ctx.fillStyle='#b9c8f5';ctx.fillText('4TH',x+398,y+37);ctx.fillStyle='#fff';ctx.textAlign='left';ctx.font=font(900,46);ctx.fillText(c>=10?'0:'+String(Math.floor(c)).padStart(2,'0'):c.toFixed(1),x+436,y+38);ctx.fillStyle='#FF5A3C';ctx.textAlign='center';ctx.fillText(String(Math.ceil(24-t%24)),x+554,y+38);
 let d=74,pu=0,p0=74;for(const[a,v]of DEF){const u=mj((t-a)/.7);d+=(v-p0)*u;p0=v;if(t>a)pu=Math.max(pu,Math.exp(-(t-a)*3))}ctx.fillStyle='rgba(255,255,255,.14)';ctx.fillRect(x+594,y+14,2,h-28);ctx.textAlign='left';ctx.font=inter(800,20);ctx.letterSpacing='1px';ctx.fillStyle='#b9c8f5';ctx.fillText('TEAM DEF',x+614,y+23);ctx.letterSpacing='0px';rr(x+614,y+40,240,14,7);ctx.fillStyle='rgba(255,255,255,.15)';ctx.fill();const g=ctx.createLinearGradient(x+614,0,x+854,0);g.addColorStop(0,BLUE);g.addColorStop(1,LIME);rr(x+614,y+40,240*clamp((d-60)/39,0,1),14,7);ctx.fillStyle=g;ctx.fill();ctx.translate(x+906,y+37);ctx.scale(1+pu*.25,1+pu*.25);ctx.textAlign='center';ctx.font=font(900,58,1);ctx.fillStyle=pu>.05?LIME:'#fff';ctx.fillText(String(Math.round(d)),0,2);ctx.restore();ctx.restore()}
// captions, word by word
let CH;function mkCap(){CH=[];let c=[];const w=tl.words;w.forEach((q,i)=>{c.push(q);const n=w[i+1];const len=c.reduce((a,b)=>a+b.w.length+1,0);if(!n||n.l!==q.l||/[.?!]$/.test(q.w)&&(len>7||n.s-q.e>.35)||len+n.w.length>23){CH.push(c);c=[]}});CH.forEach((c,i)=>{c.a=c[0].s-.06;c.b=Math.min(c.at(-1).e+.45,CH[i+1]?CH[i+1][0].s-.06:99)})}
function caps(t){const c=CH.find(c=>t>=c.a&&t<c.b);if(!c)return;const y=1452,fs=50;ctx.font=inter(800,fs);const sp=15,ws=c.map(w=>ctx.measureText(w.w).width),tw=ws.reduce((a,b)=>a+b,0)+sp*(c.length-1);const k=lerp(.93,1,mj((t-c.a)/.16)),a=ss(c.a,c.a+.08,t);ctx.save();ctx.globalAlpha=a;ctx.translate(W/2,y);ctx.scale(k,k);rr(-tw/2-34,-48,tw+68,96,22);ctx.fillStyle='rgba(4,7,24,.90)';ctx.fill();ctx.strokeStyle='rgba(150,175,245,.22)';ctx.lineWidth=2;ctx.stroke();let x=-tw/2;ctx.textAlign='left';ctx.textBaseline='middle';
 c.forEach((w,i)=>{const on=t>=w.s-.03,nx=c[i+1],act=on&&(!nx||t<nx.s-.03);ctx.fillStyle=act?LIME:on?'#fff':'rgba(255,255,255,.38)';ctx.fillText(w.w,x,3);x+=ws[i]+sp});ctx.restore()}
function foot(t){ctx.globalAlpha=.9*(1-ss(46.4,46.8,t))*ss(.2,.8,t);ctx.fillStyle='rgba(160,185,250,.35)';ctx.fillRect(60,1650,960,2);ctx.font='600 21px Inter';ctx.letterSpacing='3px';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='rgba(215,226,255,.85)';ctx.fillText('SAVE THIS PLAY / COACH JOE GOODE',60,1676);ctx.letterSpacing='0px';ctx.globalAlpha=1}
function end(t){const a=ss(46.7,47.3,t);if(!a)return;ctx.globalAlpha=a;const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(8,21,63,.95)');g.addColorStop(.42,'rgba(15,36,105,.80)');g.addColorStop(.62,'rgba(24,48,136,.38)');g.addColorStop(1,'rgba(4,7,24,.90)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.globalAlpha=1;
 ctx.textAlign='center';ctx.textBaseline='middle';const ln=(tx,y,fs,t0,col)=>{const u=mj((t-t0)/.55);if(u<=0)return;ctx.save();ctx.beginPath();ctx.rect(0,y-fs*.56,W,fs*1.08);ctx.clip();ctx.font=font(900,fs,1);const w=ctx.measureText(tx).width;if(w>950)ctx.font=font(900,fs*950/w,1);ctx.fillStyle=col;ctx.fillText(tx,W/2-4,y+(1-u)*fs*1.1);ctx.restore()};
 const u0=ss(47,47.5,t);ctx.globalAlpha=u0;ctx.fillStyle=TEAL;ctx.beginPath();ctx.arc(W/2-206,352,9,0,7);ctx.fill();ctx.font=inter(800,30);ctx.letterSpacing='7px';ctx.fillStyle='#fff';ctx.fillText('COACH JOE GOODE',W/2+14,353);ctx.letterSpacing='0px';ctx.globalAlpha=1;
 ln('STILL HUGGING',500,178,47.05,'#fff');ln('HIS MAN?',676,212,47.25,LIME);
 const q=back((t-48.0)/.4);if(t>48){ctx.save();ctx.translate(W/2,846);ctx.scale(q,q);ctx.font=font(900,74,1);const tx='SEND HIM THIS PLAY.',w=ctx.measureText(tx).width+80;sk(-w/2,-56,w,112,14);ctx.fillStyle=LIME;ctx.shadowColor='rgba(0,0,0,.5)';ctx.shadowBlur=30;ctx.fill();ctx.shadowBlur=0;ctx.fillStyle=NAVY;ctx.fillText(tx,-3,5);ctx.restore()}
 ctx.textAlign='left'}
let vig,nav;
export function frame(t){const i=clamp(Math.round(t*60),0,R.length-1),r=R[i];const c=camAt(t);c.clock=Math.ceil(24-t%24);c.hype=Math.max(win(t,3.3,7.2,.4,1.2),win(t,37.6,39.4,.3,.8),win(t,45.6,51.1,.5,.1));floor(r,t);S.draw(r,t,c);
 ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.drawImage(S.gl.domElement,0,0);
 // bloom
 bl2.globalCompositeOperation='source-over';bl2.filter='brightness(.72) contrast(2.3) blur(5px)';bl2.drawImage(S.gl.domElement,0,0,270,480);bl2.filter='none';ctx.globalCompositeOperation='screen';ctx.globalAlpha=.24;ctx.imageSmoothingQuality='medium';ctx.drawImage(bl,0,0,W,H);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
 ctx.fillStyle=vig;ctx.fillRect(0,0,W,H);ctx.fillStyle=nav;ctx.fillRect(0,1300,W,620);
 labels(r,t);meter(r,t);header(t);badges(t);bug(t);foot(t);end(t);caps(t);
 const fi=1-ss(0,.12,t);if(0&&fi){ctx.fillStyle=`rgba(4,7,24,${fi})`;ctx.fillRect(0,0,W,H)}}
export async function init(){for(const f of['italic 900','italic 800','900','700'])await document.fonts.load(f+' 40px Barlow');for(const w of[600,800])await document.fonts.load(w+' 30px Inter');
 S=await build(W,H);R=simulate(DUR);tl=await(await fetch('/assets/timeline.json')).json();mkCap();mkFloor();cv=document.createElement('canvas');cv.width=W;cv.height=H;ctx=cv.getContext('2d',{willReadFrequently:true});document.body.append(cv);bl=document.createElement('canvas');bl.width=270;bl.height=480;bl2=bl.getContext('2d');
 vig=ctx.createRadialGradient(W/2,H*.5,H*.28,W/2,H*.5,H*.66);vig.addColorStop(0,'rgba(2,4,18,0)');vig.addColorStop(1,'rgba(2,4,18,.62)');nav=ctx.createLinearGradient(0,1300,0,1920);nav.addColorStop(0,'rgba(5,10,40,0)');nav.addColorStop(.5,'rgba(5,10,40,.72)');nav.addColorStop(1,'rgba(4,7,24,.97)');
 window.R=R;window.S=S;window.ready=1}
window.frame_=frame;
window.grab=async(t,sc=1,q=.95)=>{frame(t);let c=cv;if(sc!==1){c=document.createElement('canvas');c.width=W*sc;c.height=H*sc;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(cv,0,0,c.width,c.height)}const b=await new Promise(r=>c.toBlob(r,'image/jpeg',q));const a=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<a.length;i+=32768)s+=String.fromCharCode.apply(null,a.subarray(i,i+32768));return btoa(s)};
init().catch(e=>console.log('INIT',e.stack));
