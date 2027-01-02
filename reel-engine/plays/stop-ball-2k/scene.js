import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {P,clamp,lerp,ss} from './sim.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const rng=(s=>()=>((s=Math.imul(s^s>>>15,2246822519)+0x9e3779b9|0)>>>0)/4294967296)(77);
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
// ---------- court ----------
export const PACK=16,RIM=[0,5.25];
function courtTex(){const X0=-34,Z0=-10,W=68,H=114,k=56,c=cv(W*k,H*k),g=c.getContext('2d');
 g.scale(k,k);g.translate(-X0,-Z0);
 // maple planks
 for(let x=-25;x<25;x+=.25){let z=-1-rng()*6;while(z<96){const l=3+rng()*6,v=rng();const L=62+v*9,S=46+rng()*8;g.fillStyle=`hsl(${34+rng()*4} ${S}% ${L}%)`;g.fillRect(x,z,.26,l);
   g.globalAlpha=.10;g.strokeStyle='#7a4a1c';g.lineWidth=.012;for(let q=0;q<2;q++){const gx=x+rng()*.25;g.beginPath();g.moveTo(gx,z);g.lineTo(gx+(rng()-.5)*.06,z+l);g.stroke()}g.globalAlpha=.28;g.fillStyle='#8a5a28';g.fillRect(x,z,.26,.02);g.fillRect(x,z,.012,l);g.globalAlpha=1;z+=l}}
 // aprons
 g.fillStyle='#071235';g.fillRect(X0,Z0,W,10);g.fillRect(X0,0,9,H);g.fillRect(25,0,9,H);g.fillRect(X0,94,W,12);
 const ln=(...p)=>{g.beginPath();g.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.stroke()};
 for(const E of[0,1]){g.save();if(E){g.translate(0,94);g.scale(1,-1)}
 // paint
 const pg=g.createLinearGradient(0,0,0,19);pg.addColorStop(0,'#1a3fae');pg.addColorStop(1,'#2450c8');g.fillStyle=pg;g.globalAlpha=.94;g.fillRect(-6,0,12,19);g.globalAlpha=1;
 g.strokeStyle='#fff';g.lineWidth=.17;
 g.strokeRect(-6,0,12,19);
 g.beginPath();g.arc(0,19,6,0,Math.PI);g.stroke();g.setLineDash([1.1,1.0]);g.beginPath();g.arc(0,19,6,Math.PI,2*Math.PI);g.stroke();g.setLineDash([]);
 g.beginPath();g.arc(0,5.25,4,0,Math.PI);g.stroke();
 const r3=22.15,cx=21.65,cz=5.25+Math.sqrt(r3*r3-cx*cx);ln(-cx,0,-cx,cz);ln(cx,0,cx,cz);g.beginPath();g.arc(0,5.25,r3,Math.atan2(cz-5.25,cx),Math.PI-Math.atan2(cz-5.25,cx));g.stroke();
 for(const s of[-1,1])for(const z of[7,8,11,14]){ln(s*6,z,s*6.7,z)}
 g.restore()}
 g.strokeStyle='#fff';g.lineWidth=.17;g.strokeRect(-25,0,50,94);
 ln(-25,47,25,47);g.fillStyle='#1a3fae';g.beginPath();g.arc(0,47,6,0,7);g.fill();g.stroke();
 g.save();g.translate(0,47);g.fillStyle='#BAF160';g.font='italic 900 5px Barlow';g.textAlign='center';g.textBaseline='middle';g.fillText('CJG',0,.3);g.restore();
 // ---- BASELINE WORDING
 for(const Z of[-4.35,98.5]){g.save();g.translate(0,Z);g.scale(1,1.62);g.font='italic 900 4.35px Barlow';g.textBaseline='middle';g.letterSpacing='0.28px';
 const a='COACH ',b='JOE GOODE',wa=g.measureText(a).width,wb=g.measureText(b).width;g.textAlign='left';g.fillStyle='#fff';g.fillText(a,-(wa+wb)/2,.2);g.fillStyle='#BAF160';g.fillText(b,-(wa+wb)/2+wa,.2);g.restore()}
 g.letterSpacing='0px';
 for(const s of[-1,1])for(let i=0;i<3;i++){g.fillStyle=['#BAF160','#2F6BE0','#fff'][i];g.beginPath();const x=s*(18.6+i*1.5)-.5;g.moveTo(x,-2.9);g.lineTo(x+1,-2.9);g.lineTo(x+2,-6.1);g.lineTo(x+1,-6.1);g.fill()}
 for(const s of[-1,1])for(const Z of[24,70]){g.save();g.translate(s*29.5,Z);g.rotate(s*-Math.PI/2);g.font='italic 900 4.6px Barlow';g.letterSpacing='.5px';g.textAlign='center';g.textBaseline='middle';g.fillStyle='rgba(255,255,255,.92)';g.fillText('COACH JOE GOODE',0,.2);g.restore()}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.generateMipmaps=true;return{t,X0,Z0,W,H}}
