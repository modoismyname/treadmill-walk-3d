/* 트레드밀 3D 걷기: 역 고르기 → 도보 경로 → 걸으면서 지도 조각을 받아 3D 거리를 세운다. */
const API={
  overpass:['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'],
  osrm:'https://routing.openstreetmap.de/routed-foot/route/v1/driving/',
  tilejson:'https://tiles.openfreemap.org/planet'
};
const REGIONS=[
  {id:'sudo',name:'수도권',bb:[36.75,126.35,38.0,127.75]},
  {id:'busan',name:'부산',bb:[35.0,128.75,35.45,129.3]},
  {id:'daegu',name:'대구',bb:[35.65,128.35,36.05,128.85]},
  {id:'gwangju',name:'광주',bb:[35.05,126.7,35.3,127.0]},
  {id:'daejeon',name:'대전',bb:[36.25,127.25,36.45,127.5]}];

/* ---------- state ---------- */
const mon=new Date().getMonth();
const S={goal:30,done:false,sp:7,kpl:1,inc:0,cfg:2,mini:'near',scene:'city',tod:'day',sea:mon<2||mon===11?'winter':mon<5?'spring':mon<8?'summer':'autumn',
  bob:true,shd:true,back:true,run:false,t:0,d:0,el:0,st:0,dir:1,pos:0,region:'sudo'};
const KEYS=['nocar','cfg','mini','goal','sp','kpl','inc','tod','sea','bob','shd','back','dir','pos','region','t','d','el','st'];
const store={get(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}};
{const o=store.get('tw3d')||{};const old=!(o.cfg>=2);for(const k of KEYS)if(k in o&&!(old&&(k==='sp'||k==='inc'||k==='kpl'||k==='cfg')))S[k]=o[k]}
const save=()=>{const o={};for(const k of KEYS)o[k]=S[k];store.set('tw3d',o)};
const G=()=>S.inc/100;
R.shadowMap.enabled=S.shd;sun.castShadow=S.shd;

/* ---------- network ---------- */
async function getJSON(url,opt,ms){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms||30000);
  try{const r=await fetch(url,Object.assign({signal:c.signal},opt||{}));if(!r.ok)throw new Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(t)}}
async function overpass(q){const errs=[];
  for(const u of API.overpass){const c=new AbortController(),t=setTimeout(()=>c.abort(),150000);
    try{const r=await fetch(u,{method:'POST',body:'data='+encodeURIComponent(q),headers:{'Content-Type':'application/x-www-form-urlencoded'},signal:c.signal});const txt=await r.text();
      if(r.ok&&txt.trim().startsWith('{')){const j=JSON.parse(txt);if(j.remark&&!(j.elements||[]).length)throw new Error(j.remark.slice(0,120));return j}
      throw new Error(r.status+' '+txt.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,160))}
    catch(e){errs.push(new URL(u).host+': '+e.message)}finally{clearTimeout(t)}}
  throw new Error(errs.join(' / '))}
let TILEURL=null;
async function tileUrl(){if(TILEURL)return TILEURL;const j=await getJSON(API.tilejson,null,20000);TILEURL=j.tiles[0];return TILEURL}
async function getTile(x,y){const u=(await tileUrl()).replace('{z}',14).replace('{x}',x).replace('{y}',y);
  const r=await fetch(u);if(r.status===204||r.status===404)return null;if(!r.ok)throw new Error('tile '+r.status);let buf=await r.arrayBuffer();
  const b=new Uint8Array(buf);if(b[0]===0x1f&&b[1]===0x8b&&typeof DecompressionStream!=='undefined')buf=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return mvtDecode(buf)}

/* ---------- stations by region (OpenStreetMap route relations, cached) ---------- */
const norm=n=>(n||'').replace(/\s*\(.*?\)\s*/g,'').replace(/역$/,'').trim();
async function loadRegion(id){const reg=REGIONS.find(r=>r.id===id);const cached=store.get('tw3d-reg-'+id);
  if(cached&&cached.v===2&&Date.now()-cached.t<30*864e5)return cached.lines;
  const [s,w,n,e]=reg.bb;
  const sel=`rel["route"~"^(subway|light_rail|monorail)$"](${s},${w},${n},${e});rel["route"="train"]["name"~"전철|호선|경전철"](${s},${w},${n},${e});`;
  const q=`[out:json][timeout:150];(${sel})->.r;.r out body;node(r.r)[name];out;way(r.r)[name];out center;`;
  const j=await overpass(q);const N=new Map(),W=new Map(),rels=[];
  for(const el of j.elements){if(el.type==='node')N.set(el.id,el);else if(el.type==='way')W.set(el.id,el);else if(el.type==='relation')rels.push(el)}
  const groups=new Map();
  for(const r of rels){const t=r.tags||{};let label=(t.name||t.ref||'').split(/[:(]/)[0].trim();if(!label||/KTX|SRT|ITX|무궁화|새마을|누리로/.test(t.name||''))continue;
    const st=[];for(const m of r.members||[]){if(!/^(stop|platform)/.test(m.role||''))continue;const el=m.type==='node'?N.get(m.ref):m.type==='way'?W.get(m.ref):null;if(!el||!el.tags)continue;
      const nm=norm(el.tags['name:ko']||el.tags.name);if(!nm)continue;const lat=el.lat!=null?el.lat:el.center&&el.center.lat,lon=el.lon!=null?el.lon:el.center&&el.center.lon;if(lat==null)continue;
      if(st.length&&st[st.length-1][0]===nm)continue;st.push([nm,+lat.toFixed(6),+lon.toFixed(6)])}
    if(st.length<2)continue;const g=groups.get(label)||{name:label,colour:t.colour||'',st:[],extra:[]};
    if(st.length>g.st.length){const old=g.st;g.st=st;for(const x of old)if(!g.st.some(y=>y[0]===x[0])&&!g.extra.some(y=>y[0]===x[0]))g.extra.push(x)}
    else for(const x of st)if(!g.st.some(y=>y[0]===x[0])&&!g.extra.some(y=>y[0]===x[0]))g.extra.push(x);
    if(!g.colour&&t.colour)g.colour=t.colour;groups.set(label,g)}
  const lines=[...groups.values()].sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true}));
  store.set('tw3d-reg-'+id,{v:2,t:Date.now(),lines});return lines}

/* ---------- picker UI ---------- */
const P={lines:null,line:null,field:'a',a:null,b:null,route:null};
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])}
function openPicker(){$('pick').hidden=false;$('panel').hidden=true;document.body.classList.add('picking');renderRegions();
  if(!P.lines)selectRegion(S.region);else renderLines()}
function closePicker(){if(!RT){toast('먼저 걸을 구간을 골라 주세요',2500);return}$('pick').hidden=true;document.body.classList.remove('picking')}
function renderRegions(){$('regs').innerHTML=REGIONS.map(r=>`<button data-reg="${r.id}" aria-pressed="${r.id===S.region}">${r.name}</button>`).join('');
  $('regs').querySelectorAll('button').forEach(b=>b.onclick=()=>selectRegion(b.dataset.reg))}
async function selectRegion(id){S.region=id;save();renderRegions();P.lines=null;P.line=null;
  $('lines').innerHTML='';$('stlist').innerHTML='<p class="note">노선 정보를 받는 중… 처음 한 번은 10~30초 걸려요.</p>';
  try{const ls=await loadRegion(id);if(S.region!==id)return;P.lines=ls;P.line=ls[0]||null;renderLines()}
  catch(e){if(S.region!==id)return;$('stlist').innerHTML='<p class="note">노선 정보를 받지 못했어요. 인터넷 연결을 확인하고 지역을 다시 눌러 주세요. ('+esc(e.message)+')</p>'}}
function renderLines(){if(!P.lines)return;
  $('lines').innerHTML=P.lines.map((l,i)=>`<button data-li="${i}" aria-pressed="${l===P.line}" style="--lc:${esc(l.colour||'#8a96a0')}"><i></i>${esc(l.name)}</button>`).join('');
  $('lines').querySelectorAll('button').forEach(b=>b.onclick=()=>{P.line=P.lines[+b.dataset.li];$('q').value='';renderLines()});
  renderStations()}
function renderStations(){const q=norm($('q').value);let rows;
  if(q){const seen=new Map();for(const l of P.lines)for(const s of l.st.concat(l.extra))if(s[0].includes(q)){if(!seen.has(s[0]))seen.set(s[0],{s,ls:[]});seen.get(s[0]).ls.push(l)}
    rows=[...seen.values()].slice(0,60).map(({s,ls})=>({s,c:ls[0].colour,sub:ls.map(l=>l.name).join(' · ')}))}
  else if(P.line)rows=P.line.st.map(s=>({s,c:P.line.colour})).concat(P.line.extra.length?[{sep:'지선·기타 역'}]:[],P.line.extra.map(s=>({s,c:P.line.colour})));
  else rows=[];
  $('stlist').innerHTML=rows.length?'<ol class="map">'+rows.map(r=>r.sep?`<li class="sep">${r.sep}</li>`:`<li style="--lc:${esc(r.c||'#8a96a0')}"><button data-st="${esc(r.s[0])}" data-lat="${r.s[1]}" data-lon="${r.s[2]}" class="${P.a&&P.a.n===r.s[0]?'sa':P.b&&P.b.n===r.s[0]?'sb':''}"><i></i><span>${esc(r.s[0])}</span>${r.sub?`<small>${esc(r.sub)}</small>`:''}${P.a&&P.a.n===r.s[0]?'<em>출발</em>':P.b&&P.b.n===r.s[0]?'<em>도착</em>':''}</button></li>`).join('')+'</ol>':'<p class="note">'+(q?'그런 역을 찾지 못했어요.':'노선을 골라 주세요.')+'</p>';
  $('stlist').querySelectorAll('button[data-st]').forEach(b=>b.onclick=()=>pickStation({n:b.dataset.st,lat:+b.dataset.lat,lon:+b.dataset.lon}))}
