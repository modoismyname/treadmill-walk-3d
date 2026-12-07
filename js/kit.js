/* Scene kit: textures, materials, sky, seasons, people and car models (from the original 트레드밀 가상 산책). */
const $=id=>document.getElementById(id);
const msg=$('msg');let msgT;
function toast(s,ms){msg.textContent=s;msg.classList.add('show');clearTimeout(msgT);msgT=setTimeout(()=>msg.classList.remove('show'),ms||3500)}
if(!window.THREE){document.getElementById('boot').textContent='3D 엔진을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침하세요.';throw new Error('no THREE')}
const PI=Math.PI;

let RNG=Math.random;
const rr=(a,b)=>a+RNG()*(b-a),pick=a=>a[RNG()*a.length|0];
const mr=(a,b)=>a+Math.random()*(b-a),mpick=a=>a[Math.random()*a.length|0];
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const lin=c=>new THREE.Color(c).convertSRGBToLinear();
/* ---------- renderer ---------- */
const R=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
const DPR=Math.min(window.devicePixelRatio||1,1.75);let dpr=DPR;R.setPixelRatio(dpr);
R.outputColorSpace=THREE.SRGBColorSpace;R.toneMapping=THREE.ACESFilmicToneMapping;
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
const ANI=Math.min(8,R.capabilities.getMaxAnisotropy());
document.getElementById('stage').appendChild(R.domElement);
const scene=new THREE.Scene();
const cam=new THREE.PerspectiveCamera(62,1,.3,1400);
scene.fog=new THREE.Fog(0xc9deec,60,380);
const hemi=new THREE.HemisphereLight(0xffffff,0x444444,.6);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,2);sun.castShadow=true;
{const c=sun.shadow.camera;c.left=-55;c.right=55;c.top=55;c.bottom=-55;c.near=1;c.far=340;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.05}
scene.add(sun,sun.target);