// ---------- jerseys: swap team colour inside the texture, vary skin ----------
function recolor(img,mdl,team,skin,max=2048){const sz=Math.min(img.width,max),c=cv(sz,sz),g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';g.drawImage(img,0,0,sz,sz);const d=g.getImageData(0,0,c.width,c.height),p=d.data;
 const tgt=Array.isArray(team)?team:team?[.80,.07,.06]:[.07,.23,.80];
 for(let i=0;i<p.length;i+=4){const r=p[i]/255,G=p[i+1]/255,b=p[i+2]/255,mx=Math.max(r,G,b),mn=Math.min(r,G,b),s=mx?(mx-mn)/mx:0;let m=0;
  if(mdl==='a'){m=clamp((b-Math.max(r,G*1.02))*5,0,1)*clamp((s-.25)*4,0,1)}
  else{const o=(G-b);m=clamp((s-.52)*9,0,1)*clamp((.13-Math.abs(o))*16,0,1)*clamp((r-.10)*14,0,1)}
  if(m>0){const shade=mx/(mdl==='a'?.60:.72);for(let j=0;j<3;j++)p[i+j]=255*lerp([r,G,b][j],clamp(tgt[j]*shade+(1-s)*.22*mx,0,1),m)}
  const sk=(1-m)*clamp((r-b)*9-.3,0,1)*clamp((.9-mx)*6,0,1)*clamp((s-.2)*5,0,1)*clamp((mx-.12)*8,0,1);
  if(sk>0&&skin!==1)for(let j=0;j<3;j++){const e=skin>1?[1,.93,.88][j]:[1,.95,.9][j];p[i+j]=clamp(p[i+j]*lerp(1,skin*(skin>1?Math.pow(e,(skin-1)*.5):e),sk),0,255)}}
 g.putImageData(d,0,0);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.anisotropy=4;return t}