function pickStation(st){P[P.field]=st;if(P.field==='a')P.field='b';showEnds();renderStations()}
function showEnds(){$('ea').innerHTML='<span>출발역</span><b>'+(P.a?esc(P.a.n):'고르기')+'</b>';$('eb').innerHTML='<span>도착역</span><b>'+(P.b?esc(P.b.n):'고르기')+'</b>';
  $('ea').setAttribute('aria-pressed',P.field==='a');$('eb').setAttribute('aria-pressed',P.field==='b');
  $('pgo').disabled=!(P.a&&P.b&&P.a.n!==P.b.n);$('psum').textContent=P.a&&P.b&&P.a.n===P.b.n?'출발역과 도착역이 같아요.':''}
$('ea').onclick=()=>{P.field='a';showEnds()};$('eb').onclick=()=>{P.field='b';showEnds()};
$('q').addEventListener('input',renderStations);
$('pclose').onclick=closePicker;
$('pgo').onclick=async()=>{if(!(P.a&&P.b))return;$('pgo').disabled=true;$('psum').textContent='걷는 길을 찾는 중…';
  try{const u=API.osrm+`${P.a.lon},${P.a.lat};${P.b.lon},${P.b.lat}?overview=full&geometries=geojson`;const j=await getJSON(u,null,30000);
    if(!j.routes||!j.routes.length)throw new Error(j.code||'경로 없음');const r=j.routes[0];
    const coords=r.geometry.coordinates.map(c=>[+c[0].toFixed(6),+c[1].toFixed(6)]);
    const saved={a:P.a,b:P.b,coords,dist:r.distance};store.set('tw3d-route',saved);
    S.dir=1;S.pos=0;save();$('pick').hidden=true;document.body.classList.remove('picking');setupRoute(saved);
    const kmh=S.sp*S.kpl;toast(`${P.a.n} → ${P.b.n} 걷는 길 ${(r.distance/1000).toFixed(1)}km · 지금 속도로 약 ${fmtMin(r.distance/1000/kmh*60)}`,6000)}
  catch(e){$('psum').textContent='길을 찾지 못했어요. 잠시 뒤 다시 눌러 주세요. ('+e.message+')'}
  finally{$('pgo').disabled=false}};
const fmtMin=m=>m>=60?Math.floor(m/60)+'시간 '+Math.round(m%60)+'분':Math.round(m)+'분';

/* ---------- route geometry & streaming ---------- */
let RT=null;               // current route
const STEP=3;              // metres between route samples
let O={lat:0,lon:0},KX=1,KZ=110574;
const toLocal=(lon,lat)=>[(lon-O.lon)*KX,-(lat-O.lat)*KZ];
const toLL=(x,z)=>[O.lon+x/KX,O.lat-z/KZ];
const lon2t=lon=>(lon+180)/360*16384,lat2t=lat=>{const r=lat*PI/180;return(1-Math.log(Math.tan(r)+1/Math.cos(r))/PI)/2*16384};
let ground=null;
function setupRoute(saved){teardown();
  const c=saved.coords;O={lon:c[0][0],lat:c[0][1]};KX=Math.cos(O.lat*PI/180)*111320;
  let pts=c.map(p=>toLocal(p[0],p[1]));
  // densify to STEP metres
  const F0=frameOf(pts),L=F0[F0.length-1].s,n=Math.max(2,Math.floor(L/STEP)+1),dense=[];
  for(let i=0;i<n;i++){const a=atF(F0,Math.min(L,i*STEP));dense.push([a.x,a.z])}
  for(let k=0;k<2;k++)for(let i=1;i<dense.length-1;i++){dense[i]=[(dense[i-1][0]+2*dense[i][0]+dense[i+1][0])/4,(dense[i-1][1]+2*dense[i][1]+dense[i+1][1])/4]}
  const F=frameOf(dense),N=F.length,len=F[N-1].s;
  RT={saved,F,N,len,w:new Float32Array(N),one:new Int8Array(N),rc:new Float32Array(N),cr:new Uint8Array(N),br:new Uint8Array(N),plR:new Float32Array(N),pwR:new Float32Array(N),pdR:new Int8Array(N),plL:new Float32Array(N),pwL:new Float32Array(N),pdL:new Int8Array(N),side:new Int8Array(N),comp:new Uint8Array(N),o:new Float32Array(N),ready:new Uint8Array(N),
    tileOf:new Array(N),tiles:new Map(),chunks:new Map(),c50:new Set(),c100:new Set(),roadIdx:new Map(),xings:new Map(),nameIdx:new Map(),signs:new Map(),fw:new Float32Array(N),frc:new Float32Array(N),fone:new Int8Array(N),loadingN:0,builtN:0};
  /* route points by 10 m cell, so bridge railings can leave a gap where the walk passes under/over a bridge */
  RT.rIdx=new Map();for(let i=0;i<N;i++){const k=Math.floor(F[i].x/10)+','+Math.floor(F[i].z/10);let arr=RT.rIdx.get(k);if(!arr)RT.rIdx.set(k,arr=[]);arr.push(i)}
  // corridor cells & tile plan
  for(let i=0;i<N;i+=4){const p=F[i];
    for(let a=-7;a<=7;a++)for(let b=-7;b<=7;b++){if(a*a+b*b>49)continue;RT.c50.add((Math.floor(p.x/50)+a)+','+(Math.floor(p.z/50)+b))}
    for(let a=-5;a<=5;a++)for(let b=-5;b<=5;b++){if(a*a+b*b>25)continue;RT.c100.add((Math.floor(p.x/100)+a)+','+(Math.floor(p.z/100)+b))}}
  for(let i=0;i<N;i++){const p=F[i],[lon,lat]=toLL(p.x,p.z);RT.tileOf[i]=(lon2t(lon)|0)+'/'+(lat2t(lat)|0);
    if(i%8)continue;const [l0,t0]=toLL(p.x-480,p.z-480),[l1,t1]=toLL(p.x+480,p.z+480);
    for(let tx=lon2t(l0)|0;tx<=(lon2t(l1)|0);tx++)for(let ty=lat2t(t0)|0;ty<=(lat2t(t1)|0);ty++){const k=tx+'/'+ty;let t=RT.tiles.get(k);
      if(!t){t={k,x:tx,y:ty,minS:p.s,maxS:p.s,state:0,group:null};RT.tiles.set(k,t)}t.minS=Math.min(t.minS,p.s);t.maxS=Math.max(t.maxS,p.s)}}
  if(!ground){ground=new THREE.Mesh(new THREE.PlaneGeometry(5000,5000),MT.ground);ground.rotation.x=-PI/2;ground.receiveShadow=true;scene.add(ground)}
  if(S.pos>len)S.pos=0;yaw=null;camO=null;
  const [A,B]=ends();$('rlabel').textContent=A+' → '+B;stats();marks();
  people.forEach(p=>{p.visible=true;placeP(p,true)});CARS.forEach(k=>k.visible=false);XCARS.forEach(k=>{k.visible=false;k.userData.x=null});
  READY=false;$('go').disabled=true;loadStatus(true);
  window.TW={S,RT}}
function teardown(){if(!RT)return;clearSigns();for(const t of RT.tiles.values())dropGroup(t.group);for(const c of RT.chunks.values())dropGroup(c);RT=null}
const ends=()=>{const s=RT.saved;return S.dir>0?[s.a.n,s.b.n]:[s.b.n,s.a.n]};
const pathS=()=>RT?(S.dir>0?S.pos:RT.len-S.pos):0;

/* job queue: one builder at a time, sliced so walking never stutters */
const JOBS=[];let jobRunning=false;
function job(fn){JOBS.push(fn);if(!jobRunning)runJobs()}
async function runJobs(){jobRunning=true;while(JOBS.length){const fn=JOBS.shift();try{await fn()}catch(e){console.error(e)}}jobRunning=false}
let sliceT=0;const slice=async()=>{if(performance.now()-sliceT>7){await new Promise(r=>setTimeout(r,0));sliceT=performance.now()}};

const RW={motorway:20,trunk:16,primary:14,secondary:11,tertiary:9,minor:6,service:4,busway:7,track:3,path:2.4};
const VEH=new Set(['motorway','trunk','primary','secondary','tertiary','minor','service','busway']);
async function loadTile(t){t.state=1;RT.loadingN++;const rt=RT;
  let layers=null;try{layers=await getTile(t.x,t.y)}catch(e){console.warn(e);if(RT===rt){t.state=0;RT.loadingN--;t.retry=performance.now()+4000}return}
  if(RT!==rt)return;
  job(async()=>{if(RT!==rt)return;sliceT=performance.now();beginBuild();RNG=mulberry(t.x*7919+t.y);
    if(layers)await buildTile(t,layers);const g=endBuild();
    if(RT!==rt||t.state!==1){dropGroup(g);return}
    t.group=g;scene.add(g);t.state=2;RT.loadingN--;RT.builtN++;computeOffsets()})}
function tp(t,L){const ext=L.extent||4096,n=16384;return(px,py)=>{const X=(t.x+px/ext)/n,Y=(t.y+py/ext)/n,lon=X*360-180,lat=Math.atan(Math.sinh(PI*(1-2*Y)))*180/PI;return toLocal(lon,lat)}}
const inC=(set,c,x,z)=>set.has(Math.floor(x/c)+','+Math.floor(z/c));
function bboxNear(ring){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const p of ring){if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<z0)z0=p[1];if(p[1]>z1)z1=p[1]}
  for(let a=Math.floor(x0/100);a<=Math.floor(x1/100);a++)for(let b=Math.floor(z0/100);b<=Math.floor(z1/100);b++)if(RT.c100.has(a+','+b))return true;return false}