/* ---------- canvas textures ---------- */
function cvs(w,h,fn,o){const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace;if(!o||!o.clamp){t.wrapS=t.wrapT=THREE.RepeatWrapping}t.anisotropy=ANI;return t}
const noise=(g,w,h,n,cols,sz)=>{for(let i=0;i<n;i++){g.fillStyle=cols[Math.random()*cols.length|0];const s=sz*(.5+Math.random());g.fillRect(Math.random()*w,Math.random()*h,s,s)}};
const TX={
  paver:cvs(256,256,(g)=>{g.fillStyle='#a69f93';g.fillRect(0,0,256,256);for(let i=0;i<8;i++)for(let j=0;j<8;j++){const v=200+Math.random()*22|0;g.fillStyle=`rgb(${v},${v-6},${v-15})`;g.fillRect(i*32+1,j*32+1,30,30)}noise(g,256,256,900,['rgba(0,0,0,.06)','rgba(255,255,255,.08)'],2)}),
  asph:cvs(256,256,(g)=>{g.fillStyle='#8c8c8c';g.fillRect(0,0,256,256);noise(g,256,256,4500,['#7a7a7a','#9c9c9c','#858585','#a6a6a6','#6e6e6e'],2)}),
  grass:cvs(256,256,(g)=>{g.fillStyle='#d8d8d8';g.fillRect(0,0,256,256);noise(g,256,256,5000,['#c4c4c4','#e8e8e8','#f6f6f6','#b8b8b8'],3);for(let i=0;i<40;i++){g.fillStyle='rgba(0,0,0,.05)';g.beginPath();g.arc(Math.random()*256,Math.random()*256,10+Math.random()*24,0,7);g.fill()}}),
  rows:cvs(256,256,(g)=>{g.fillStyle='#e6e6e6';g.fillRect(0,0,256,256);for(let x=0;x<256;x+=16){g.fillStyle='rgba(0,0,0,.14)';g.fillRect(x,0,5,256)}noise(g,256,256,2500,['rgba(0,0,0,.06)','rgba(255,255,255,.12)'],3)})
};
function winTex(kind){
  const lit=[],paint=(g,e)=>{
    if(kind==='c'){g.fillStyle='#ddd8cf';g.fillRect(0,0,256,256);for(let i=0;i<4;i++)for(let j=0;j<4;j++){const x=i*64+10,y=j*64+14;
      g.fillStyle='#bdb7ac';g.fillRect(x-3,y+34,50,4);g.fillStyle='#2f3f4e';g.fillRect(x,y,44,34);g.fillStyle='rgba(255,255,255,.22)';g.fillRect(x,y,44,7);
      if(Math.random()<.5)lit.push([x,y,44,34,['#ffd9a0','#fff1d0','#cfe3ff','#ffe6b8'][(i+j)%4]])}}
    else if(kind==='a'){g.fillStyle='#efeee9';g.fillRect(0,0,256,256);for(let j=0;j<4;j++){const y=j*64;
      g.fillStyle='#d6d4cd';g.fillRect(0,y+50,256,6);
      for(let i=0;i<4;i++){const x=i*64;g.fillStyle='#3a4b5b';g.fillRect(x+4,y+12,56,34);g.fillStyle='rgba(255,255,255,.25)';g.fillRect(x+4,y+12,56,5);
        g.fillStyle='#e9e8e3';g.fillRect(x+31,y+12,2,34);g.fillRect(x+4,y+36,56,2);if(Math.random()<.55)lit.push([x+4,y+12,56,34,Math.random()<.7?'#ffdfae':'#e8f0ff'])}}}
    else{const gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,'#5d7b92');gr.addColorStop(1,'#3e586c');g.fillStyle=gr;g.fillRect(0,0,256,256);
      for(let j=0;j<4;j++)for(let i=0;i<4;i++){g.fillStyle=`rgba(255,255,255,${Math.random()*.08})`;g.fillRect(i*64+3,j*64+3,58,58);if(Math.random()<.6)lit.push([i*64+3,j*64+3,58,58,'#f4f0e0'])}
      g.fillStyle='#c4cad0';for(let k=0;k<=256;k+=64){g.fillRect(k-2,0,4,256);g.fillRect(0,k-3,256,6)}g.fillStyle='rgba(200,206,212,.6)';for(let k=32;k<256;k+=64)g.fillRect(k-1,0,2,256)}
  };
  const map=cvs(256,256,(g)=>paint(g));
  const em=cvs(256,256,(g)=>{g.fillStyle='#000';g.fillRect(0,0,256,256);for(const [x,y,w,h,c] of lit){g.fillStyle=c;g.fillRect(x,y,w,h)}});
  return [map,em];
}
const SIGNS=[['카페','#2f5d4a'],['편의점','#2a62c9'],['약국','#1f8a5b'],['분식','#e2472f'],['치킨','#f0a321'],['베이커리','#8a5a3a'],['꽃집','#d8487c'],['안경','#2b2d33'],
  ['부동산','#2457a6'],['세탁소','#3aa0c8'],['국밥','#7a2e24'],['헤어','#6a3fa0'],['정육점','#b8262a'],['문구','#e07b1f'],['수학학원','#1c3f7a'],['PC방','#0c0c10']];
