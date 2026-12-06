/* World builders: turn decoded map data (local metres, x=east, z=south) into merged three.js meshes. */
let BKT=null,GLP=null;
const CELL=250;
function beginBuild(){BKT={};GLP=[]}
function bucket(mk,x,z){const k=mk+'|'+Math.floor(x/CELL)+','+Math.floor(z/CELL);return BKT[k]||(BKT[k]={mk,p:[],n:[],u:[]})}
function endBuild(){const g=new THREE.Group();
  for(const k in BKT){const b=BKT[k];if(!b.p.length)continue;const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(b.u,2));
    const m=new THREE.Mesh(geo,MT[b.mk]);m.castShadow=!NOCAST.has(b.mk);m.receiveShadow=b.mk!=='pool';g.add(m)}
  if(GLP.length){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(GLP,3));g.add(new THREE.Points(geo,glowM))}
  BKT=null;GLP=null;return g}
function dropGroup(g){if(!g||typeof g!=='object')return;g.traverse(o=>{if(o.geometry)o.geometry.dispose()});if(g.parent)g.parent.remove(g)}

function T(mk,cx,cz,a,b,c,ua,ub,uc,nx,ny,nz){
  const e1x=b[0]-a[0],e1y=b[1]-a[1],e1z=b[2]-a[2],e2x=c[0]-a[0],e2y=c[1]-a[1],e2z=c[2]-a[2];
  if((e1y*e2z-e1z*e2y)*nx+(e1z*e2x-e1x*e2z)*ny+(e1x*e2y-e1y*e2x)*nz<0){const t=b;b=c;c=t;const tu=ub;ub=uc;uc=tu}
  const B=bucket(mk,cx,cz);B.p.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2]);B.n.push(nx,ny,nz,nx,ny,nz,nx,ny,nz);B.u.push(ua[0],ua[1],ub[0],ub[1],uc[0],uc[1])}
const _M=new THREE.Matrix4(),_R=new THREE.Matrix4(),_N=new THREE.Matrix3(),_e=new THREE.Euler(),_p=new THREE.Vector3(),_n=new THREE.Vector3(),_s=new THREE.Vector3();
function add(g,mk,x,y,z,o){o=o||{};const gq=NI(g);
  _M.makeTranslation(x,y,z);_e.set(o.rx||0,o.ry||0,o.rz||0,'YXZ');_R.makeRotationFromEuler(_e);_M.multiply(_R);
  if(o.s)_M.scale(_s.set(o.s[0],o.s[1],o.s[2]));_N.getNormalMatrix(_M);
  const b=bucket(mk,x,z),P=gq.attributes.position,Nm=gq.attributes.normal,Uv=gq.attributes.uv;
  for(let i=0;i<P.count;i++){_p.fromBufferAttribute(P,i).applyMatrix4(_M);b.p.push(_p.x,_p.y,_p.z);if(o.nrm)_n.set(o.nrm[0],o.nrm[1],o.nrm[2]).normalize();else _n.fromBufferAttribute(Nm,i).applyMatrix3(_N).normalize();b.n.push(_n.x,_n.y,_n.z);
    if(Uv)b.u.push(Uv.getX(i),Uv.getY(i));else b.u.push(0,0)}}
const yawOf=(dx,dz)=>Math.atan2(-dz,dx);
const box=(mk,x,y,z,sx,sy,sz,ry)=>add(U.box,mk,x,y,z,{s:[sx,sy,sz],ry:ry||0});
function boxAlong(mk,x0,z0,x1,z1,y,h,t){const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz);if(l<.05)return;add(U.box,mk,(x0+x1)/2,y,(z0+z1)/2,{ry:yawOf(dx,dz),s:[l,h,t]})}

/* flat polygon with holes */
function flatPoly(mk,ring,holes,y,tile){if(ring.length<3)return;
  const v=ring.map(p=>new THREE.Vector2(p[0],p[1])),hv=(holes||[]).filter(h=>h.length>2).map(h=>h.map(p=>new THREE.Vector2(p[0],p[1])));
  let tris;try{tris=THREE.ShapeUtils.triangulateShape(v,hv)}catch(e){return}
  const all=ring.concat(...(holes||[]).filter(h=>h.length>2));
  for(const [i,j,k] of tris){const a=all[i],b=all[j],c=all[k];if(!a||!b||!c)continue;const cx=(a[0]+b[0]+c[0])/3,cz=(a[1]+b[1]+c[1])/3;
    T(mk,cx,cz,[a[0],y,a[1]],[b[0],y,b[1]],[c[0],y,c[1]],[a[0]/tile,-a[1]/tile],[b[0]/tile,-b[1]/tile],[c[0]/tile,-c[1]/tile],0,1,0)}}