async function buildTile(t,layers){
  const polys=(name,fn)=>{const L=layers[name];if(!L)return[];const P=tp(t,L),out=[];for(const f of L.features){if(f.type!==3)continue;
    for(const g of mvtPolygons(f.parts)){const rings=g.map(r=>r.map(p=>P(p[0],p[1])));out.push({props:f.props,rings})}}return out};
  t.mm={b:[],w:[],r:[]};
  for(const p of polys('water'))if(bboxNear(p.rings[0])){flatPoly('water',p.rings[0],p.rings.slice(1),.07,30);t.mm.w.push(mmItem(p.rings[0]))}
  await slice();
  for(const name of ['landuse','landcover','park']){for(const p of polys(name)){const c=p.props.class||'',sub=p.props.subclass||'';if(!bboxNear(p.rings[0]))continue;
      let mk=null,trees=0;
      if(name==='park'||/grass|park|garden|recreation|meadow|village_green/.test(c+sub)){mk='grass2';trees=1}
      else if(/wood|forest|scrub/.test(c+sub)){mk='grass2';trees=3}
      else if(/residential|commercial|retail|industrial|school|university|college|hospital|railway|parking|kindergarten/.test(c)){mk='conc'}
      if(!mk)continue;flatPoly(mk,p.rings[0],p.rings.slice(1),mk==='conc'?.03:.05,mk==='conc'?7:6);
      if(trees){const r=p.rings[0];let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const q of r){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);z0=Math.min(z0,q[1]);z1=Math.max(z1,q[1])}
        const want=Math.min(trees===3?50:20,((x1-x0)*(z1-z0))/(trees===3?150:400)|0);let put=0,tries=0;
        while(put<want&&tries<want*6){tries++;const x=rr(x0,x1),z=rr(z0,z1);if(inC(RT.c50,50,x,z)&&inPoly(x,z,r)){tree(x,z,trees===3&&RNG()<.5?'pine':crownCity());put++}}}
      await slice()}}
  const TL=layers.transportation;if(TL){const P=tp(t,TL),LS=[];
    /* pass 1: collect road lines and index vehicle segments (so sidewalks can stop where another road crosses) */
    TL.features.forEach((f,fi)=>{if(f.type!==2)return;const pr=f.props,c=pr.class;if(!(c in RW)||pr.brunnel==='tunnel'||pr.indoor)return;
      const one=pr.oneway===1||pr.oneway===-1;let w=RW[c];if(one&&w>=9)w=w*.55;if(c==='path'&&pr.subclass==='pedestrian')w=6;
      f.parts.forEach((part,pi)=>{let pts=part.map(p=>P(p[0],p[1]));if(pts.length<2)return;if(pr.oneway===-1)pts.reverse();
        if(!pts.some(p=>inC(RT.c100,100,p[0],p[1])))return;const rid=t.k+':'+fi+':'+pi,bridge=pr.brunnel==='bridge',up=bridge||(+pr.layer||0)>0||pr.ramp===1||pr.ramp===true;LS.push({c,w,one,pts,rid,bridge:pr.brunnel==='bridge'});
        if(VEH.has(c))for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],seg={ax:a[0],az:a[1],bx:b[0],bz:b[1],w,one,rid,c,bridge,up};
          const cx=Math.floor(Math.min(a[0],b[0])/25),cx2=Math.floor(Math.max(a[0],b[0])/25),cz=Math.floor(Math.min(a[1],b[1])/25),cz2=Math.floor(Math.max(a[1],b[1])/25);
          for(let u=cx;u<=cx2;u++)for(let v=cz;v<=cz2;v++){const k=u+','+v;let arr=RT.roadIdx.get(k);if(!arr){arr=[];RT.roadIdx.set(k,arr)}arr.push(seg)}}})});
    /* pass 2: draw */
    let n=0;for(const L of LS){const {c,w,one,pts}=L;t.mm.r.push(Object.assign(mmItem(pts),{w}));
      if(c==='path'){ribbon('path',pts,0,w,.11,2);continue}
      const y=c==='motorway'||c==='trunk'?.13:.1;ribbon('road',pts,0,w,y,5);
      if(w>=5.5&&c!=='service'){ribbon('paint',pts,w/2-.3,.14,y+.012,1);ribbon('paint',pts,-(w/2-.3),.14,y+.012,1)}
      if(w>=9){if(one){const nl=Math.max(1,Math.round(w/3.4));for(let k=1;k<nl;k++)dashes('paint',pts,-w/2+w/nl*k,3,6,y+.012)}
        else{ribbon('yel',pts,-.12,.12,y+.012,1);ribbon('yel',pts,.12,.12,y+.012,1);const nl=Math.max(1,Math.round(w/2/3.4));for(let k=1;k<nl;k++){dashes('paint',pts,w/2/nl*k,3,6,y+.012);dashes('paint',pts,-w/2/nl*k,3,6,y+.012)}}}
      const big=/primary|secondary|tertiary|trunk/.test(c),sw=big?4:c==='minor'?2:0;
      if(sw)for(const sd of one?[1]:[1,-1])for(const run of sideRuns(L,sd,sw)){const o=sd*(w/2+sw/2);
        ribbon('walk',run,o,sw,SWH,1.4);ribbon('curb',run,sd*(w/2+.12),.24,SWH+.01,1);wall('curb',run,sd*w/2,y,SWH+.01,-sd);wall('curb',run,sd*(w/2+sw),0,SWH,sd)}
      if(L.bridge&&big){const F=frameOf(pts),o=w/2+4.05,tot=F[F.length-1].s;for(let s=0;s<tot;s+=2.4){const a=atF(F,s),b=atF(F,Math.min(s+2.4,tot));
        if(railCut(a.x+a.nx*o,a.z+a.nz*o,a.dx,a.dz)||railCut(b.x+b.nx*o,b.z+b.nz*o,a.dx,a.dz))continue;
        add(U.box,'metal',a.x+a.nx*o,.7+SWH,a.z+a.nz*o,{s:[.08,1.1,.08]});boxAlong('metal',a.x+a.nx*o,a.z+a.nz*o,b.x+b.nx*o,b.z+b.nz*o,1.25+SWH,.08,.08)}}
      if(++n%20===0)await slice()}}
  /* road names (for the direction signs before intersections) */
  const NL=layers.transportation_name;if(NL){const P=tp(t,NL);for(const f of NL.features){if(f.type!==2)continue;const nm=f.props['name:ko']||f.props.name;if(!nm)continue;
    for(const part of f.parts){const pts=part.map(p=>P(p[0],p[1]));if(!pts.some(p=>inC(RT.c100,100,p[0],p[1])))continue;
      for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],seg={ax:a[0],az:a[1],bx:b[0],bz:b[1],name:nm,c:f.props.class};
        for(let u=Math.floor(Math.min(a[0],b[0])/25);u<=Math.floor(Math.max(a[0],b[0])/25);u++)for(let v=Math.floor(Math.min(a[1],b[1])/25);v<=Math.floor(Math.max(a[1],b[1])/25);v++){const k=u+','+v;let arr=RT.nameIdx.get(k);if(!arr)RT.nameIdx.set(k,arr=[]);arr.push(seg)}}}}}
  const BL=layers.building;if(BL){const P=tp(t,BL);let k=0;
    for(const f of BL.features){if(f.type!==3)continue;const pr=f.props;if(pr.hide_3d||(pr.render_min_height||0)>2)continue;
      for(const g of mvtPolygons(f.parts)){const ring=g[0].map(p=>P(p[0],p[1]));if(ring.length>3&&Math.hypot(ring[0][0]-ring[ring.length-1][0],ring[0][1]-ring[ring.length-1][1])<.01)ring.pop();
        let cx=0,cz=0;for(const p of ring){cx+=p[0];cz+=p[1]}cx/=ring.length;cz/=ring.length;if(!inC(RT.c50,50,cx,cz))continue;
        let area=0,lmax=0;for(let i=0;i<ring.length;i++){const p=ring[i],q=ring[(i+1)%ring.length];area+=p[0]*q[1]-q[0]*p[1];lmax=Math.max(lmax,Math.hypot(q[0]-p[0],q[1]-p[1]))}area=Math.abs(area)/2;if(area<12)continue;
        const seed=(Math.round(cx*7)*73856093)^(Math.round(cz*7)*19349663);RNG=mulberry(seed);
        let h=+pr.render_height||0;const unknown=!h||Math.abs(h-5)<.01;const slim=lmax*lmax/area>3.2;
        if(unknown){if(area<60)h=rr(3,6);else if(slim&&area>350)h=Math.round(rr(12,22))*2.9+2;else if(area>3000)h=Math.round(rr(3,7))*3.6;else h=Math.round(rr(2,5))*3.2}
        const kind=h>28?(area>2600&&!slim?'o':'a'):(area<130&&h<8?'h':'c');building(kind,h,ring,seed>>>0);t.mm.b.push(mmItem(ring));
        if(++k%25===0)await slice()}}}}

/* a bridge that crosses the walking route (the world is flat, so its railing would fence the walk off): leave the railing out near the route */
function railCut(x,z,dx,dz){const cx=Math.floor(x/10),cz=Math.floor(z/10);let best=null,bd=12;
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const arr=RT.rIdx.get((cx+a)+','+(cz+b));if(arr)for(const i of arr){const p=RT.F[i],d=Math.hypot(p.x-x,p.z-z);if(d<bd){bd=d;best=i}}}
  if(best==null)return false;const p=RT.F[best];return Math.abs(p.nz*dx-p.nx*dz)<.85} /* route tangent is (nz,-nx); not parallel = crossing */
const SWH=.25;   // sidewalk top, 15 cm above the road
function sideRuns(L,sd,sw){const F=frameOf(L.pts),tot=F[F.length-1].s,runs=[];let cur=null;
  for(let s=0;s<=tot+.01;s+=2){const a=atF(F,Math.min(s,tot)),o=sd*(L.w/2+sw/2),x=a.x+a.nx*o,z=a.z+a.nz*o;let blocked=false;
    for(const g of segsNear(x,z,1)){if(g.rid===L.rid)continue;if(segDist(x,z,g)<g.w/2+sw/2-.2){blocked=true;break}}
    if(!blocked){if(!cur){cur=[];runs.push(cur)}cur.push([a.x,a.z])}else cur=null}
  return runs.filter(r=>r.length>1)}