function numTex(n,team){const c=cv(200,256),g=c.getContext('2d');g.font='900 290px Barlow';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.strokeStyle=team?'#3a0605':'#071235';g.lineWidth=20;g.strokeText(n,100,142);g.fillStyle='#fff';g.fillText(n,100,142);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
// ---------- player rig ----------
const CH={LeftArm:'LeftForeArm',LeftForeArm:'LeftHand',LeftHand:'LeftHand_End',RightArm:'RightForeArm',RightForeArm:'RightHand',RightHand:'RightHand_End',LeftUpLeg:'LeftLeg',LeftLeg:'LeftFoot',RightUpLeg:'RightLeg',RightLeg:'RightFoot'};
const basis=(d,p)=>{const x=d.clone().normalize(),z=p.clone().addScaledVector(x,-p.dot(x)).normalize(),y=z.clone().cross(x);return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z))};
const qa=(ax,a)=>new T.Quaternion().setFromAxisAngle(ax,a);const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
export class Player{
 constructor(id,gltf,mats,plain){const p=P[id];this.p=p;this.id=id;this.S=3.28*p.h;this.root=clone(gltf.scene);this.root.scale.setScalar(this.S);this.b={};this.B={};this.pos={};this.par={};
  this.root.traverse(o=>{if(o.isBone)this.b[o.name]=o;if(o.isSkinnedMesh){this.mesh=o;o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;o.material=mats.body}});
  const s=this.root.scale.x;this.root.updateMatrixWorld(true);
  for(const n in this.b){const o=this.b[n];this.B[n]=o.getWorldQuaternion(new T.Quaternion());this.pos[n]=o.getWorldPosition(V()).divideScalar(s);this.par[n]=this.b[o.parent.name]?o.parent.name:null}
  this.order=[];const walk=o=>{if(o.isBone)this.order.push(o.name);o.children.forEach(walk)};walk(this.root);
  this.arm=this.b.Hips.parent;this.armQ=this.arm.getWorldQuaternion(new T.Quaternion()).invert();this.armM=this.arm.matrixWorld.clone().premultiply(new T.Matrix4().makeScale(1/s,1/s,1/s)).invert();
  this.bind={};for(const n in CH){const d=this.pos[CH[n]].clone().sub(this.pos[n]);this.bind[n]=basis(d,/Leg/.test(n)?Z:V(0,0,-1)).invert();this.bind[n].len=d.length()}
  window.LT&&LT(id);if(!plain){this.decal(mats.num,1);this.decal(mats.num,-1)}}
 // jersey number: shrink-wrapped patch that borrows the jersey's own skin weights, so it bends with the body
 decal(mat,side){const g0=this.mesh.geometry,A0=g0.attributes.position,ix=g0.index,near=[];for(let i=0;i<ix.count;i+=3){const a=ix.getX(i),y=A0.getY(a);if(y>1.0&&y<1.65&&Math.abs(A0.getX(a))<.26&&A0.getZ(a)*side>-.03)near.push(a,ix.getX(i+1),ix.getX(i+2))}const gs=new T.BufferGeometry();gs.setAttribute('position',A0);gs.setIndex(near);const m=new T.Mesh(gs,new T.MeshBasicMaterial({side:T.DoubleSide}));m.updateMatrixWorld();const rc=new T.Raycaster(),N=22,w=side>0?.135:.185,h=w*1.28,cy=side>0?1.315:1.36,cx=(this.pos.Spine01.x+this.pos.Spine.x)/2;const pos=[],uv=[],si=[],sw=[],nr=[],idx=[];const A=g0.attributes;
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const u=i/N,v=j/N,x=cx+(u-.5)*w*side,y=cy+(v-.5)*h;rc.set(V(x,y,side*1),V(0,0,-side));const H=rc.intersectObject(m)[0];if(!H){return}
   const n=H.face.normal;pos.push(H.point.x+n.x*.006,H.point.y+n.y*.006,H.point.z+n.z*.006+side*.004);nr.push(n.x,n.y,n.z);uv.push(u,v);const acc={},bc=T.Triangle.getBarycoord(H.point,V().fromBufferAttribute(A.position,H.face.a),V().fromBufferAttribute(A.position,H.face.b),V().fromBufferAttribute(A.position,H.face.c),V())??V(1,0,0);[H.face.a,H.face.b,H.face.c].forEach((k,e)=>{const w=bc.getComponent(e);for(let q=0;q<4;q++){const id=A.skinIndex.getComponent(k,q);acc[id]=(acc[id]||0)+w*A.skinWeight.getComponent(k,q)}});
   const top=Object.entries(acc).sort((a,b)=>b[1]-a[1]).slice(0,4);while(top.length<4)top.push([0,0]);const sm=top.reduce((a,b)=>a+b[1],0)||1;for(const[a,b]of top){si.push(+a);sw.push(b/sm)}}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*(N+1)+i;idx.push(a,a+1,a+N+2,a,a+N+2,a+N+1)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nr,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(sw,4));g.setIndex(idx);
  const d=new T.SkinnedMesh(g,mat);d.frustumCulled=false;d.bind(this.mesh.skeleton,this.mesh.bindMatrix);d.renderOrder=1;this.mesh.parent.add(d)}
 pose(r,ball,t){const S=this.S,R={},W={},off=(n,p)=>this.pos[n].clone().sub(this.pos[p]);
  const yq=qa(Y,r.yaw),fw=V(0,0,1).applyQuaternion(yq),lf=V(1,0,0).applyQuaternion(yq);
  const pitch=r.ln+r.la,roll=-r.lr;const br=.012*Math.sin(t*2.2+this.p.n);
  const mid=(r.f[0][0]+r.f[1][0])/2,miz=(r.f[0][2]+r.f[1][2])/2;
  const back=(.9-r.c)*1.9;   // sit the hips back in a stance
  const hips=V(lerp(r.x,mid,.35),r.hy,lerp(r.z,miz,.35)).addScaledVector(fw,-back).divideScalar(S);
  // pelvis twist follows the stride, chest counters it
  const lead=(r.f[0][0]-r.f[1][0])*fw.x+(r.f[0][2]-r.f[1][2])*fw.z,tw=clamp(-lead*.085,-.3,.3)*clamp(r.sp/6,.25,1);
  const body=(y,p,ro)=>qa(Y,r.yaw+y).multiply(qa(X,p)).multiply(qa(Z,ro));
  R.Hips=body(tw,pitch*.62,roll*.6);R.Spine02=body(tw*.5,pitch*.8+br,roll*.8);R.Spine01=body(0,pitch*.95+br,roll);R.Spine=body(-tw*.7,pitch*1.05+br,roll);
  W.Hips=hips;for(const[c,p]of[['Spine02','Hips'],['Spine01','Spine02'],['Spine','Spine01'],['neck','Spine'],['LeftShoulder','Spine'],['RightShoulder','Spine']])W[c]=off(c,p).applyQuaternion(R[p]).add(W[p]);
  // eyes on the ball
  const bl=V(...ball).divideScalar(S),hd=W.neck.clone().addScaledVector(Y,.1),to=bl.clone().sub(hd);let hy=Math.atan2(to.x,to.z)-r.yaw;while(hy>Math.PI)hy-=2*Math.PI;while(hy<-Math.PI)hy+=2*Math.PI;
  const own=r.wh>.5||r.wd>.5;if(own)hy=0;hy=clamp(hy,-1.25,1.25);const hp=own?.05:clamp(-Math.atan2(to.y,Math.hypot(to.x,to.z))*.8,-.35,.45);
  this.hy=this.hy??hy;
  R.neck=body(hy*.45,lerp(pitch,hp,.5),roll*.5);W.Head=off('Head','neck').applyQuaternion(R.neck).add(W.neck);R.Head=body(hy*.9,hp,0);
  // ---- arms
  const chest=W.Spine.clone();
  for(const[side,s,h]of[['Left',1,r.hl],['Right',-1,r.hr]]){const sh=side+'Shoulder',ar=side+'Arm',fa=side+'ForeArm',ha=side+'Hand';
   let tg=chest.clone().addScaledVector(lf,s*h[0]/S).addScaledVector(Y,h[1]/S).addScaledVector(fw,h[2]/S);
   let palm=null,pw=0;const up=clamp((h[1]-.2)/1.5,0,1);
   if(r.wh>.01){const q=bl.clone().addScaledVector(lf,s*.36/S).addScaledVector(fw,-.12/S).addScaledVector(Y,-.02/S);tg.lerp(q,r.wh);palm=bl.clone().sub(q);pw=r.wh}
   if(r.wd>.01&&s<0){const q=V(bl.x,Math.max(bl.y+.42/S,2.35/S),bl.z).addScaledVector(fw,-.28/S);tg.lerp(q,r.wd);palm=V(0,-1,0);pw=Math.max(pw,r.wd)}
   if(r.wd>.01&&s>0){const q=chest.clone().addScaledVector(lf,.75/S).addScaledVector(Y,-.55/S).addScaledVector(fw,1.35/S);tg.lerp(q,r.wd*.9)}
   const raise=s*(up*.42);R[sh]=R.Spine.clone().multiply(qa(Z,raise));W[ar]=off(ar,sh).applyQuaternion(R[sh]).add(W[sh]);
   const a=this.bind[ar].len,b=this.bind[fa].len;const d=tg.clone().sub(W[ar]),D=Math.max(.12,d.length()),mx=a+b,s0=mx*.9,L=D<s0?D:s0+(mx*.985-s0)*(1-Math.exp(-(D-s0)/(mx*.985-s0)));d.normalize();
   const pole=lf.clone().multiplyScalar(s*lerp(.55,1,up)).addScaledVector(Y,lerp(-.9,-.15,up)).addScaledVector(fw,lerp(-.35,.1,up)).normalize();
   const ca=clamp((a*a+L*L-b*b)/(2*a*L),-1,1),sa=Math.sqrt(1-ca*ca),pp=pole.addScaledVector(d,-pole.dot(d)).normalize();
   const el=W[ar].clone().addScaledVector(d,a*ca).addScaledVector(pp,a*sa),wr=W[ar].clone().addScaledVector(d,L);
   const d1=el.clone().sub(W[ar]),d2=wr.clone().sub(el);R[ar]=basis(d1,pp).multiply(this.bind[ar]);W[fa]=el;
   let p2=pp.clone();if(palm){const n=d2.clone().normalize(),q=palm.clone().normalize().cross(n).multiplyScalar(s);if(q.lengthSq()>.02)p2.lerp(q.normalize(),pw*.8)}
   else if(h[1]>-.3&&this.p.team){p2.lerp(lf.clone().multiplyScalar(s).add(Y.clone().multiplyScalar(-.2)),.5)}
   R[fa]=basis(d2,pp.clone().lerp(p2,.5)).multiply(this.bind[fa]);W[ha]=wr;
   const hd2=d2.clone().normalize().lerp(pw>.1?(s<0&&r.wd>.5?fw.clone().addScaledVector(Y,-.15):fw.clone().addScaledVector(Y,.35)):Y.clone().multiplyScalar(up?1:.25),pw>.1?pw*.45:.25).normalize();
   R[ha]=basis(hd2,p2).multiply(this.bind[ha])}
  // ---- legs: two-bone IK onto planted shoes
  for(const[side,s,f]of[['Left',1,r.f[0]],['Right',-1,r.f[1]]]){const ul=side+'UpLeg',ll=side+'Leg',ft=side+'Foot',tb=side+'ToeBase';
   W[ul]=off(ul,'Hips').applyQuaternion(R.Hips).add(W.Hips);const fyq=qa(Y,f[3]-s*.17),fq=fyq.clone().multiply(qa(X,f[4]));
   const ank=V(f[0],f[1],f[2]).divideScalar(S);ank.y+=this.pos[ft].y-.004;
   // roll over the toe when the heel lifts
   const toe=off(tb,ft);ank.add(toe.clone().applyQuaternion(fyq)).sub(toe.clone().applyQuaternion(fq));
   const a=this.bind[ul].len,b=this.bind[ll].len,d=ank.clone().sub(W[ul]),D=d.length(),mx=a+b,s0=mx*.93,L=D<s0?D:s0+(mx*.995-s0)*(1-Math.exp(-(D-s0)/(mx*.995-s0)));d.normalize();
   const ff=V(0,0,1).applyQuaternion(fyq),pole=ff.multiplyScalar(.7).addScaledVector(fw,.5).addScaledVector(lf,s*.22);pole.addScaledVector(d,-pole.dot(d)).normalize();
   const ca=clamp((a*a+L*L-b*b)/(2*a*L),-1,1),sa=Math.sqrt(1-ca*ca),kn=W[ul].clone().addScaledVector(d,a*ca).addScaledVector(pole,a*sa),an=W[ul].clone().addScaledVector(d,L);
   R[ul]=basis(kn.clone().sub(W[ul]),pole).multiply(this.bind[ul]);R[ll]=basis(an.clone().sub(kn),pole).multiply(this.bind[ll]);W[ll]=kn;W[ft]=an;R[ft]=fq;R[tb]=fyq.clone().multiply(qa(X,f[4]*.3))}
  const Q={};for(const n of this.order){const pr=this.par[n],r0=R[n]??R[pr]??R.Hips;R[n]=r0;Q[n]=r0.clone().multiply(this.B[n]);this.b[n].quaternion.copy((pr?Q[pr]:this.armQ.clone().invert()).clone().invert().multiply(Q[n]))}
  this.b.Hips.position.copy(W.Hips.clone().applyMatrix4(this.armM));
  this.head=W.Head.clone().addScaledVector(Y,.27).multiplyScalar(S)}
}
// ---------- world ----------
export async function build(W,H){
 const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});gl.setPixelRatio(1);gl.setSize(W,H);gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap;gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.02;
 const sc=new T.Scene();sc.background=new T.Color(0x040718);sc.fog=new T.Fog(0x050a22,95,215);
 const pm=new T.PMREMGenerator(gl);sc.environment=pm.fromScene(new RoomEnvironment(),.04).texture;sc.environmentIntensity=.30;
 sc.add(new T.HemisphereLight(0xdfe8ff,0xb98a55,.62));
 const key=new T.DirectionalLight(0xfff3e0,2.5);key.position.set(16,66,72);key.target.position.set(0,0,47);key.castShadow=true;key.shadow.mapSize.set(2048,4096);Object.assign(key.shadow.camera,{left:-34,right:34,top:58,bottom:-58,near:5,far:150});key.shadow.radius=3;key.shadow.bias=-.0006;key.shadow.normalBias=.05;sc.add(key,key.target);
 const rb=new T.DirectionalLight(0x4f7dff,1.5);rb.position.set(-50,24,-34);sc.add(rb);const rr=new T.DirectionalLight(0xff5a4a,1.1);rr.position.set(50,22,-30);sc.add(rr);
 // floor with live planar reflection
 const ct=courtTex(),rt=new T.WebGLRenderTarget(W>>1,H>>1,{samples:0}),tm={value:new T.Matrix4()};
 const fm=new T.MeshStandardMaterial({map:ct.t,color:0xdad2c8,roughness:.42,metalness:0,envMapIntensity:.5});
 fm.onBeforeCompile=s=>{s.uniforms.tR={value:rt.texture};s.uniforms.tM=tm;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 tM;varying vec4 vR;').replace('#include <project_vertex>','#include <project_vertex>\nvR=tM*modelMatrix*vec4(transformed,1.);');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D tR;varying vec4 vR;').replace('#include <opaque_fragment>',`vec2 ru=vR.xy/vR.w;vec3 rf=vec3(0.);for(int i=-3;i<=3;i++){float f=float(i);rf+=texture2D(tR,ru+vec2(f*.0009,f*.0026)).rgb*.0715+texture2D(tR,ru+vec2(-f*.0011,f*.0019)).rgb*.0715;}
  float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.2);outgoingLight=outgoingLight*(1.-.16*fr)+rf*(.07+.55*fr);\n#include <opaque_fragment>`)};
 const fl=new T.Mesh(new T.PlaneGeometry(ct.W,ct.H),fm);fl.rotation.x=-Math.PI/2;fl.position.set(ct.X0+ct.W/2,0,ct.Z0+ct.H/2);fl.receiveShadow=true;sc.add(fl);
 const un=new T.Mesh(new T.PlaneGeometry(400,400),new T.MeshStandardMaterial({color:0x050a1e,roughness:.9}));un.rotation.x=-Math.PI/2;un.position.y=-.06;sc.add(un);
 const std=(c,r=.6,m=0,e=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,emissive:e});
 const add=(g,m,x,y,z,p=sc)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;p.add(o);return o};const box=(a,b,c)=>new T.BoxGeometry(a,b,c);
 // ---- hoop
 const h0=sc.children.length;const net=new T.Group();sc.add(net);
 const navy=std(0x10297a,.5),steel=std(0xc9d2e6,.3,.7),orange=std(0xff5a1c,.4,.2,0x401000);
 {const c=cv(512,1024),g=c.getContext('2d');const q=g.createLinearGradient(0,0,512,1024);q.addColorStop(0,'#1b45c4');q.addColorStop(1,'#0a1c5c');g.fillStyle=q;g.fillRect(0,0,512,1024);g.fillStyle='#BAF160';g.font='italic 900 250px Barlow';g.textAlign='center';g.fillText('CJG',250,560);g.fillStyle='#fff';g.font='italic 800 66px Barlow';g.fillText('COACH JOE GOODE',252,660);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
  const pad=new T.MeshStandardMaterial({map:t,roughness:.5});add(box(3.4,6.8,1.2),[navy,navy,navy,navy,pad,navy],0,3.4,-8.6)}
 const arm=add(box(.55,.7,11),steel,0,11.2,-3.2);arm.rotation.x=-.28;add(box(.35,.35,8.2),steel,0,9.6,-2.4).rotation.x=-.12;add(box(1,7,1.2),navy,0,8.5,-8.8);
 const glass=new T.MeshPhysicalMaterial({color:0xbfd6ff,transparent:true,opacity:.17,roughness:.05,side:T.DoubleSide});const bb=add(box(6,3.5,.1),glass,0,11.1,4);bb.castShadow=false;
 const wl=new T.MeshBasicMaterial({color:0xffffff});const fr=(w,h,x,y,t)=>{for(const s of[-1,1]){add(box(w,t,.14),wl,x,y+s*h/2,4);add(box(t,h+t,.14),wl,x+s*w/2,y,4)}};fr(6,3.5,0,11.1,.14);fr(2,1.5,0,10.75,.13);add(box(6.3,.25,.3),navy,0,9.3,4);
 const rim=add(new T.TorusGeometry(.75,.055,10,40),orange,0,10,5.25);rim.rotation.x=Math.PI/2;add(box(.5,.1,.6),orange,0,9.97,4.3);
 {const pts=[];const n=12,rows=6;const q=(i,j)=>{const a=(i+j*.5)/n*2*Math.PI,r=.74-.34*Math.pow(j/rows,.7);return V(Math.cos(a)*r,10-j*.27,5.25+Math.sin(a)*r)};for(let j=0;j<rows;j++)for(let i=0;i<n;i++){pts.push(q(i,j),q(i,j+1),q(i+1,j),q(i,j+1))}
  const tg=[];for(let i=0;i<pts.length;i+=2){const a=pts[i],b=pts[i+1],m=new T.CylinderGeometry(.02,.02,a.distanceTo(b),4);m.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,b.clone().sub(a).normalize()));m.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);tg.push(m)}
  const nm=new T.MeshStandardMaterial({color:0xffffff,roughness:.8});for(const m of tg){const o=new T.Mesh(m,nm);net.add(o)}}
 // shot clock (drawn live)
 const scv=cv(256,128),stx=new T.CanvasTexture(scv);stx.colorSpace=T.SRGBColorSpace;add(box(2.6,1.3,.3),[navy,navy,navy,navy,new T.MeshBasicMaterial({map:stx,toneMapped:false}),navy],0,14.1,3.6);
 const H2=new T.Group();sc.children.slice(h0).forEach(o=>H2.add(o.clone()));H2.rotation.y=Math.PI;H2.position.z=94;sc.add(H2);
 // ---- LED boards + stands + crowd
 const led=(txt,w,h)=>{const c=cv(2048,128),g=c.getContext('2d');const q=g.createLinearGradient(0,0,2048,0);q.addColorStop(0,'#0a1c5c');q.addColorStop(.5,'#1b45c4');q.addColorStop(1,'#0a1c5c');g.fillStyle=q;g.fillRect(0,0,2048,128);g.font='italic 900 92px Barlow';g.textBaseline='middle';g.letterSpacing='5px';for(let i=0;i<3;i++){const x=40+i*683;g.fillStyle='#fff';g.fillText('COACH ',x,68);const a=g.measureText('COACH ').width;g.fillStyle='#BAF160';g.fillText('JOE GOODE',x+a,68)}const t=new T.CanvasTexture(c);t.wrapS=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.repeat.x=w/h/16;t.anisotropy=4;return t};
 const leds=[];const board=(w,h,x,y,z,ry,k=.62)=>{const t=led('',w,h);leds.push(t);const o=add(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t,color:new T.Color(k,k,k)}),x,y,z);o.rotation.y=ry;o.castShadow=false;return o};
 board(23,2.6,-22.5,1.5,-14,0);board(23,2.6,22.5,1.5,-14,0);board(130,2.6,-41,1.5,46,Math.PI/2);board(130,2.6,41,1.5,46,-Math.PI/2);board(150,3,0,23.5,-45,0,.5);
 const dark=new T.MeshBasicMaterial({color:0x04081a});
 const seats=[];const tier=(n,x0,z0,dx,dz,rx,rz,len,y0)=>{for(let r=0;r<n;r++){const y=y0+r*1.55,x=x0+dx*r*2.7,z=z0+dz*r*2.7;add(box(rx?len:2.7,.5+y,rx?2.7:len),dark,x,y/2-.2,z).castShadow=false;const m=Math.floor(len/1.72);for(let i=0;i<m;i++){if(rng()<.05)continue;const o=(i-m/2)*1.72+(rng()-.5)*.4;seats.push([x+(rx?o:0),y+.1,z+(rx?0:o),rx?0:(dx<0?Math.PI/2:-Math.PI/2)])}}};
 tier(10,0,-17.5,0,-1,1,0,96,1);tier(8,0,-48,0,-1,1,0,130,24.5);tier(9,-45,47,-1,0,0,1,130,1);tier(9,45,47,1,0,0,1,130,1);
 // arena light glow
 const gc=cv(128,128),gg=gc.getContext('2d'),gr=gg.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.25,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(255,255,255,0)');gg.fillStyle=gr;gg.fillRect(0,0,128,128);const gt=new T.CanvasTexture(gc);
 const glow=(x,y,z,s,c,o)=>{const q=new T.Sprite(new T.SpriteMaterial({map:gt,color:c,transparent:true,opacity:o,blending:T.AdditiveBlending,depthWrite:false,fog:false}));q.position.set(x,y,z);q.scale.setScalar(s);sc.add(q);return q};
 glow(-58,30,-58,70,0x2c62ff,.34);glow(58,30,-58,70,0xff3a34,.28);for(let i=-3;i<=3;i++)glow(i*15,46,-62,11,0xdfe9ff,.5);
 const fls=[...Array(14)].map(()=>{const s=seats[rng()*seats.length|0];const q=glow(s[0],s[1]+2,s[2]+.6,2.4,0xffffff,0);q.t0=rng()*9;q.per=6+rng()*7;return q});
 // ---- players + ball
 const ld=new GLTFLoader(),G={a:await ld.loadAsync('/assets/a.glb'),b:await ld.loadAsync('/assets/b.glb')};const pl={};
 for(const id in P){const p=P[id];let img;G[p.mdl].scene.traverse(o=>{if(o.isSkinnedMesh)img=o.material.map.image});
  const body=new T.MeshStandardMaterial({map:recolor(img,p.mdl,p.coach?[.93,.94,.97]:p.team,p.skin),roughness:.62,metalness:0,envMapIntensity:1.25}),num=new T.MeshStandardMaterial({map:numTex(p.n,p.team),transparent:true,roughness:.7,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,depthWrite:false});
  pl[id]=new Player(id,G[p.mdl],{body,num},p.coach);sc.add(pl[id].root)}
 const CN=16,CW=160,CHh=220,at=cv(CW*8,CHh*2),ag=at.getContext('2d');{
  const cs=new T.Scene();cs.add(new T.HemisphereLight(0xbfd0ff,0x202840,1.5));const d=new T.DirectionalLight(0xffffff,2);d.position.set(.3,1,1);cs.add(d);const oc=new T.OrthographicCamera(-2.25,2.25,8.75,2.56,1,60);oc.position.set(0,0,30);
  const r2=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r2.setSize(CW,CHh);r2.setClearColor(0,0);
  const cols=[[.1,.22,.62],[.62,.09,.09],[.12,.13,.17],[.72,.74,.8],[.06,.1,.28],[.34,.36,.42],[.1,.22,.62],[.5,.08,.1],[.2,.2,.24],[.85,.86,.9],[.08,.16,.42],[.3,.34,.5],[.3,.12,.2],[.1,.1,.13],[.1,.22,.62],[.62,.09,.09]];
  for(let i=0;i<CN;i++){const m=i%2?'b':'a';let img;G[m].scene.traverse(o=>{if(o.isSkinnedMesh)img=o.material.map.image});const mat=new T.MeshStandardMaterial({map:recolor(img,m,cols[i],.7+rng()*.9,512),roughness:.9});
   const q=new Player('o1',G[m],{body:mat},true);cs.add(q.root);const k=i%4,up=k===0,H=up?[1.1+rng()*.3,1.6+rng()*.7,.4]:k===1?[.12,.05,1.3]:k===2?[.55,-1.0,.8]:[.6,.5,1.0];const H2=k===3?[.5,-1,.7]:H;
   q.pose({x:0,z:0,yaw:(rng()-.5)*.7,c:.95,ln:.05,la:0,lr:(rng()-.5)*.12,hy:3.5,sp:0,hl:H,hr:H2,wh:0,wd:0,f:[[.4,0,0,0,0],[-.4,0,0,0,0]]},[0,5,20],i);
   r2.render(cs,oc);ag.filter='blur(1.6px)';ag.drawImage(r2.domElement,(i%8)*CW,(i>>3)*CHh);ag.filter='none';cs.remove(q.root)}
  r2.dispose()}
 const atx=new T.CanvasTexture(at);atx.colorSpace=T.SRGBColorSpace;atx.anisotropy=2;
 const cg=new T.PlaneGeometry(3.3,4.54);const ca=new Float32Array(seats.length*2);seats.forEach((s,i)=>{const v=rng()*CN|0;ca[i*2]=(v%8)/8;ca[i*2+1]=v>=8?0:.5;s.push(rng()*6.28,.6+rng()*.9,v%4===0?1:.35)});cg.setAttribute('aO',new T.InstancedBufferAttribute(ca,2));
 const cmt=new T.MeshBasicMaterial({map:atx,transparent:true,alphaTest:.12,side:T.DoubleSide});cmt.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aO;').replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv=vec2(uv.x/8.+aO.x,uv.y*.5+aO.y);')};
 const crowd=new T.InstancedMesh(cg,cmt,seats.length);crowd.frustumCulled=false;const ccol=new T.Color();const ord=seats.map((s,i)=>i);seats.forEach((s,i)=>{const far=clamp((s[1]-1)/16,0,1);ccol.setScalar((.5-.28*far)*(.75+rng()*.4));ccol.b*=1.15;crowd.setColorAt(i,ccol)});sc.add(crowd);
 const bc=cv(512,256),b2=bc.getContext('2d');b2.fillStyle='#d9681f';b2.fillRect(0,0,512,256);for(let i=0;i<9000;i++){b2.fillStyle=rng()>.5?'rgba(90,30,0,.18)':'rgba(255,190,120,.14)';b2.fillRect(rng()*512,rng()*256,2,2)}b2.strokeStyle='#1b0d06';b2.lineWidth=5;b2.beginPath();b2.moveTo(0,128);b2.lineTo(512,128);for(const x of[0,256,512]){b2.moveTo(x,0);b2.lineTo(x,256)}b2.stroke();for(const x of[128,384]){b2.beginPath();b2.ellipse(x,128,62,92,0,0,7);b2.stroke()}
 const bt=new T.CanvasTexture(bc);bt.colorSpace=T.SRGBColorSpace;const ball=add(new T.SphereGeometry(.41,32,20),new T.MeshStandardMaterial({map:bt,roughness:.6}),0,3,0);
 // soft contact shadows under every shoe
 const sm=new T.MeshBasicMaterial({map:gt,color:0,transparent:true,opacity:.5,depthWrite:false});sm.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>','diffuseColor=vec4(0.,0.,0.,opacity*texture2D(map,vMapUv).r*texture2D(map,vMapUv).a);')};
 const cs=[...Array(23)].map(()=>{const m=sm.clone();m.onBeforeCompile=sm.onBeforeCompile;const o=new T.Mesh(new T.PlaneGeometry(1,1),m);o.rotation.x=-Math.PI/2;o.rotation.order='YXZ';o.position.y=.012;o.renderOrder=1;sc.add(o);return o});
 const fx=new T.Group();sc.add(fx);
 const cam=new T.PerspectiveCamera(45,W/H,1,400),vc=new T.PerspectiveCamera(),M=new T.Matrix4(),O=new T.Object3D();
 const ids=Object.keys(P);
 function draw(r,t,shot){
  for(const id of ids)pl[id].pose(r[id],r.b,t);
  ball.position.set(...r.b);ball.rotation.set(-r.spin,.6,r.spin*.3);
  let k=0;for(const id of ids)for(const f of r[id].f){const o=cs[k++],q=clamp(1-f[1]/1.4,0,1);o.position.x=f[0];o.position.z=f[2];o.rotation.y=f[3];o.scale.set(1.25+f[1]*.6,2+f[1]*.6,1);o.material.opacity=.62*q}
  {const o=cs[k],q=clamp(1-r.b[1]/5,0,1);o.position.x=r.b[0];o.position.z=r.b[2];o.scale.setScalar(1.3+r.b[1]*.25);o.material.opacity=.55*q*q}
  const ex=shot.hype??0;seats.forEach((s,i)=>{const y=Math.max(0,Math.sin(t*3.2*s[5]+s[4]))*(.05+.55*ex)*s[6];O.position.set(s[0]+.05*Math.sin(t*s[5]+s[4]),s[1]+1.55+y,s[2]);O.rotation.set(0,s[3],.03*Math.sin(t*1.3*s[5]+s[4]));O.updateMatrix();crowd.setMatrixAt(i,O.matrix)});crowd.instanceMatrix.needsUpdate=true;
  leds.forEach((l,i)=>l.offset.x=t*.02*(i%2?-1:1));
  for(const f of fls){const u=((t+f.t0)%f.per);f.material.opacity=u<.12?1-u/.12:0}
  {const g=scv.getContext('2d');g.fillStyle='#090909';g.fillRect(0,0,256,128);g.fillStyle='#ff4020';g.font='700 118px Barlow';g.textAlign='center';g.textBaseline='middle';g.fillText(String(shot.clock),128,70);stx.needsUpdate=true}
  {const q=r.net??-1,w=q<0?0:Math.exp(-q*3.2)*Math.sin(Math.min(1,q/.08)*Math.PI/2),sy=1+.42*w*Math.cos(q*15),sx=1+.16*w*Math.sin(q*17+.6);net.scale.set(sx,sy,sx);net.position.set(0,10*(1-sy),5.25*(1-sx))}
  H2.visible=shot.p[2]<101||shot.p[2]>108.5;cam.fov=shot.fov;cam.updateProjectionMatrix();cam.position.set(...shot.p);cam.up.set(0,1,0);cam.lookAt(...shot.q);cam.updateMatrixWorld();
  // reflection pass
  vc.position.set(shot.p[0],-shot.p[1],shot.p[2]);vc.up.set(0,-1,0);vc.lookAt(shot.q[0],-shot.q[1],shot.q[2]);vc.near=cam.near;vc.far=cam.far;vc.projectionMatrix.copy(cam.projectionMatrix);vc.projectionMatrixInverse.copy(cam.projectionMatrixInverse);vc.updateMatrixWorld();
  tm.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(vc.projectionMatrix).multiply(vc.matrixWorldInverse);
  const clip=new T.Plane(V(0,1,0),.02);fl.visible=un.visible=fx.visible=false;cs.forEach(o=>o.visible=false);gl.clippingPlanes=[clip];gl.setRenderTarget(rt);gl.clear();gl.render(sc,vc);gl.setRenderTarget(null);gl.clippingPlanes=[];fl.visible=un.visible=fx.visible=true;cs.forEach(o=>o.visible=true);
  gl.render(sc,cam)}
 const proj=(x,y,z)=>{const v=V(x,y,z).project(cam);return[(v.x+1)/2*W,(1-v.y)/2*H,v.z]};
 return{gl,draw,proj,fx,pl,cam,T,sc}}