const signTex=cvs(1024,512,(g)=>{for(let k=0;k<32;k++){const [t,bg]=SIGNS[k%16],x=(k%4)*256,y=(k/4|0)*64,inv=k>=16;
  g.fillStyle=inv?'#f6f4ee':bg;g.fillRect(x,y,256,64);g.fillStyle=inv?bg:'rgba(255,255,255,.14)';g.fillRect(x,y+56,256,8);
  g.fillStyle=inv?bg:'#ffffff';g.font='700 38px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t,x+128,y+30)}},{clamp:1});
const softTex=(stops)=>cvs(64,64,(g)=>{const r=g.createRadialGradient(32,32,0,32,32,32);stops.forEach(([o,c])=>r.addColorStop(o,c));g.fillStyle=r;g.fillRect(0,0,64,64)},{clamp:1});
const glowTex=softTex([[0,'rgba(255,255,255,1)'],[.25,'rgba(255,240,210,.55)'],[1,'rgba(255,220,160,0)']]);
const dotTex=softTex([[0,'rgba(255,255,255,1)'],[.55,'rgba(255,255,255,.85)'],[1,'rgba(255,255,255,0)']]);
const leafTex=cvs(256,256,(g)=>{g.clearRect(0,0,256,256);for(let i=0;i<70;i++){const x=20+Math.random()*216,y=20+Math.random()*216,a=Math.random()*6.3,l=14+Math.random()*12,v=170+Math.random()*85|0;
  g.save();g.translate(x,y);g.rotate(a);g.fillStyle=`rgb(${v},${v},${v})`;g.beginPath();g.ellipse(0,0,l,l*.45,0,0,7);g.fill();g.strokeStyle='rgba(0,0,0,.25)';g.lineWidth=1.2;g.beginPath();g.moveTo(-l,0);g.lineTo(l,0);g.stroke();g.restore()}},{clamp:1});
const cloudTex=cvs(256,128,(g)=>{for(let i=0;i<26;i++){const x=40+Math.random()*176,y=50+Math.random()*40,r=18+Math.random()*34,gr=g.createRadialGradient(x,y,0,x,y,r);
  gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,256,128)}},{clamp:1});

/* ---------- materials ---------- */
const SM=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:lin(c),roughness:.92,metalness:0},o||{}));
const [cT,cE]=winTex('c'),[aT,aE]=winTex('a'),[oT,oE]=winTex('o');
const MT={
  walk:SM(0xffffff,{map:TX.paver}),lot:SM(0x8d8780,{map:TX.asph}),road:SM(0x7e7e80,{map:TX.asph,roughness:.85}),conc:SM(0xe4e1da,{map:TX.asph}),
  curb:SM(0xbdb8ae),paint:SM(0xf4f4f0,{roughness:.7}),yel:SM(0xf0c030,{roughness:.7}),grass:SM(0xffffff,{map:TX.grass}),f1:SM(0xffffff,{map:TX.rows}),f2:SM(0xffffff,{map:TX.rows}),
  dirt:SM(0xc4ae86,{map:TX.grass}),ridge:SM(0x7a8f55),trunk:SM(0x5a4433),crownA:SM(0xffffff),crownB:SM(0xffffff),pine:SM(0x2b5131),leafA:SM(0xffffff,{map:leafTex,alphaTest:.45,side:THREE.DoubleSide,roughness:.8}),leafB:SM(0xffffff,{map:leafTex,alphaTest:.45,side:THREE.DoubleSide,roughness:.8}),
  metal:SM(0x5d636b,{roughness:.5,metalness:.4}),lampHead:SM(0xffffff,{emissive:lin(0xffd890),emissiveIntensity:0}),
  pool:new THREE.MeshBasicMaterial({color:lin(0xffc878),transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,map:glowTex}),
  roofbox:SM(0xa4a9ae),house:SM(0xf0ebe0),roofR:SM(0xb44a38),roofB:SM(0x3d6a9a),roofG:SM(0x4f7d5a),fence:SM(0xd8cfbd),bench:SM(0x8a5a36,{roughness:.7}),
  vinyl:SM(0xf4f6f4,{transparent:true,opacity:.6,side:THREE.DoubleSide,depthWrite:false,roughness:.35}),
  sign:SM(0xffffff,{map:signTex,emissiveMap:signTex,emissive:new THREE.Color(1,1,1),emissiveIntensity:0,roughness:.5}),
  tlbox:SM(0x23272c,{roughness:.6}),tlG:SM(0x0a3,{emissive:lin(0x33ff99),emissiveIntensity:1.4})
};
[0xffffff,0xeadcc6,0xc6d2dc,0xd9c0ad,0xbcc5b9].forEach((c,k)=>MT['c'+k]=SM(c,{map:cT,emissiveMap:cE,emissive:new THREE.Color(1,1,1),emissiveIntensity:0}));
[0xffffff,0xf1e9da,0xe2e6ea].forEach((c,k)=>MT['a'+k]=SM(c,{map:aT,emissiveMap:aE,emissive:new THREE.Color(1,1,1),emissiveIntensity:0}));
[0xffffff,0xc8e0d6,0xe6d2b8].forEach((c,k)=>MT['o'+k]=SM(c,{map:oT,emissiveMap:oE,emissive:new THREE.Color(1,1,1),emissiveIntensity:0,roughness:.35,metalness:.15}));
const SHOPK=[];[0xc0563c,0x2f7d6d,0x2e5aa0,0xe0a33a,0x8a4f8f,0x3b3f46,0xd8d0c0].forEach((c,k)=>{MT['s'+k]=SM(c,{emissive:lin(c),emissiveIntensity:0,roughness:.6});SHOPK.push('s'+k)});
const NOCAST=new Set(['crownA','crownB','walk','lot','road','conc','curb','paint','yel','grass','f1','f2','dirt','pool','vinyl']);
const glowM=new THREE.PointsMaterial({map:glowTex,size:3.2,sizeAttenuation:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,color:lin(0xffd59a),opacity:0,fog:false});
const wireM=new THREE.LineBasicMaterial({color:lin(0x2c2f33),transparent:true,opacity:.8});