/* sidewalk offset: which side of the road the walker uses, kept smooth along the route */
function computeOffsets(){if(!RT)return;const F=RT.F,N=RT.N;let changed=false;
  for(let i=0;i<N;i++){if(RT.comp[i])continue;const t=RT.tiles.get(RT.tileOf[i]);if(!t||t.state!==2)continue;
    const p=F[i],tx=p.nz,tz=-p.nx;let best=null,bd=1e9;
    for(const s of segsNear(p.x,p.z,1)){const d=segDist(p.x,p.z,s),sl=Math.hypot(s.bx-s.ax,s.bz-s.az)||1,dot=Math.abs(((s.bx-s.ax)*tx+(s.bz-s.az)*tz)/sl);
      if(dot>.7&&d<Math.max(3.5,s.w*.35)&&d<bd){bd=d;best=s}}
    if(best){RT.w[i]=best.w;RT.br[i]=best.bridge?1:0;{const dx=best.bx-best.ax,dz=best.bz-best.az,l2=dx*dx+dz*dz||1;let t=((p.x-best.ax)*dx+(p.z-best.az)*dz)/l2;t=Math.max(0,Math.min(1,t));RT.rc[i]=(best.ax+dx*t-p.x)*p.nx+(best.az+dz*t-p.z)*p.nz}const bl=Math.hypot(best.bx-best.ax,best.bz-best.az)||1;RT.one[i]=best.one?(((best.bx-best.ax)*tx+(best.bz-best.az)*tz)/bl>0?1:-1):0;
      /* nearest parallel carriageway on each side (the other half of a divided road) */
      let bR=46,bL=-46;for(const s of segsNear(p.x,p.z,2)){if(s===best||!(s.w>=5))continue;const sl=Math.hypot(s.bx-s.ax,s.bz-s.az)||1,dt=((s.bx-s.ax)*tx+(s.bz-s.az)*tz)/sl;if(Math.abs(dt)<.85)continue;
        const dx=s.bx-s.ax,dz=s.bz-s.az,l2=dx*dx+dz*dz||1;let t=((p.x-s.ax)*dx+(p.z-s.az)*dz)/l2;if(t<0||t>1)continue;const lat=(s.ax+dx*t-p.x)*p.nx+(s.az+dz*t-p.z)*p.nz;
        if(Math.abs(lat)<best.w/2+s.w/2-.5)continue;const d=s.one?(dt>0?1:-1):0;
        if(lat>0&&lat<bR){bR=lat;RT.plR[i]=lat;RT.pwR[i]=s.w;RT.pdR[i]=d}if(lat<0&&lat>bL){bL=lat;RT.plL[i]=lat;RT.pwL[i]=s.w;RT.pdL[i]=d}}
      const off=best.w/2+2.2,cl=[];
      for(const sd of [1,-1]){const qx=p.x+p.nx*off*sd,qz=p.z+p.nz*off*sd;let m=30;
        for(const s of segsNear(qx,qz,2)){if(segDist(p.x,p.z,s)<best.w/2+.6)continue;m=Math.min(m,segDist(qx,qz,s)-s.w/2)}cl.push(m)}
      RT.side[i]=RT.one[i]?RT.one[i]:(cl[0]>=cl[1]-.5?1:-1)} /* one-way carriageway: the sidewalk is on its traffic's right (Korea drives on the right), never the median side */else{RT.w[i]=0;RT.side[i]=0;
      /* the route follows its own footway: still note the road running beside it, so cars drive there */
      let fb=null,fl=0,fdir=0,fd=1e9;for(const s of segsNear(p.x,p.z,1)){if(!(s.w>=5)||s.up||s.c==='motorway')continue;const sl=Math.hypot(s.bx-s.ax,s.bz-s.az)||1,dt=((s.bx-s.ax)*tx+(s.bz-s.az)*tz)/sl;if(Math.abs(dt)<.85)continue;
        const dx=s.bx-s.ax,dz=s.bz-s.az,l2=dx*dx+dz*dz||1,tt=((p.x-s.ax)*dx+(p.z-s.az)*dz)/l2;if(tt<0||tt>1)continue;const lat=(s.ax+dx*tt-p.x)*p.nx+(s.az+dz*tt-p.z)*p.nz,a=Math.abs(lat);
        if(a<s.w/2+1.2||a>s.w/2+12||a>=fd)continue;fd=a;fb=s;fl=lat;fdir=dt>0?1:-1}
      RT.fw[i]=fb?fb.w:0;RT.frc[i]=fl;RT.fone[i]=fb&&fb.one?fdir:0}
    RT.comp[i]=1;changed=true}
  if(changed)smoothOffsets()}
function segsNear(x,z,r){const out=[],cx=Math.floor(x/25),cz=Math.floor(z/25),seen=new Set();for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){const arr=RT.roadIdx.get((cx+a)+','+(cz+b));if(arr)for(const s of arr)if(!seen.has(s)){seen.add(s);out.push(s)}}return out}
function segDist(x,z,s){const dx=s.bx-s.ax,dz=s.bz-s.az,l2=dx*dx+dz*dz||1;let t=((x-s.ax)*dx+(z-s.az)*dz)/l2;t=Math.max(0,Math.min(1,t));return Math.hypot(x-(s.ax+dx*t),z-(s.az+dz*t))}
function smoothOffsets(){const N=RT.N,W=25,M=8,raw=new Float32Array(N);
  for(let i=0;i<N;i++){if(!RT.comp[i]||!RT.w[i]){raw[i]=0;continue}let sum=0;
    for(let j=Math.max(0,i-W);j<=Math.min(N-1,i+W);j++)if(RT.comp[j]&&RT.w[j])sum+=RT.side[j];
    const sd=sum>=0?1:-1;raw[i]=sd*(RT.w[i]/2+2.2)}
  for(let i=0;i<N;i++){let sum=0,n=0;for(let j=Math.max(0,i-M);j<=Math.min(N-1,i+M);j++){sum+=raw[j];n++}RT.o[i]=sum/n;
    let ok=1;for(let j=Math.max(0,i-W);j<=Math.min(N-1,i+W);j+=5)if(!RT.comp[j]){ok=0;break}RT.ready[i]=ok}}
function oAt(s){const f=Math.max(0,Math.min(RT.N-1,s/STEP)),i=Math.floor(f),j=Math.min(RT.N-1,i+1),t=f-i;return RT.o[i]*(1-t)+RT.o[j]*t}
function walkPt(s){const a=atF(RT.F,s),o=oAt(s);return{x:a.x+a.nx*o,z:a.z+a.nz*o,a,o}}

/* walk-side dressing, built per 150 m once the offsets there are settled */
const CH=150;
function buildChunk(k){const rt=RT,s0=k*CH,s1=Math.min(RT.len,s0+CH);
  job(async()=>{if(RT!==rt)return;sliceT=performance.now();beginBuild();RNG=mulberry(k*977+13);
    const runs=[],cross=[];let cur=null,cc=null;
    /* pass 1: is the walkway over the asphalt of a road it crosses (not one running alongside)? */
    const SM=[];for(let s=s0;s<=s1+.01;s+=STEP){const ss=Math.min(s,RT.len),w=walkPt(ss),i=Math.min(RT.N-1,Math.round(ss/STEP));let ex=99;
      if(!RT.br[i])for(const g of segsNear(w.x,w.z,1)){if(g.up||g.c==='motorway')continue;const gl=Math.hypot(g.bx-g.ax,g.bz-g.az)||1;const e2=segDist(w.x,w.z,g)-g.w/2;if(Math.abs(((g.bx-g.ax)*w.a.dx+(g.bz-g.az)*w.a.dz)/gl)>.87){if(e2<-.3)ex=Math.min(ex,e2);continue}ex=Math.min(ex,e2)}
      SM.push({ss,w,i,ex,on:ex<1})}
    /* anywhere the walkway touches the asphalt of a road it crosses is a crosswalk; close gaps up to 6 m; a "crossing" longer than 90 m is really a road alongside */
    for(let a=0;a<SM.length;a++)if(!SM[a].on){let b=a;while(b<SM.length&&!SM[b].on)b++;if(a>0&&b<SM.length&&b-a<=2)for(let j=a;j<b;j++)SM[j].on=true;a=b}
    for(let a=0;a<SM.length;a++)if(SM[a].on){let b=a;while(b<SM.length&&SM[b].on)b++;if(b-a>30)for(let j=a;j<b;j++)SM[j].on=false;a=b}
    /* remember each crossing (where the walker crosses a side road) so side-road cars can wait at it */
    for(const [key,x] of RT.xings)if(x.s>=s0-1&&x.s<=s1+1)RT.xings.delete(key);
    for(let a=0;a<SM.length;a++)if(SM[a].on){let b=a;while(b<SM.length&&SM[b].on)b++;const m=SM[(a+b-1)>>1],x=crossingAt(m.w,m.ss);if(x)RT.xings.set(Math.round(m.ss/3),x);a=b}
    for(const {ss,w,i,on} of SM){
      RT.cr[i]=on?1:0;
      if(!on){if(!cur){cur=[];runs.push(cur)}cur.push([w.x,w.z]);cc=null}else{if(!cc){cc=[];cross.push(cc)}cc.push(ss);cur=null}}
    for(const r of runs)if(r.length>1){ribbon('walk',r,0,3.2,SWH+.005,1.4);wall('curb',r,1.6,0,SWH+.005,1);wall('curb',r,-1.6,0,SWH+.005,-1)}
    for(const c of cross){const a=c[0]-1.5,b=c[c.length-1]+1.5;for(let s=a;s<=b;s+=1.1){const w=walkPt(s);add(U.box,'paint',w.x,.118,w.z,{ry:yawOf(w.a.dx,w.a.dz),s:[.55,.02,4]})}}
    const nearX=s=>{for(let d=-9;d<=9;d+=3){const j=Math.min(RT.N-1,Math.max(0,Math.round((s+d)/STEP)));if(RT.cr[j])return true}return false};
    for(let s=s0+5;s<s1;s+=11){const w=walkPt(s);if(Math.abs(w.o)<3||nearX(s)||RT.br[Math.min(RT.N-1,Math.round(s/STEP))])continue;const sd=Math.sign(w.o);tree(w.x-w.a.nx*sd*1.7,w.z-w.a.nz*sd*1.7,crownCity())}
    for(let s=Math.ceil(s0/32)*32+12;s<s1;s+=32){const w=walkPt(s);if(Math.abs(w.o)<3||nearX(s))continue;const sd=Math.sign(w.o);lamp(w.x-w.a.nx*sd*2.1,w.z-w.a.nz*sd*2.1,-w.a.nx*sd,-w.a.nz*sd)}
    for(const se of [0,RT.len])if(se>=s0&&se<=s1){const w=walkPt(se),ry=yawOf(w.a.dx,w.a.dz),sd=Math.sign(w.o)||1,x=w.x+w.a.nx*sd*2.6,z=w.z+w.a.nz*sd*2.6;
      add(U.box,'metal',x,1.4,z,{ry,s:[4.2,2.8,.12]});add(U.box,'vinyl',x-w.a.nx*sd*1.2,2.85,z-w.a.nz*sd*1.2,{ry,s:[4.4,.1,2.8]});add(U.box,'subway',x,2.4,z,{ry,s:[1.2,.5,.16]})}
    const g=endBuild();if(RT!==rt){dropGroup(g);return}const old=RT.chunks.get(k);if(old&&old!=='pending')dropGroup(old);RT.chunks.set(k,g);scene.add(g)})}