/* polyline frame: per-vertex unit normal (right of travel = (-dz,dx)), miter factor and arc length */
function frameOf(pts){const n=pts.length,F=[];let acc=0;
  for(let i=0;i<n;i++){let nx=0,nz=0;
    if(i>0){const dx=pts[i][0]-pts[i-1][0],dz=pts[i][1]-pts[i-1][1],l=Math.hypot(dx,dz)||1;nx-=dz/l;nz+=dx/l}
    if(i<n-1){const dx=pts[i+1][0]-pts[i][0],dz=pts[i+1][1]-pts[i][1],l=Math.hypot(dx,dz)||1;nx-=dz/l;nz+=dx/l}
    const l=Math.hypot(nx,nz)||1;nx/=l;nz/=l;let m=1;
    if(i>0&&i<n-1){const dx=pts[i+1][0]-pts[i][0],dz=pts[i+1][1]-pts[i][1],ll=Math.hypot(dx,dz)||1;m=Math.min(2.2,1/Math.max(.45,nx*(-dz/ll)+nz*(dx/ll)))}
    if(i>0)acc+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);F.push({x:pts[i][0],z:pts[i][1],nx,nz,m,s:acc})}
  return F}
function atF(F,s){let lo=0,hi=F.length-1;if(s<=0)return dirAt(F,0,0);if(s>=F[hi].s)return dirAt(F,hi-1,1);
  while(hi-lo>1){const m=(lo+hi)>>1;if(F[m].s<=s)lo=m;else hi=m}
  return dirAt(F,lo,(s-F[lo].s)/((F[hi].s-F[lo].s)||1))}
function dirAt(F,i,t){const a=F[i],b=F[Math.min(i+1,F.length-1)],dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;
  return{x:a.x+dx*t,z:a.z+dz*t,dx:dx/l,dz:dz/l,nx:-dz/l,nz:dx/l,i}}
function ribbon(mk,pts,off,w,y,tile){if(pts.length<2)return;const F=frameOf(pts);
  for(let i=0;i<F.length-1;i++){const a=F[i],b=F[i+1];
    const ao=off*a.m,bo=off*b.m,ah=w/2*a.m,bh=w/2*b.m;
    const aL=[a.x+a.nx*(ao-ah),y,a.z+a.nz*(ao-ah)],aR=[a.x+a.nx*(ao+ah),y,a.z+a.nz*(ao+ah)],bL=[b.x+b.nx*(bo-bh),y,b.z+b.nz*(bo-bh)],bR=[b.x+b.nx*(bo+bh),y,b.z+b.nz*(bo+bh)];
    const va=a.s/tile,vb=b.s/tile,uw=w/tile,cx=(a.x+b.x)/2,cz=(a.z+b.z)/2;
    T(mk,cx,cz,aL,aR,bR,[0,va],[uw,va],[uw,vb],0,1,0);T(mk,cx,cz,aL,bR,bL,[0,va],[uw,vb],[0,vb],0,1,0)}}
/* vertical face along a polyline at a lateral offset (curb sides); face = +1 faces right of travel, -1 left */
function wall(mk,pts,off,y0,y1,face){if(pts.length<2)return;const F=frameOf(pts);
  for(let i=0;i<F.length-1;i++){const a=F[i],b=F[i+1],ao=off*a.m,bo=off*b.m;
    const p0=[a.x+a.nx*ao,y0,a.z+a.nz*ao],p1=[b.x+b.nx*bo,y0,b.z+b.nz*bo],p2=[b.x+b.nx*bo,y1,b.z+b.nz*bo],p3=[a.x+a.nx*ao,y1,a.z+a.nz*ao];
    const nx=(a.nx+b.nx)/2*face,nz=(a.nz+b.nz)/2*face,cx=(a.x+b.x)/2,cz=(a.z+b.z)/2,va=a.s/2,vb=b.s/2,h=(y1-y0)*2;
    T(mk,cx,cz,p0,p1,p2,[va,0],[vb,0],[vb,h],nx,0,nz);T(mk,cx,cz,p0,p2,p3,[va,0],[vb,h],[va,h],nx,0,nz)}}