/* ---------- unit geometry ---------- */
const U={box:new THREE.BoxGeometry(1,1,1),plane:new THREE.PlaneGeometry(1,1),cyl:new THREE.CylinderGeometry(.5,.5,1,8),trunk:new THREE.CylinderGeometry(.32,.5,1,7),
  cone:new THREE.ConeGeometry(.5,1,9),pyr:new THREE.ConeGeometry(.5,1,4),disc:new THREE.CircleGeometry(.5,20),half:new THREE.CylinderGeometry(1,1,1,14,1,true,PI/2,PI)};
U.crowns=[0,1,2,3].map(()=>{const g=new THREE.IcosahedronGeometry(1,1);const p=g.attributes.position,m=new Map();
  for(let i=0;i<p.count;i++){const k=p.getX(i).toFixed(3)+p.getY(i).toFixed(3)+p.getZ(i).toFixed(3);if(!m.has(k))m.set(k,.82+Math.random()*.32);const f=m.get(k);p.setXYZ(i,p.getX(i)*f,p.getY(i)*f*.92,p.getZ(i)*f)}
  g.computeVertexNormals();return g});
const niC=new Map();
function NI(g){if(!g.index)return g;let n=niC.get(g);if(!n){n=g.toNonIndexed();n.computeVertexNormals&&g===U.box?0:0;niC.set(g,n)}return n}