let stT=0;
function stream(){if(!RT)return;const u=pathS(),ahead=S.dir,lo=ahead>0?u-500:u-1700,hi=ahead>0?u+1700:u+500;
  const want=[...RT.tiles.values()].filter(t=>t.maxS>=lo&&t.minS<=hi&&t.state===0&&!(t.retry>performance.now()))
    .sort((a,b)=>Math.abs((ahead>0?a.minS:a.maxS)-u)-Math.abs((ahead>0?b.minS:b.maxS)-u));
  for(const t of want){if(RT.loadingN>=2)break;loadTile(t)}
  const klo=ahead>0?u-900:u-2400,khi=ahead>0?u+2400:u+900;
  for(const t of RT.tiles.values())if(t.state===2&&(t.maxS<klo||t.minS>khi)){dropGroup(t.group);t.group=null;t.mm=null;t.state=0}
  const c0=Math.floor(Math.max(0,u-(ahead>0?200:900))/CH),c1=Math.floor(Math.min(RT.len,u+(ahead>0?900:200))/CH);
  for(let k=c0;k<=c1;k++){if(RT.chunks.has(k))continue;const i0=Math.floor(k*CH/STEP),i1=Math.min(RT.N-1,Math.floor((k+1)*CH/STEP));if(RT.ready[i0]&&RT.ready[i1]&&RT.ready[(i0+i1)>>1]){RT.chunks.set(k,'pending');buildChunk(k)}}
  for(const [k,g] of RT.chunks)if(k<c0-2||k>c1+2){if(g!=='pending')dropGroup(g);RT.chunks.delete(k)}
  if(!READY){const i=Math.min(RT.N-1,Math.floor(Math.min(RT.len,u+ahead*300)/STEP));const near=[...RT.tiles.values()].filter(t=>t.minS<=u+700&&t.maxS>=u-700);
    const done=near.filter(t=>t.state===2).length;loadStatus(true,done,near.length);
    if(done===near.length&&RT.ready[Math.floor(u/STEP)]&&RT.ready[i]){READY=true;$('go').disabled=false;loadStatus(false);toast('준비됐어요. 트레드밀과 같은 속도·경사로 맞추고 ‘시작’을 누르세요',5000)}}}
let READY=false;
function loadStatus(on,d,n){const el=$('load');el.hidden=!on;if(on)el.textContent=n?`거리 만드는 중… ${d}/${n}`:'거리 만드는 중…'}

/* ---------- cars & people on this street ---------- */
const CARS=cars.slice();for(let n=0;n<11;n++){const c=cars[n%cars.length].clone();scene.add(c);CARS.push(c)}
function lanesAt(i){const L=[];if(!RT.ready[i])return L;
  /* a road drawn without lane lines (under 9 m) carries one file of cars down its middle */
  const road=(c,w,one)=>{if(!(w>=5))return;if(w<9){L.push({lat:c,dir:one||1});return}if(one){const nl=Math.max(1,Math.round(w/3.4));for(let k=0;k<nl;k++)L.push({lat:c-w/2+w/nl*(k+.5),dir:one})}
    else{const nl=Math.max(1,Math.round(w/2/3.4));for(let k=0;k<nl;k++){const o=w/2/nl*(k+.5);L.push({lat:c+o,dir:1},{lat:c-o,dir:-1})}}};
  if(RT.w[i])road(RT.rc[i],RT.w[i],RT.one[i]);else if(RT.fw[i])road(RT.frc[i],RT.fw[i],RT.fone[i]);
  const sd=Math.sign(RT.o[i])||1;if(sd>0){if(RT.pwL[i])road(RT.plL[i],RT.pwL[i],RT.pdL[i])}else if(RT.pwR[i])road(RT.plR[i],RT.pwR[i],RT.pdR[i]);
  const wo=RT.o[i];return L.filter(l=>Math.abs(l.lat-wo)>=3.6)}
function laneOK(i,u){for(const l of lanesAt(i))if(l.dir===u.dir&&Math.abs(l.lat-u.lat)<1.6)return l;return null}
const crAt=x=>RT.cr[Math.min(RT.N-1,Math.max(0,Math.round(x/STEP)))];
/* cars here all run parallel to the walker, so they pass crosswalks; they only keep a gap to the car ahead */
function carTarget(k,u,s){const d=u.dir;let lim=u.cr;
  for(const o of CARS){const v=o.userData;if(o===k||!o.visible||v.s==null||v.dir!==d||Math.abs(v.lat-u.lat)>=1.6)continue;const g=(v.s-u.s)*d;if(g>0&&g<40)lim=Math.min(lim,Math.max(0,g-8)*.9)}
  return lim}
/* ---------- side-road cars: drive along the road the walker crosses, stop before the zebra until the walker is past ---------- */
function onAnyRoad(x,z){for(const g of segsNear(x,z,1))if(!g.bridge&&segDist(x,z,g)<g.w/2+.5)return true;return false}
function crossingAt(w,ss){let best=null,be=1e9;
  for(const g of segsNear(w.x,w.z,1)){if(g.up||g.c==='motorway'||g.w<4)continue;const gl=Math.hypot(g.bx-g.ax,g.bz-g.az)||1,dot=Math.abs(((g.bx-g.ax)*w.a.dx+(g.bz-g.az)*w.a.dz)/gl);if(dot>.87)continue;
    const e=segDist(w.x,w.z,g)-g.w/2;if(e<1&&e<be){be=e;best={g,gl,dot}}}
  if(!best)return null;const {g,gl,dot}=best,fx=(g.bx-g.ax)/gl,fz=(g.bz-g.az)/gl,tt=(w.x-g.ax)*fx+(w.z-g.az)*fz,cx=g.ax+fx*tt,cz=g.az+fz*tt;
  let tmin=0,tmax=0;while(tmax<60&&onAnyRoad(cx+fx*(tmax+3),cz+fz*(tmax+3)))tmax+=3;while(tmin>-60&&onAnyRoad(cx+fx*(tmin-3),cz+fz*(tmin-3)))tmin-=3;
  /* cars come from the side away from the main road (the walker's outer side), never out of the main road itself */
  const sn=Math.sqrt(1-dot*dot),sd=Math.sign(w.o)||1,dIn=-Math.sign((fx*w.a.nx+fz*w.a.nz)*sd)||1;
  return {s:ss,cx,cz,fx,fz,w:g.w,one:g.one,tmin,tmax,dIn,stop:Math.min(14,2.6+3.4/Math.max(.3,sn))}}
const XCARS=[];for(let n=0;n<8;n++){const c=cars[n%cars.length].clone();c.visible=false;scene.add(c);XCARS.push(c)}
function placeX(k){const u=k.userData,ws=pathS(),list=[...RT.xings.values()].filter(x=>{const a=(x.s-ws)*S.dir;return a>-15&&a<170});k.visible=false;u.x=null;if(!list.length)return;
  const x=list[Math.random()*list.length|0],d=x.dIn;
  if(x.one&&(x.one<0?-1:1)!==d)return; /* one-way road flowing the other way */
  if((d>0?-x.tmin:x.tmax)<20)return; /* need some road to come from */
  const lane=x.one?(Math.random()<.5?-1:1)*x.w*.2:x.w*.25,t0=d>0?x.tmin:x.tmax;
  if(XCARS.some(o=>o!==k&&o.userData.x===x&&o.userData.d===d&&Math.abs(o.userData.lane-lane)<1&&Math.abs(o.userData.t-t0)<9))return;
  Object.assign(u,{x,d,lane,t:t0,v:0,cr:mr(7,11)});k.visible=true}
function tickX(dt){const ws=pathS();
  for(const k of XCARS){const u=k.userData;if(!u.x){if(!S.nocar&&Math.random()<dt*.7)placeX(k);continue}
    const x=u.x,pos=u.d*u.t;let lim=u.cr;
    if(!RT.xings.has(Math.round(x.s/3))||Math.abs(x.s-ws)>260){k.visible=false;u.x=null;continue}
    if((x.s-ws)*S.dir>-6&&pos<-x.stop+.5)lim=Math.min(lim,Math.max(0,(-x.stop-pos))*1.1); /* wait at the stop line */
    for(const o of XCARS){const v=o.userData;if(o===k||v.x!==x||v.d!==u.d||Math.abs(v.lane-u.lane)>1)continue;const g=u.d*(v.t-u.t);if(g>0&&g<30)lim=Math.min(lim,Math.max(0,g-7.5)*.9)}
    u.v=Math.max(0,u.v+Math.max(-9*dt,Math.min(3*dt,lim-u.v)));u.t+=u.d*u.v*dt;
    if(pos>10){k.visible=false;u.x=null;continue} /* past the zebra (behind the walker): leave */
    const fx=x.fx*u.d,fz=x.fz*u.d;k.position.set(x.cx+x.fx*u.t-fz*u.lane,.1,x.cz+x.fz*u.t+fx*u.lane);k.rotation.set(0,Math.atan2(-fx,-fz),0)}}
function placeCar(k){const u=k.userData,c=pathS();for(let tries=0;tries<10;tries++){const s=c+S.dir*mr(-60,260);if(s<5||s>RT.len-5)continue;const i=Math.floor(s/STEP);
    if(crAt(s-8)||crAt(s)||crAt(s+8))continue;
    const L=lanesAt(i);if(!L.length)continue;const l=L[Math.random()*L.length|0];
    {let ok=true;for(let d=-30;d<=30&&ok;d+=6){const j=Math.floor((s+d)/STEP);if(j<0||j>=RT.N||!lanesAt(j).some(m=>m.dir===l.dir&&Math.abs(m.lat-l.lat)<1.6))ok=false}if(!ok)continue} /* no pop-in on short lane pieces */
    if(CARS.some(o=>o!==k&&o.visible&&o.userData.dir===l.dir&&Math.abs(o.userData.lat-l.lat)<1.6&&Math.abs(o.userData.s-s)<14))continue;
    u.lat=l.lat;u.dir=l.dir;u.s=s;u.cr=mr(8,14);u.v=l.dir*u.cr;k.visible=true;return}
  k.visible=false;u.s=null}
