/* Minimal Mapbox Vector Tile (v2) decoder: layers -> features {type, props, rings/lines in tile units}. No dependencies. */
function mvtDecode(buf){
  const b=new Uint8Array(buf);let p=0;
  function varint(){let r=0,s=0,c;do{c=b[p++];if(s<28)r|=(c&0x7f)<<s;else r+=(c&0x7f)*Math.pow(2,s);s+=7}while(c&0x80);return r>>>0===r?r:r}
  function skip(w){if(w===0)varint();else if(w===1)p+=8;else if(w===2){const l=varint();p+=l}else if(w===5)p+=4;else throw new Error('wire '+w)}
  const td=new TextDecoder();
  function str(end){const s=td.decode(b.subarray(p,end));p=end;return s}
  function value(end){let v=null;while(p<end){const t=varint(),f=t>>3,w=t&7;
    if(f===1){const l=varint();v=str(p+l)}
    else if(f===2){v=new DataView(b.buffer,b.byteOffset+p,4).getFloat32(0,true);p+=4}
    else if(f===3){v=new DataView(b.buffer,b.byteOffset+p,8).getFloat64(0,true);p+=8}
    else if(f===4||f===5){v=varint()}
    else if(f===6){const n=varint();v=(n>>>1)^-(n&1)}
    else if(f===7){v=!!varint()}
    else skip(w)}return v}
  function packed(){const l=varint(),end=p+l,a=[];while(p<end)a.push(varint());return a}
  const layers={};
  while(p<b.length){const t=varint();
    if((t>>3)!==3){skip(t&7);continue}
    const l=varint(),end=p+l;const L={name:'',keys:[],vals:[],extent:4096,raw:[]};
    while(p<end){const t2=varint(),f=t2>>3,w=t2&7;
      if(f===1){const n=varint();L.name=str(p+n)}
      else if(f===2){const n=varint(),fe=p+n,F={type:0,tags:[],geom:[]};
        while(p<fe){const t3=varint(),g=t3>>3,w3=t3&7;
          if(g===2)F.tags=packed();else if(g===3)F.type=varint();else if(g===4)F.geom=packed();else skip(w3)}
        L.raw.push(F)}
      else if(f===3){const n=varint();L.keys.push(str(p+n))}
      else if(f===4){const n=varint();L.vals.push(value(p+n))}
      else if(f===5)L.extent=varint();
      else skip(w)}
    p=end;
    L.features=L.raw.map(F=>{const props={};for(let i=0;i+1<F.tags.length;i+=2)props[L.keys[F.tags[i]]]=L.vals[F.tags[i+1]];
      return{type:F.type,props,parts:geom(F.geom)}});
    delete L.raw;layers[L.name]=L}
  return layers}
/* geometry commands -> array of point arrays [[x,y],...] (rings are closed implicitly) */
function geom(g){const parts=[];let x=0,y=0,cur=null,i=0;
  while(i<g.length){const c=g[i++],id=c&7,n=c>>3;
    if(id===1||id===2){for(let k=0;k<n;k++){const dx=g[i++],dy=g[i++];x+=(dx>>>1)^-(dx&1);y+=(dy>>>1)^-(dy&1);
        if(id===1){cur=[];parts.push(cur)}cur.push([x,y])}}
    else if(id===7){}}
  return parts}
/* split polygon rings into [outer, ...holes] groups (MVT: first ring decides orientation) */
function mvtPolygons(parts){const out=[];let ccw;
  for(const r of parts){let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[i][0]-r[j][0])*(r[j][1]+r[i][1]);
    if(a===0)continue;if(ccw===undefined)ccw=a<0;
    if(ccw===(a<0))out.push([r]);else if(out.length)out[out.length-1].push(r)}
  return out}