function dashes(mk,pts,off,len,gap,y){const F=frameOf(pts),tot=F[F.length-1].s;
  for(let s=gap/2;s+len<tot;s+=len+gap){const a=atF(F,s),b=atF(F,s+len);boxAlong(mk,a.x+a.nx*off,a.z+a.nz*off,b.x+b.nx*off,b.z+b.nz*off,y,.02,.15)}}

/* buildings: walls with window textures, flat roof */
const WT={a:[16,12],c:[16,14],o:[16,12]};
function building(kind,h,ring,seed){if(ring.length<3||h<1)return;
  RNG=mulberry(seed);let A2=0;for(let i=0;i<ring.length;i++){const p=ring[i],q=ring[(i+1)%ring.length];A2+=p[0]*q[1]-q[0]*p[1]}
  const out=A2>0?1:-1;let cx=0,cz=0;ring.forEach(p=>{cx+=p[0];cz+=p[1]});cx/=ring.length;cz/=ring.length;
  const mk=kind==='a'?'a'+(RNG()*3|0):kind==='o'?'o'+(RNG()*3|0):kind==='h'?'house':'c'+(RNG()*5|0);
  const [tw,th]=WT[kind]||[16,14];let u=0;const shop=kind==='c'&&h>=6&&RNG()<.75?pick(SHOPK):null;
  for(let i=0;i<ring.length;i++){const p=ring[i],q=ring[(i+1)%ring.length],dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz);if(l<.05)continue;
    const nx=out*dz/l,nz=-out*dx/l,du=mk==='house'?l/4:Math.max(.25,Math.round(l/tw*4)/4);
    const a=[p[0],0,p[1]],b=[q[0],0,q[1]],c=[q[0],h,q[1]],d=[p[0],h,p[1]];
    T(mk,cx,cz,a,b,c,[u,0],[u+du,0],[u+du,h/th],nx,0,nz);T(mk,cx,cz,a,c,d,[u,0],[u+du,h/th],[u,h/th],nx,0,nz);
    if(shop&&l>2){const o=.08,a2=[p[0]+nx*o,0,p[1]+nz*o],b2=[q[0]+nx*o,0,q[1]+nz*o],c2=[q[0]+nx*o,3.6,q[1]+nz*o],d2=[p[0]+nx*o,3.6,p[1]+nz*o];
      T(shop,cx,cz,a2,b2,c2,[0,0],[1,0],[1,1],nx,0,nz);T(shop,cx,cz,a2,c2,d2,[0,0],[1,1],[0,1],nx,0,nz)}
    u+=du}
  flatPoly(mk==='house'?pick(['roofR','roofB','roofG']):'roofbox',ring,null,h,8);
  if((kind==='a'||kind==='o')&&h>20){const n=1+(RNG()*2|0);for(let k=0;k<n;k++){const p=ring[RNG()*ring.length|0],t=rr(.2,.45);
    box('roofbox',cx+(p[0]-cx)*t,h+1.3,cz+(p[1]-cz)*t,rr(3,5),2.6,rr(3,5))}}}

/* trees & lamps from the original scene */
function tree(x,z,mk){const s=rr(.85,1.25);
  if(mk==='pine'){add(U.trunk,'trunk',x,1*s,z,{s:[.32*s,2*s,.32*s]});add(U.cone,'pine',x,3.6*s,z,{s:[3.2*s,4.4*s,3.2*s],ry:rr(0,3)});add(U.cone,'pine',x,5.6*s,z,{s:[2.2*s,3*s,2.2*s],ry:rr(0,3)});return}
  add(U.trunk,'trunk',x,1.5*s,z,{s:[.34*s,3*s,.34*s]});
  for(let k=0;k<3;k++){const a=rr(0,6.3);add(U.trunk,'trunk',x+Math.cos(a)*.5*s,3.4*s,z+Math.sin(a)*.5*s,{s:[.12*s,1.6*s,.12*s],rx:Math.sin(a)*.5,rz:-Math.cos(a)*.5})}
  blob(mk,x,4.1*s,z,1.8*s);blob(mk,x+rr(-.8,.8),5.1*s,z+rr(-.8,.8),1.3*s);if(RNG()<.6)blob(mk,x+rr(-1.1,1.1),3.8*s,z+rr(-1.1,1.1),1.2*s)}