function placeP(p,init){if(!RT)return;const u=p.userData,c=pathS(),ah=S.dir;let t=c+ah*(init?mr(15,220):mr(140,230));
  if(t<8||t>RT.len-8){t=mr(8,RT.len-8);if(Math.abs(t-c)<12)t=Math.min(RT.len-8,c+25)}u.s=t;u.v=(Math.random()<.5?1:-1)*mr(1,1.45);u.lat=(u.v>0?1:-1)*mr(.7,1.2)}

/* ---------- HUD (same as the original app) ---------- */
function marks(){document.querySelectorAll('[data-tod]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tod===S.tod));
  document.querySelectorAll('[data-sea]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.sea===S.sea));
  for(const [id,v] of [['bob',S.bob],['shd',S.shd],['back',S.back],['nocar',!!S.nocar]]){$(id).setAttribute('aria-pressed',v);$(id).textContent=v?'켜짐':'꺼짐'}
  if(RT){const [a,b]=ends();$('tol').textContent=b+'까지';$('pa').textContent=a;$('pb').textContent=b;$('rlabel').textContent=a+' → '+b}}
function show(){$('goal').textContent=S.goal;$('sp').textContent=S.sp.toFixed(1);$('spu').innerHTML='레벨<br>'+(S.sp*S.kpl).toFixed(1)+' km/h';$('kpl').textContent=S.kpl.toFixed(2);$('inc').textContent=S.inc%1?S.inc.toFixed(1):S.inc}
const fmt=s=>{s=s|0;const h=s/3600|0,m=(s%3600)/60|0,x=s%60;return(h?h+':'+String(m).padStart(2,'0'):m)+':'+String(x).padStart(2,'0')};
let winT;function flash(big,small){const w=$('win');w.querySelector('b').textContent=big;$('wins').textContent=small;w.classList.remove('on');void w.offsetWidth;w.classList.add('on');clearTimeout(winT);winT=setTimeout(()=>w.classList.remove('on'),5000)}
function stats(){const gs=S.goal*60;$('tl').textContent=S.t<gs?'남은 시간':'목표 넘김';$('t').textContent=S.t<gs?fmt(Math.ceil(gs-S.t)):'+'+fmt(S.t-gs);$('dist').textContent=(S.d/1000).toFixed(2);$('elev').textContent=Math.round(S.el);$('steps').textContent=Math.round(S.st).toLocaleString('ko-KR');
  if(RT){$('rem').textContent=((RT.len-S.pos)/1000).toFixed(2);$('pbar').style.width=(S.pos/RT.len*100).toFixed(1)+'%'}}
const LIM={goal:[5,240],sp:[0,20],kpl:[.5,2],inc:[0,30]};
function bump(k,dv){S[k]=Math.min(LIM[k][1],Math.max(LIM[k][0],+(S[k]+dv).toFixed(k==='kpl'?2:1)));save();show();if(k==='goal')stats()}
let rep,repT;const stopRep=()=>{clearTimeout(repT);clearInterval(rep)};
document.querySelectorAll('[data-d]').forEach(b=>{const [k,v]=b.dataset.d.split(','),f=()=>bump(k,+v);
  b.addEventListener('pointerdown',e=>{e.preventDefault();f();stopRep();repT=setTimeout(()=>{rep=setInterval(f,85)},420)});
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,stopRep));
  b.addEventListener('click',e=>{if(e.detail===0)f()})});
let yaw=null,camO=null,camH=.25;
function reverse(){if(!RT)return;clearSigns();S.dir=-S.dir;S.pos=Math.max(0,RT.len-S.pos);yaw=null;save();marks();stats();people.forEach(p=>placeP(p,true))}
$('rlabel').onclick=openPicker;$('swap').onclick=()=>{reverse();const [a,b]=ends();toast(a+'에서 '+b+' 쪽으로 걸어요',3000)};
document.querySelectorAll('[data-tod]').forEach(b=>b.onclick=()=>{S.tod=b.dataset.tod;save();applyLook();marks()});
document.querySelectorAll('[data-sea]').forEach(b=>b.onclick=()=>{S.sea=b.dataset.sea;save();applyLook();marks()});
$('view').onclick=e=>{e.stopPropagation();const p=$('panel');p.hidden=!p.hidden;$('view').setAttribute('aria-expanded',!p.hidden)};
$('bob').onclick=()=>{S.bob=!S.bob;save();marks()};
/* car-free day: no cars on any road (people still walk) */
$('nocar').onclick=()=>{S.nocar=!S.nocar;save();marks();if(S.nocar){CARS.forEach(k=>{k.visible=false;k.userData.s=null});XCARS.forEach(k=>{k.visible=false;k.userData.x=null})}};$('back').onclick=()=>{S.back=!S.back;save();marks()};
$('shd').onclick=()=>{S.shd=!S.shd;R.shadowMap.enabled=S.shd;sun.castShadow=S.shd;for(const k in MT)MT[k].needsUpdate=true;save();marks()};
let wl=null,wlWarned=false;
async function lock(){try{if(navigator.wakeLock){wl=await navigator.wakeLock.request('screen');return}}catch(e){}
  if(!wlWarned){wlWarned=true;toast('여기서는 화면 꺼짐 방지를 켤 수 없어요. 설정 › 디스플레이 및 밝기 › 자동 잠금을 ‘안 함’으로 해 두세요.',7000)}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.run)lock();if(document.visibilityState==='hidden')save()});
function toggleRun(){if(!READY&&!S.run)return;S.run=!S.run;$('go').textContent=S.run?'일시정지':'시작';$('go').classList.toggle('on',S.run);
  if(S.run){lock();if(RT&&S.pos>=RT.len-.5)S.pos=0}else{save();try{wl&&wl.release()}catch(e){}wl=null}}
$('go').onclick=toggleRun;
let rstArm=0;
$('rst').onclick=()=>{if(Date.now()-rstArm<2500){S.t=S.d=S.el=S.st=0;S.pos=0;S.done=false;yaw=null;save();stats();$('rst').textContent='기록 지우기';rstArm=0;return}
  rstArm=Date.now();$('rst').textContent='한 번 더 누르면 처음부터';setTimeout(()=>{if(rstArm&&Date.now()-rstArm>=2400){$('rst').textContent='기록 지우기';rstArm=0}},2500)};
const fsFail=()=>toast('이 화면에서는 전체화면이 막혀 있어요. ‘숨기기’로 조작판을 치우고 쓰세요.',5000);
$('fs').onclick=()=>{const d=document,el=d.documentElement;try{if(d.fullscreenElement||d.webkitFullscreenElement){(d.exitFullscreen||d.webkitExitFullscreen).call(d)}
  else{const r=(el.requestFullscreen||el.webkitRequestFullscreen).call(el);if(r&&r.catch)r.catch(fsFail)}}catch(e){fsFail()}};
$('hide').onclick=()=>{document.body.classList.add('min');$('panel').hidden=true;toast('화면을 누르면 조작판이 다시 보여요',2500)};
[$('stage'),$('hud')].forEach(el=>el.addEventListener('click',()=>{document.body.classList.remove('min');$('panel').hidden=true}));
document.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;
  if(e.key==='ArrowUp'){bump('sp',.1);e.preventDefault()}else if(e.key==='ArrowDown'){bump('sp',-.1);e.preventDefault()}
  else if(e.key==='ArrowRight')bump('inc',1);else if(e.key==='ArrowLeft')bump('inc',-1);else if(e.key===' '&&e.target.tagName!=='BUTTON'){toggleRun();e.preventDefault()}});
function size(){document.documentElement.style.setProperty('--hudh',$('hud').offsetHeight+'px');const w=innerWidth,h=innerHeight;R.setPixelRatio(dpr);R.setSize(w,h,false);cam.aspect=w/h;cam.fov=w<h?74:62;cam.updateProjectionMatrix()}
new ResizeObserver(size).observe(document.body);size();