/* ---------- sky, sun, clouds, stars, distant hills ---------- */
const skyU={top:{value:new THREE.Color()},hor:{value:new THREE.Color()},sunC:{value:new THREE.Color()},sunD:{value:new THREE.Vector3(0,1,0)},sunS:{value:1},disc:{value:1}};
const sky=new THREE.Mesh(new THREE.SphereGeometry(900,32,16),new THREE.ShaderMaterial({uniforms:skyU,side:THREE.BackSide,depthWrite:false,fog:false,
  vertexShader:'varying vec3 vp;void main(){vp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 top;uniform vec3 hor;uniform vec3 sunC;uniform vec3 sunD;uniform float sunS;uniform float disc;varying vec3 vp;\nvoid main(){vec3 d=normalize(vp);float h=d.y;vec3 c=mix(hor,top,pow(clamp(h,0.,1.),.48));c=mix(c,hor*.8,clamp(-h*4.,0.,1.));float s=max(dot(d,normalize(sunD)),0.);c+=sunC*(pow(s,6.)*.22*sunS+pow(s,48.)*.45*sunS)+sunC*smoothstep(.99955,.9998,s)*disc*3.;gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));
sky.renderOrder=-2;scene.add(sky);
const pmrem=new THREE.PMREMGenerator(R),envScene=new THREE.Scene();envScene.add(new THREE.Mesh(sky.geometry,sky.material));let envRT=null;
function updEnv(){try{const o=envRT;envRT=pmrem.fromScene(envScene,0,.1,1000);scene.environment=envRT.texture;if(o)o.dispose()}catch(e){}}
const envI=m=>m.envMapIntensity=(m.metalness>.3||m===MT.o0||m===MT.o1||m===MT.o2)?1:.35;
const clouds=new THREE.Group();scene.add(clouds);
const cloudM=new THREE.SpriteMaterial({map:cloudTex,transparent:true,depthWrite:false,fog:false,color:0xffffff});
for(let k=0;k<16;k++){const sp=new THREE.Sprite(cloudM),a=Math.random()*PI*2,r=mr(520,720);sp.position.set(Math.sin(a)*r,mr(110,260),Math.cos(a)*r);const s=mr(180,340);sp.scale.set(s,s*mr(.35,.5),1);sp.renderOrder=-1;clouds.add(sp)}
const starG=new THREE.BufferGeometry(),sp3=[];for(let k=0;k<900;k++){const a=Math.random()*PI*2,e=Math.asin(Math.random()*.95+.05);sp3.push(Math.cos(e)*Math.sin(a)*850,Math.sin(e)*850,Math.cos(e)*Math.cos(a)*850)}
starG.setAttribute('position',new THREE.Float32BufferAttribute(sp3,3));
const stars=new THREE.Points(starG,new THREE.PointsMaterial({color:0xffffff,size:1.6,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false}));stars.renderOrder=-1;scene.add(stars);
const far=new THREE.Group();scene.add(far);
const FAR=[];
function ridge(r,h0,h1,base,k){const ph=[0,1,2,3,4].map(()=>Math.random()*6.3),N=200,pos=[],idx=[];
  for(let j=0;j<=N;j++){const a=j/N*PI*2;let h=0;for(let o=0;o<5;o++)h+=Math.sin(a*(2+o*3.1)+ph[o])/(o+1);h=Math.pow(Math.max(0,h/2.3*.5+.5),1.4);pos.push(Math.sin(a)*r,-70,Math.cos(a)*r,Math.sin(a)*r,h0+h*(h1-h0),Math.cos(a)*r);
    if(j<N){const b=j*2;idx.push(b,b+2,b+1,b+1,b+2,b+3)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);
  const m=new THREE.MeshBasicMaterial({fog:false,side:THREE.DoubleSide});const me=new THREE.Mesh(g,m);me.renderOrder=-1;far.add(me);FAR.push({m,base,k})}
function buildFar(){while(far.children.length){const o=far.children[0];o.geometry.dispose();o.material.dispose();far.remove(o)}FAR.length=0;
  ridge(900,70,240,0x7a92a6,.5);ridge(760,30,170,0x5a7487,.65);
  if(S.scene==='country')ridge(520,10,120,0x40604c,.8);
  else{const m=new THREE.MeshBasicMaterial({fog:false});FAR.push({m,base:0x5d6b78,k:.55});const geo=[];
    for(let k=0;k<70;k++){const a=Math.random()*PI*2,r=mr(560,700),h=mr(30,160),w=mr(16,40),g=new THREE.BoxGeometry(w,h,w);g.rotateY(a);g.translate(Math.sin(a)*r,h/2-25,Math.cos(a)*r);geo.push(g.toNonIndexed());g.dispose()}
    const pos=[];geo.forEach(g=>{pos.push(...g.attributes.position.array);g.dispose()});const bg=new THREE.BufferGeometry();bg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    const me=new THREE.Mesh(bg,m);me.renderOrder=-1;far.add(me)}
  applyLook()}

/* ---------- falling petals / leaves / snow ---------- */
const PN=1500,pPos=new Float32Array(PN*3),pPh=new Float32Array(PN);
for(let k=0;k<PN;k++){pPos[k*3]=mr(-18,18);pPos[k*3+1]=mr(-1,15);pPos[k*3+2]=mr(-45,8);pPh[k]=Math.random()*6.3}
const pGeo=new THREE.BufferGeometry();pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3));
const pMat=new THREE.PointsMaterial({map:dotTex,transparent:true,depthWrite:false,size:.08,sizeAttenuation:true});
const parts=new THREE.Points(pGeo,pMat);parts.frustumCulled=false;scene.add(parts);let partZ=0;

/* ---------- cars & people ---------- */
const ext=(pts,depth,bev)=>{const sh=new THREE.Shape(pts.map(p=>new THREE.Vector2(p[0],p[1])));const g=new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:true,bevelSize:bev,bevelThickness:bev,bevelSegments:3,curveSegments:4});g.translate(0,0,-depth/2);g.rotateY(PI/2);return g};
const CG={body:ext([[-2.2,.28],[2.2,.28],[2.28,.6],[2.12,.8],[.95,.95],[-1.75,.99],[-2.22,.9],[-2.28,.5]],1.72,.07),
  cab:ext([[.98,.93],[.28,1.36],[-.98,1.37],[-1.8,.97]],1.6,.05),roof:new THREE.BoxGeometry(1.5,.05,1.15),
  wheel:new THREE.CylinderGeometry(.34,.34,.24,20),rim:new THREE.CylinderGeometry(.21,.21,.26,12),lt:new THREE.BoxGeometry(.42,.12,.06),grille:new THREE.BoxGeometry(.9,.18,.04)};