function blob(mk,cx,cy,cz,r){const lk=mk==='crownA'?'leafA':'leafB';add(pick(U.crowns),mk,cx,cy,cz,{s:[r*.7,r*.62,r*.7],ry:rr(0,6)});
  const n=Math.round(r*11);for(let k=0;k<n;k++){const th=rr(0,PI*2),u=rr(-.7,1),rad=r*rr(.55,1),sq=Math.sqrt(1-u*u),nx=sq*Math.cos(th),ny=u,nz=sq*Math.sin(th),sz=r*rr(.6,.9);
    add(U.plane,lk,cx+nx*rad,cy+ny*rad*.85,cz+nz*rad,{rx:rr(0,6.3),ry:rr(0,6.3),rz:rr(0,6.3),s:[sz,sz,1],nrm:[nx,ny*.6+.4,nz]})}}
function lamp(x,z,nx,nz){const ry=yawOf(nx,nz);add(U.cyl,'metal',x,3.25,z,{s:[.16,6.5,.16]});
  add(U.box,'metal',x+nx*.6,6.45,z+nz*.6,{ry,s:[1.3,.08,.08]});add(U.box,'lampHead',x+nx*1.2,6.35,z+nz*1.2,{ry,s:[.6,.14,.3]});
  add(U.disc,'pool',x+nx*1.2,.3,z+nz*1.2,{rx:-PI/2,s:[9,9,1]});GLP.push(x+nx*1.2,6.2,z+nz*1.2)}
const crownCity=()=>RNG()<.75?'crownA':'crownB';
function inPoly(x,z,ring){let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])c=!c}return c}

/* extra materials for the map scene */
{const gt=TX.grass.clone();gt.needsUpdate=true;gt.repeat.set(5000/7,5000/7);MT.ground=SM(0xffffff,{map:gt})}
MT.grass2=SM(0xffffff,{map:TX.grass});MT.path=SM(0xd9cfbf,{map:TX.paver});
/* Korean sidewalk blocks: running-bond rectangles in grey-red/brown, clearly apart from asphalt and snow */
TX.blocks=cvs(256,256,(g)=>{g.fillStyle='#6f625b';g.fillRect(0,0,256,256);const C=['#a08c82','#968278','#ab9a90','#8c7a72','#9e8f87','#b0a49b','#948780','#a5897d'];
  for(let r=0;r<8;r++)for(let c=-1;c<5;c++){const x=c*64+(r%2?32:0)+2,y=r*32+2;g.fillStyle=C[(r*7+c*3+12)%C.length];g.fillRect(x,y,60,28);
    g.fillStyle='rgba(255,255,255,.07)';g.fillRect(x,y,60,3);g.fillStyle='rgba(0,0,0,.08)';g.fillRect(x,y+25,60,3)}
  noise(g,256,256,1600,['rgba(0,0,0,.07)','rgba(255,255,255,.06)'],2)});
MT.walk.map=TX.blocks;MT.walk.color.set(0xffffff);MT.walk.needsUpdate=true;
MT.curb.color.copy(lin(0xa8a49c));MT.curb.map=TX.asph;MT.curb.needsUpdate=true;
MT.water=SM(0x2f5e74,{roughness:.08,metalness:.25});
MT.subway=SM(0x1f8a5b,{emissive:lin(0x1f8a5b),emissiveIntensity:.3});
for(const k of ['conc','grass2','f1','water'])Object.assign(MT[k],{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
for(const k of ['road','path','yel','paint'])Object.assign(MT[k],{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
for(const k of ['walk','curb'])Object.assign(MT[k],{polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
['grass2','path','water','ground'].forEach(k=>NOCAST.add(k));
{const base=applyLook;applyLook=function(){base();const e=SEA[S.sea];
  if(S.sea==='winter'){MT.ground.color.copy(lin(0xc9cfd2));MT.grass2.color.copy(lin(0xdde3e6))}else{MT.ground.color.copy(lin(e.grass)).multiplyScalar(.78);MT.grass2.color.copy(lin(e.grass))}
  MT.water.color.copy(lin(S.sea==='winter'?0x3e6878:0x2f5e74));MT.water.envMapIntensity=1}}