/* ---------- minimap: flat plan, follows the walker ---------- */
function mmItem(pts){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const p of pts){if(p[0]<x0)x0=p[0];if(p[0]>x1)x1=p[0];if(p[1]<z0)z0=p[1];if(p[1]>z1)z1=p[1]}return{p:pts,x0,x1,z0,z1}}
const MM=$('mini'),MX=MM.getContext('2d');let mmT=1,mmPos=null;
function drawMini(){const r=MM.getBoundingClientRect(),dp=Math.min(2,devicePixelRatio||1),W=Math.round(r.width*dp),H=Math.round(r.height*dp);if(!W)return;
  if(MM.width!==W||MM.height!==H){MM.width=W;MM.height=H}
  const g=MX;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);if(!RT)return;
  let cx,cz,k;const me=mmPos||{x:0,z:0},hx=-Math.sin(yaw||0),hz=-Math.cos(yaw||0);
  /* heading-up: rotate the plan so the walking direction points to the top */
  /* near: heading-up; whole route: north-up, so the line does not spin while you turn */
  const ALL=S.mini==='all',phi=ALL?0:-PI/2-Math.atan2(hz,hx),co=Math.cos(phi),si=Math.sin(phi);
  if(ALL){let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let i=0;i<RT.N;i+=3){const p=RT.F[i];x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)}
    const L=RT.F[RT.N-1];x0=Math.min(x0,L.x);x1=Math.max(x1,L.x);z0=Math.min(z0,L.z);z1=Math.max(z1,L.z);
    /* room for station names (sides, top) and the mode tag (bottom) */
    const px=46*dp,pt=34*dp,pb=34*dp;cx=(x0+x1)/2;k=Math.min((W-2*px)/Math.max(40,x1-x0),(H-pt-pb)/Math.max(40,z1-z0));cz=(z0+z1)/2-(pt-pb)/2/k}
  else{k=Math.min(W,H)/2/200;cx=me.x+hx*200*.3;cz=me.z+hz*200*.3}
  const rx=(x,z)=>{const dx=(x-cx)*k,dz=(z-cz)*k;return[W/2+dx*co-dz*si,H/2+dx*si+dz*co]};
  const X=x=>x,Y=z=>z;const vr=Math.hypot(W,H)/2/k,vx0=cx-vr,vx1=cx+vr,vz0=cz-vr,vz1=cz+vr;
  const vis=it=>it.x1>=vx0&&it.x0<=vx1&&it.z1>=vz0&&it.z0<=vz1;
  const poly=pts=>{g.beginPath();pts.forEach((p,i)=>{const q=rx(p[0],p[1]);i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])});g.closePath()};
  const line=pts=>{g.beginPath();pts.forEach((p,i)=>{const q=rx(p[0],p[1]);i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])})};
  const tiles=ALL?[]:[...RT.tiles.values()].filter(t=>t.mm);
  g.fillStyle='rgba(70,130,170,.75)';for(const t of tiles)for(const it of t.mm.w)if(vis(it)){poly(it.p);g.fill()}
  g.lineCap='round';g.lineJoin='round';
  for(const t of tiles)for(const it of t.mm.r)if(vis(it)){g.strokeStyle=it.w>=9?'rgba(235,235,225,.55)':it.w<3?'rgba(235,235,225,.22)':'rgba(235,235,225,.36)';g.lineWidth=Math.max(1*dp,it.w*k);line(it.p);g.stroke()}
  g.fillStyle='rgba(170,181,183,.55)';for(const t of tiles)for(const it of t.mm.b)if(vis(it)){poly(it.p);g.fill()}
  // route: whole line, walked part brighter
  const pts=[];for(let i=0;i<RT.N;i+=2)pts.push([RT.F[i].x,RT.F[i].z]);pts.push([RT.F[RT.N-1].x,RT.F[RT.N-1].z]);
  g.lineWidth=ALL?3.5*dp:Math.max(3*dp,4*k);g.strokeStyle='rgba(255,207,58,.9)';line(pts);g.stroke();
  const u=pathS(),done=[];for(let i=0;i<RT.N;i+=2){const s=RT.F[i].s;if(S.dir>0?s<=u:s>=u)done.push([RT.F[i].x,RT.F[i].z])}
  if(done.length>1){g.strokeStyle='rgba(255,255,255,.95)';line(done);g.stroke()}
  for(const [i,lab] of [[0,RT.saved.a.n],[RT.N-1,RT.saved.b.n]]){const p=RT.F[i],q=rx(p.x,p.z);g.fillStyle='#fff';g.strokeStyle='#0b1214';g.lineWidth=2*dp;g.beginPath();g.arc(q[0],q[1],5*dp,0,7);g.fill();g.stroke();
    g.font=`600 ${12*dp}px "IBM Plex Sans KR",system-ui`;g.fillStyle='#fff';g.strokeStyle='rgba(0,0,0,.7)';g.lineWidth=3*dp;g.textAlign='center';const tw=g.measureText(lab).width/2+4*dp,lx=Math.min(W-tw,Math.max(tw,q[0])),ly=Math.max(15*dp,q[1]-9*dp);g.strokeText(lab,lx,ly);g.fillText(lab,lx,ly)}
  // me: dot + heading wedge
  const [mx,mz]=rx(me.x,me.z),a=Math.atan2(hx*si+hz*co,hx*co-hz*si);
  g.fillStyle='rgba(255,207,58,.35)';g.beginPath();g.moveTo(mx,mz);g.arc(mx,mz,26*dp,a-.5,a+.5);g.closePath();g.fill();
  g.fillStyle='#ffcf3a';g.strokeStyle='#0b1214';g.lineWidth=2.5*dp;g.beginPath();g.arc(mx,mz,7*dp,0,7);g.fill();g.stroke();
  // north arrow
  /* compass: N follows true north as the map turns */
  const cr=11*dp,ccx=W-cr-6*dp,ccy=cr+6*dp,nx=si,ny=-co;
  g.fillStyle='rgba(0,0,0,.45)';g.beginPath();g.arc(ccx,ccy,cr,0,7);g.fill();
  g.fillStyle='#ff6b5a';g.beginPath();g.moveTo(ccx+nx*cr*.85,ccy+ny*cr*.85);g.lineTo(ccx-ny*cr*.35,ccy+nx*cr*.35);g.lineTo(ccx+ny*cr*.35,ccy-nx*cr*.35);g.closePath();g.fill();
  g.fillStyle='#fff';g.font=`700 ${9*dp}px system-ui`;g.textAlign='center';g.textBaseline='middle';g.fillText('N',ccx-nx*cr*.28,ccy-ny*cr*.28);g.textBaseline='alphabetic'}
function miniLabel(){$('minil').textContent=S.mini==='all'?'전체 경로':'주변 400m'}
$('minibox').onclick=e=>{e.stopPropagation();S.mini=S.mini==='all'?'near':'all';save();miniLabel();drawMini()};

/* ---------- direction signs before intersections (blue overhead sign: ← left road · ↑ road ahead · right road →) ---------- */
const SIGNROAD=/^(trunk|primary|secondary|tertiary)$/;
function nameNear(x,z,dx,dz,maxD){let best=null,bd=maxD;const cx=Math.floor(x/25),cz=Math.floor(z/25),seen=new Set();
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const arr=RT.nameIdx.get((cx+a)+','+(cz+b));if(!arr)continue;for(const s of arr){if(seen.has(s))continue;seen.add(s);
    const l=Math.hypot(s.bx-s.ax,s.bz-s.az)||1;if(Math.abs(((s.bx-s.ax)*dx+(s.bz-s.az)*dz)/l)<.75)continue;const d=segDist(x,z,s);if(d<bd){bd=d;best=s.name}}}return best}
function signTexture(L,S0,Rn){const cv=document.createElement('canvas');cv.width=1024;cv.height=384;const g=cv.getContext('2d');if(!g.roundRect)g.roundRect=function(x,y,w,h){this.rect(x,y,w,h)};
  g.fillStyle='#0b4ea2';g.beginPath();g.roundRect(6,6,1012,372,26);g.fill();g.strokeStyle='#fff';g.lineWidth=8;g.beginPath();g.roundRect(22,22,980,340,18);g.stroke();
  const arrow=(x,y,ang)=>{g.save();g.translate(x,y);g.rotate(ang);g.fillStyle='#fff';g.beginPath();g.moveTo(0,-62);g.lineTo(46,-12);g.lineTo(16,-12);g.lineTo(16,58);g.lineTo(-16,58);g.lineTo(-16,-12);g.lineTo(-46,-12);g.closePath();g.fill();g.restore()};
  const fit=(txt,x,y,maxW,align)=>{let fs=88;g.font=`800 ${fs}px "Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif`;while(g.measureText(txt).width>maxW&&fs>30){fs-=4;g.font=`800 ${fs}px "Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif`}
    g.fillStyle='#fff';g.textAlign=align;g.textBaseline='middle';g.fillText(txt,x,y)};
  /* three columns (left · ahead · right), arrow on top and the road name under it */
  const cols=[[L,-PI/2],[S0,0],[Rn,PI/2]].filter(c=>c[0]),n=cols.length,cw=980/n;
  cols.forEach(([txt,ang],k)=>{const x=22+cw*(k+.5);arrow(x,120,ang);fit(txt,x,280,cw-40,'center')});
  const tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=ANI;return tx}
const SIGN_POLE=new THREE.CylinderGeometry(.14,.16,1,10),SIGN_BACK=new THREE.MeshStandardMaterial({color:0x6b7177,roughness:.6,metalness:.3});
function makeSign(sInt){const d=S.dir,s0=sInt-d*32;if(s0<5||s0>RT.len-5)return null;const i0=Math.min(RT.N-1,Math.round(s0/STEP)),ii=Math.min(RT.N-1,Math.round(sInt/STEP));
  const latOf=i=>RT.w[i]?RT.rc[i]:RT.fw[i]?RT.frc[i]:null,mwOf=i=>RT.w[i]||RT.fw[i];const lat=latOf(ii),mw=mwOf(ii);if(lat==null)return null;
  const a=atF(RT.F,sInt),cx=a.x+a.nx*lat,cz=a.z+a.nz*lat,fx=a.dx*d,fz=a.dz*d,rx=-fz,rz=fx;
  /* which sides does a crossing road go to, and what are the names */
  const side=sd=>{const px=cx+rx*sd*(mw/2+14),pz=cz+rz*sd*(mw/2+14);for(const g of segsNear(px,pz,1)){if((!SIGNROAD.test(g.c)&&g.c!=='minor')||g.up)continue;const gl=Math.hypot(g.bx-g.ax,g.bz-g.az)||1;
      if(Math.abs(((g.bx-g.ax)*fx+(g.bz-g.az)*fz)/gl)>.6)continue;if(segDist(px,pz,g)<g.w/2+3)return nameNear(px,pz,(g.bx-g.ax)/gl,(g.bz-g.az)/gl,14)||null}return undefined};
  const L=side(-1),Rn=side(1),S0=nameNear(cx+fx*45,cz+fz*45,fx,fz,mw/2+8)||nameNear(cx-fx*20,cz-fz*20,fx,fz,mw/2+8);
  if(!L&&!Rn)return null; /* no named road to point to: no sign */
  const lat0=latOf(i0);if(lat0==null)return null;const w=walkPt(s0),o=w.o,toward=Math.sign(lat0-o)||1;
  const poleLat=o+toward*1.9,panelLat=poleLat+toward*5.2; /* hang the panel over the lanes, clear of the street trees */
  const px=w.a.x+w.a.nx*poleLat,pz=w.a.z+w.a.nz*poleLat,qx=w.a.x+w.a.nx*panelLat,qz=w.a.z+w.a.nz*panelLat,G=new THREE.Group(),ry=Math.atan2(-fx,-fz);
  const pole=new THREE.Mesh(SIGN_POLE,MT.metal);pole.scale.y=7.1;pole.position.set(px,3.55,pz);pole.castShadow=true;G.add(pole);
  const arm=new THREE.Mesh(U.box,MT.metal);const al=Math.hypot(qx-px,qz-pz)+2.4;arm.scale.set(.14,.14,al);arm.position.set((px+qx)/2,6.85,(pz+qz)/2);arm.rotation.y=Math.atan2(qx-px,qz-pz);G.add(arm);
  const back=new THREE.Mesh(U.box,SIGN_BACK);back.scale.set(4.6,1.72,.08);back.position.set(qx,6.05,qz);back.rotation.y=ry;back.castShadow=true;G.add(back);
  const face=new THREE.Mesh(U.plane,new THREE.MeshBasicMaterial({map:signTexture(L,S0,Rn),toneMapped:false,fog:true}));face.scale.set(4.6,1.72,1);
  face.position.set(qx-fx*.05,6.05,qz-fz*.05);face.rotation.y=ry;G.add(face);scene.add(G);return G}