const glassM=SM(0x1c252d,{roughness:.08,metalness:.6}),rimM=SM(0xc9ccd0,{roughness:.3,metalness:.8}),tireM=SM(0x1a1a1a),headM=SM(0xffffff,{emissive:lin(0xfff3d0),emissiveIntensity:0}),tailM=SM(0x550000,{emissive:lin(0xff2a1a),emissiveIntensity:.3});
const cars=[],people=[];
const mesh=(g,m,x,y,z,p,s)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);if(s)o.scale.set(s[0],s[1],s[2]);o.castShadow=true;p.add(o);return o};
for(let n=0;n<9;n++){const g=new THREE.Group(),pm=SM(mpick([0xf1f1f1,0x1c1e22,0x8a8f97,0x2b4a7c,0x9a2b2b,0xd8d2c4,0x56606b]),{roughness:.28,metalness:.45});
  mesh(CG.body,pm,0,0,0,g);mesh(CG.cab,glassM,0,0,0,g);mesh(CG.roof,pm,0,1.39,.36,g);mesh(CG.grille,tireM,0,.5,-2.3,g);
  for(const [x,z] of [[-.84,-1.42],[.84,-1.42],[-.84,1.42],[.84,1.42]]){const w=mesh(CG.wheel,tireM,x,.34,z,g);w.rotation.z=PI/2;const r=mesh(CG.rim,rimM,x,.34,z,g);r.rotation.z=PI/2}
  for(const x of [-.62,.62]){mesh(CG.lt,headM,x,.7,-2.27,g);mesh(CG.lt,tailM,x,.78,2.27,g)}
  if(Math.random()<.35)g.scale.set(1.04,1.14,1.03);
  scene.add(g);cars.push(g)}
const PG={cyl:new THREE.CylinderGeometry(.5,.5,1,10),tap:new THREE.CylinderGeometry(.42,.5,1,12),sph:new THREE.SphereGeometry(.5,16,12),
  cap:new THREE.SphereGeometry(.5,16,10,0,PI*2,0,PI*.55),box:new THREE.BoxGeometry(1,1,1)};