function dropSign(G){if(!G)return;scene.remove(G);G.traverse(o=>{if(o.material&&o.material.map){o.material.map.dispose();o.material.dispose()}})}
function clearSigns(){if(!RT)return;for(const v of RT.signs.values())dropSign(v.g);RT.signs.clear()}
function scanSigns(){if(!RT)return;const u=pathS(),d=S.dir;
  for(const [k,v] of RT.signs)if((v.s-u)*d<-60||(v.s-u)*d>520){dropSign(v.g);RT.signs.delete(k)}
  for(let s=u+d*45;(s-u)*d<480;s+=d*3){if(s<40||s>RT.len-40)break;const i=Math.round(s/STEP);if(!RT.ready[i])continue;
    const lat=RT.w[i]?RT.rc[i]:RT.fw[i]?RT.frc[i]:null,mw=RT.w[i]||RT.fw[i];if(lat==null||mw<6)continue;
    const a=atF(RT.F,s),cx=a.x+a.nx*lat,cz=a.z+a.nz*lat;let hit=false;
    for(const g of segsNear(cx,cz,1)){if(!SIGNROAD.test(g.c)||g.up)continue;const gl=Math.hypot(g.bx-g.ax,g.bz-g.az)||1;if(Math.abs(((g.bx-g.ax)*a.dx+(g.bz-g.az)*a.dz)/gl)>.6)continue;if(segDist(cx,cz,g)<mw/2+1.5){hit=true;break}}
    if(!hit)continue;const key=Math.round(s/60);if([...RT.signs.values()].some(v=>Math.abs(v.s-s)<70)){s+=d*30;continue}
    RT.signs.set(key+':'+d,{s,g:makeSign(s)});s+=d*60}}
let sgT=0;

/* ---------- loop ---------- */
let last=performance.now(),acc=0,sAcc=0,fAcc=0,fN=0,vs=0,ph=0;
const sunTmp=new THREE.Vector3();cam.rotation.order='YXZ';
const wrapA=a=>{while(a>PI)a-=2*PI;while(a<-PI)a+=2*PI;return a};
function arrive(){const [a,b]=ends();
  if(S.back){flash(b+' 도착!','이제 '+a+' 쪽으로 되돌아가요');reverse()}
  else{flash(b+' 도착!',(S.d/1000).toFixed(2)+'km · '+fmt(S.t));S.pos=RT.len;if(S.run)toggleRun()}}
function tick(now){requestAnimationFrame(tick);const dt=Math.min(.1,(now-last)/1000);last=now;
  if(!RT){cam.position.set(0,1.65,0);cam.rotation.set(-.02,now*.00003,0);sky.position.copy(cam.position);R.render(scene,cam);return}
  const tv=S.run?S.sp*S.kpl/3.6:0;vs+=(tv-vs)*Math.min(1,dt*1.5);if(!S.run&&vs<.002)vs=0;
  const g=G(),dd=vs*dt,kmh=Math.max(vs*3.6,2);
  if(S.run)S.t+=dt;S.d+=dd;S.el+=dd*g/Math.hypot(1,g);S.st+=dd/(.42+.06*kmh);S.pos+=dd;
  if(S.pos>=RT.len&&S.run)arrive();
  if(S.t<S.goal*60)S.done=false;else if(!S.done&&S.run){S.done=true;flash('목표 달성!',S.goal+'분 완주 · '+(S.d/1000).toFixed(2)+'km')}
  acc+=dt;if(acc>.25){acc=0;stats()}sAcc+=dt;if(sAcc>5){sAcc=0;if(S.run)save()}
  stT+=dt;if(stT>.4){stT=0;stream()}
  sgT+=dt;if(sgT>1){sgT=0;scanSigns()}
  mmT+=dt;if(mmT>.15){mmT=0;drawMini()}
  fAcc+=dt;fN++;if(fAcc>3){const fps=fN/fAcc;fAcc=0;fN=0;if(fps<40&&dpr>1){dpr=Math.max(1,dpr-.25);size()}}
  const s=pathS(),a=atF(RT.F,s),want_o=oAt(s);if(camO===null)camO=want_o;camO+=Math.max(-1.2*dt,Math.min(1.2*dt,want_o-camO));
  const ah=atF(RT.F,s+S.dir*14),oa=oAt(s+S.dir*14),tx=ah.x+ah.nx*oa,tz=ah.z+ah.nz*oa,hx=a.x+a.nx*camO,hz=a.z+a.nz*camO;
  const wantY=Math.atan2(-(tx-hx),-(tz-hz));if(yaw===null)yaw=wantY;yaw+=wrapA(wantY-yaw)*Math.min(1,dt*1.8);
  ph+=PI*dd/(.42+.06*kmh);const by=S.bob?.04*(Math.abs(Math.sin(ph))-.5):0,bx=S.bob?.03*Math.sin(ph):0;
  mmPos={x:hx,z:hz};{const tg=RT.cr[Math.min(RT.N-1,Math.round(s/STEP))]?.1:SWH;camH+=(tg-camH)*Math.min(1,dt*3)}
  cam.position.set(hx+Math.cos(yaw)*bx,1.65+camH+by,hz-Math.sin(yaw)*bx);cam.rotation.set(Math.atan(g)*.45-.03,yaw,0);
  const cp=cam.position;
  if(ground)ground.position.set(Math.round(cp.x/100)*100,0,Math.round(cp.z/100)*100);
  for(const k of CARS){const u=k.userData;if(!k.visible||u.s==null){if(!S.nocar&&Math.random()<dt*1.5)placeCar(k);continue}
    {const sp=Math.abs(u.v),tg=carTarget(k,u,s);u.v=u.dir*Math.max(0,sp+Math.max(-9*dt,Math.min(3*dt,tg-sp)))}
    u.s+=u.v*dt;const i=Math.floor(u.s/STEP);if(u.s<2||u.s>RT.len-2||Math.abs(u.s-s)>320){placeCar(k);continue}
    const l=laneOK(i,u);if(!l){k.visible=false;u.s=null;continue}u.lat+=(l.lat-u.lat)*Math.min(1,dt*2);
    const p=atF(RT.F,u.s);k.position.set(p.x+p.nx*u.lat,.1,p.z+p.nz*u.lat);k.rotation.set(0,u.dir>0?Math.atan2(-p.dx,-p.dz):Math.atan2(p.dx,p.dz),0)}
  tickX(dt);
  for(const p of people){const u=p.userData;if(u.s==null){placeP(p,true)}u.s+=u.v*dt;if(u.s<1||u.s>RT.len-1||Math.abs(u.s-s)>260)placeP(p);
    const w=walkPt(u.s);u.ph+=Math.abs(u.v)*dt*4.4;const r=u.rig,sn=Math.sin(u.ph),cs=Math.cos(u.ph);
    r.hL.rotation.x=-sn*.42;r.hR.rotation.x=sn*.42;r.kL.rotation.x=.06+Math.pow(Math.max(0,cs),1.5)*.85;r.kR.rotation.x=.06+Math.pow(Math.max(0,-cs),1.5)*.85;
    r.sL.rotation.x=sn*.38;r.sR.rotation.x=-sn*.38;r.eL.rotation.x=-.25-Math.max(0,-sn)*.25;r.eR.rotation.x=-.25-Math.max(0,sn)*.25;r.b.rotation.y=sn*.06;r.b.position.y=.025*Math.abs(cs);
    p.position.set(w.x+w.a.nx*u.lat,(RT.cr[Math.min(RT.N-1,Math.round(u.s/STEP))]?.1:SWH)+.025*Math.abs(Math.cos(u.ph)),w.z+w.a.nz*u.lat);p.rotation.y=u.v>0?Math.atan2(w.a.dx,w.a.dz):Math.atan2(-w.a.dx,-w.a.dz)}
  sky.position.copy(cp);stars.position.copy(cp);clouds.position.copy(cp);clouds.rotation.y+=dt*.0015;far.position.set(cp.x,0,cp.z);
  const fx=-Math.sin(yaw),fz=-Math.cos(yaw);sun.target.position.set(cp.x+fx*28,0,cp.z+fz*28);sunTmp.copy(skyU.sunD.value).multiplyScalar(160);if(sunTmp.y<25)sunTmp.y=25;sun.position.copy(sun.target.position).add(sunTmp);
  if(parts.visible){const pp=SEA[S.sea].p,t=now*.001;
    for(let k=0;k<pp.n;k++){const j=k*3;pPos[j+1]-=pp.f*dt*(.7+.6*((k*37)%10)/10);pPos[j]+=Math.sin(t*1.3+pPh[k])*pp.w*dt;pPos[j+2]+=Math.cos(t*.9+pPh[k])*.3*dt;
      if(pPos[j+1]<-.5)pPos[j+1]+=15;if(pPos[j+2]>cp.z+26)pPos[j+2]-=52;else if(pPos[j+2]<cp.z-26)pPos[j+2]+=52;if(pPos[j]>cp.x+26)pPos[j]-=52;else if(pPos[j]<cp.x-26)pPos[j]+=52}
    pGeo.attributes.position.needsUpdate=true}
  R.render(scene,cam)}

/* ---------- start ---------- */
buildFar();applyLook();show();marks();stats();
people.forEach(p=>{p.visible=false;p.userData.s=null});cars.forEach(k=>k.visible=false);
{const m=location.hash.match(/at=(\d+)/);if(m)S.pos=+m[1]}
{const saved=store.get('tw3d-route');if(saved&&saved.coords&&saved.coords.length>1){setupRoute(saved);P.a=saved.a;P.b=saved.b;people.forEach(p=>p.visible=true)}else{openPicker()}}
showEnds();miniLabel();$('boot').remove();requestAnimationFrame(tick);