const SKIN=[0xf1d0b4,0xe2b996,0xc99a74,0x9c6b4a].map(c=>SM(c,{roughness:.7})),HAIR=[0x1b1714,0x2e231c,0x4a3626,0x8a8a8a,0x6b4a2e].map(c=>SM(c,{roughness:.6}));
const TOPS=[0x2c4a7c,0x9a2b2b,0xe8e4da,0x3b3f46,0x6b8f5a,0xc48a3a,0x7a5c8f,0x1f1f24,0xd9c7a6,0x4f6f8f].map(c=>SM(c)),PANTS=[0x2a2d33,0x3d4a63,0x5a4e44,0xd8d2c4,0x1d2433].map(c=>SM(c)),SHOE=[0x1a1a1a,0xeeeeee,0x6b4a33].map(c=>SM(c,{roughness:.5}));
const grp=(p,x,y,z)=>{const g=new THREE.Group();g.position.set(x,y,z);p.add(g);return g};
function makePerson(n){const g=new THREE.Group(),f=n%2===1,k=mr(.94,1.06),top=mpick(TOPS),pa=f&&Math.random()<.4?mpick(TOPS):mpick(PANTS),sk=mpick(SKIN),hr=mpick(HAIR),sh=mpick(SHOE),r={};
  const b=grp(g,0,0,0);b.scale.setScalar(k);r.b=b;
  mesh(PG.tap,pa,0,.95,0,b,[.33,.16,.22]);
  for(const sd of [-1,1]){const hip=grp(b,sd*.09,.92,0);mesh(PG.tap,pa,0,-.22,0,hip,[.16,.46,.17]);const kn=grp(hip,0,-.45,0);mesh(PG.tap,pa,0,-.21,0,kn,[.12,.44,.13]);
    mesh(PG.box,sh,0,-.45,.04,kn,[.1,.08,.25]);r[sd<0?'hL':'hR']=hip;r[sd<0?'kL':'kR']=kn}
  if(f&&Math.random()<.5)mesh(PG.tap,pa,0,.78,0,b,[.42,.34,.3]);
  mesh(PG.tap,top,0,1.2,0,b,[.38,.5,.24]);mesh(PG.sph,top,0,1.43,0,b,[.4,.14,.25]);mesh(PG.cyl,sk,0,1.52,0,b,[.09,.1,.09]);
  const hd=mesh(PG.sph,sk,0,1.64,.01,b,[.21,.25,.22]);mesh(PG.cap,hr,0,1.66,-.006,b,[.23,.26,.24]);
  if(f&&Math.random()<.7)mesh(PG.box,hr,0,1.5,-.08,b,[.2,.3,.06]);
  if(!f&&Math.random()<.2)mesh(PG.cyl,mpick(TOPS),0,1.76,0,b,[.25,.06,.25]);
  for(const sd of [-1,1]){const shd=grp(b,sd*.2,1.42,0);mesh(PG.tap,top,0,-.14,0,shd,[.1,.3,.1]);const el=grp(shd,0,-.29,0);mesh(PG.tap,sk,0,-.12,0,el,[.08,.26,.08]);
    mesh(PG.sph,sk,0,-.27,0,el,[.08,.1,.06]);r[sd<0?'sL':'sR']=shd;r[sd<0?'eL':'eR']=el}
  if(Math.random()<.25){const bag=mesh(PG.box,mpick(TOPS),.22,1.0,.02,b,[.06,.28,.32])}
  g.userData={k:n,rig:r,ph:Math.random()*6};scene.add(g);return g}
for(let n=0;n<12;n++)people.push(makePerson(n));
/* ---------- hour & season ---------- */
const TOD={
  day:{top:0x2f6fc4,hor:0xcfe4f3,fog:0xc9deec,fn:60,ff:380,hs:0xdcecff,hg:0x6b6250,hi:.7,sc:0xfff0da,si:2.3,sd:[-.35,.78,-.5],ss:1,disc:1,ex:1,em:0,lamp:0,cl:[0xffffff,.95],st:0,farN:0},
  dusk:{top:0x23346b,hor:0xf39f68,fog:0xd8987a,fn:45,ff:330,hs:0xffc8a6,hg:0x3a3048,hi:.55,sc:0xff9550,si:2.1,sd:[-.32,.07,-1],ss:1.6,disc:1,ex:1.05,em:.4,lamp:.7,cl:[0xffb48a,.9],st:0,farN:.15},
  night:{top:0x020615,hor:0x172243,fog:0x0f182c,fn:25,ff:250,hs:0x6c80b4,hg:0x0c0c14,hi:.5,sc:0xa8b8ff,si:.35,sd:[.35,.45,-1],ss:.35,disc:.35,ex:1.1,em:.6,lamp:1,cl:[0x26304d,.5],st:1,farN:.85}
};
const SEA={
  spring:{a:0xf5b5cc,b:0x9ccb68,grass:0x9cc964,f1:0x9fb9c2,f2:0xb0c872,snow:0,p:{n:450,c:0xffd0e2,s:.09,f:.55,w:.9}},
  summer:{a:0x4c8a38,b:0x3a6e30,grass:0x76a64a,f1:0x6ca43f,f2:0x86b24a,snow:0,p:{n:0}},
  autumn:{a:0xedb52a,b:0xcb5a2c,grass:0xa6a35a,f1:0xdcb24a,f2:0xc49a3c,snow:0,p:{n:280,c:0xe69a30,s:.13,f:1,w:1.2}},
  winter:{a:0xe4eaee,b:0x8c8378,grass:0xeef2f5,f1:0xf2f5f7,f2:0xe8edf0,snow:.4,p:{n:1400,c:0xffffff,s:.075,f:1.2,w:.5}}
};
const tmpC=new THREE.Color();
let applyLook=function(){const t=TOD[S.tod],e=SEA[S.sea],ff=S.scene==='country'?1.25:1;
  skyU.top.value.copy(lin(t.top));skyU.hor.value.copy(lin(t.hor));skyU.sunC.value.copy(lin(t.sc));skyU.sunD.value.set(...t.sd).normalize();skyU.sunS.value=t.ss;skyU.disc.value=t.disc;
  scene.fog.color.copy(lin(t.fog));scene.fog.near=t.fn*ff;scene.fog.far=t.ff*ff;R.setClearColor(t.fog);R.toneMappingExposure=t.ex;
  hemi.color.copy(lin(t.hs));hemi.groundColor.copy(lin(t.hg));hemi.intensity=t.hi*.6*Math.PI;sun.color.copy(lin(t.sc));sun.intensity=t.si*Math.PI;
  for(const k in MT){if(/^[cao]\d$/.test(k))MT[k].emissiveIntensity=t.em*(k[0]==='o'?.8:1);if(/^s\d$/.test(k))MT[k].emissiveIntensity=t.em*.55}
  MT.sign.emissiveIntensity=t.em*.95;MT.lampHead.emissiveIntensity=t.lamp*1.5;MT.pool.opacity=t.lamp*.38;glowM.opacity=t.lamp*.9;
  headM.emissiveIntensity=t.lamp?1.4:0;tailM.emissiveIntensity=.3+t.lamp;
  cloudM.color.set(t.cl[0]);cloudM.opacity=t.cl[1];stars.material.opacity=t.st;stars.visible=t.st>0;
  MT.crownA.color.copy(lin(e.a)).multiplyScalar(.6);MT.crownB.color.copy(lin(e.b)).multiplyScalar(.6);MT.leafA.color.copy(lin(e.a));MT.leafB.color.copy(lin(e.b));MT.grass.color.copy(lin(e.grass));MT.f1.color.copy(lin(e.f1));MT.f2.color.copy(lin(e.f2));
  MT.dirt.color.copy(lin(S.sea==='winter'?0xe6e4de:0xc4ae86));MT.pine.color.copy(lin(S.sea==='winter'?0x3d5a46:0x2b5131));MT.ridge.color.copy(lin(S.sea==='winter'?0xdfe4e6:0x7a8f55));
  for(const f of FAR){tmpC.copy(lin(f.base));if(e.snow)tmpC.lerp(lin(0xe8eef2),e.snow);tmpC.lerp(lin(0x05070d),t.farN);f.m.color.copy(lin(t.fog)).lerp(tmpC,f.k)}
  updEnv();for(const k in MT)envI(MT[k]);
  const p=e.p;parts.visible=p.n>0;if(p.n){pGeo.setDrawRange(0,p.n);pMat.color.copy(lin(p.c));pMat.size=p.s}}

