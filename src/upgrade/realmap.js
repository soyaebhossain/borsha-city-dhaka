// ================= আসল ঢাকা (beta): the real Greater Dhaka from OpenStreetMap, streamed in 1 km tiles.
// Open with ?map=real. Buildings are extruded from real footprints (height from floors), roads/rivers/parks follow the map.
// Map data © OpenStreetMap contributors, ODbL. Tiles are built by tools/osm_extract.py + tools/osm_tiles.py.
const RMAP=(()=>{
const T=THREE, on=new URLSearchParams(location.search).get('map')==='real';
const TILE=1000, SUB=250, NSUB=TILE/SUB;
const RAD=IS_TOUCH?430:720, KEEP=RAD+220;               // building meshes inside RAD, dropped beyond KEEP
const RM={on,idx:null,have:new Set(),tiles:new Map(),places:[],traffic:[],pieces:[],ends:new Map(),spawn:{x:-1010,z:4705},ok:false,err:'',streamT:0,trafT:0,mini:new Map()};
// ---------- data
async function getTile(tx,tz){
  const r=await fetch(`map/t/${tx}_${tz}.json.gz`); if(!r.ok) throw new Error('tile '+r.status);
  let b=new Uint8Array(await r.arrayBuffer());
  if(b[0]===0x1f&&b[1]===0x8b) b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(b));
}
const key=(tx,tz)=>tx+'_'+tz, tOf=v=>Math.floor(v/TILE);
function hash(a,b){ let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263); h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967296; }
// ---------- materials (the game's own painted facades, so real buildings look like the rest of the game)
let ROOF, RAIL, MARK;
function makeMats(){
  const wallTex=facadeTex('#ecebe6','win'), FV=facadeVariety();
  const factTex=canvasTex(256,256,(g,w,h)=>{g.fillStyle='#ecebe6';g.fillRect(0,0,w,h);noise(g,w,h,500,.05,4);
    for(const oy of[30,158]){ g.fillStyle='#2c3e50';g.fillRect(0,oy,w,46);g.fillStyle='#5d7a8c';for(let x=0;x<w;x+=32)g.fillRect(x+2,oy+3,28,40);} g.fillStyle='#1e5aa8';g.fillRect(0,110,w,16);});
  const groundTex=canvasTex(256,256,(g,w,h)=>{ g.fillStyle='#8f8a7d'; g.fillRect(0,0,w,h);
    for(let i=0;i<2600;i++){ const v=randInt(100,160); g.fillStyle=`rgba(${v},${v-6},${v-18},.45)`; g.fillRect(rand(0,w),rand(0,h),rand(1,3),rand(1,3)); }
    for(let i=0;i<40;i++){ g.fillStyle=pick(['rgba(95,112,62,.25)','rgba(70,66,58,.25)','rgba(150,140,120,.3)']); g.beginPath(); g.arc(rand(0,w),rand(0,h),rand(8,30),0,7); g.fill(); } });
  const riverNormal=waterNormal.clone(); riverNormal.repeat.set(1,1); riverNormal.needsUpdate=true;
  const S=(o)=>new T.MeshStandardMaterial(o);
  MATS={apt:S({map:wallTex,vertexColors:true,roughness:.88}),balcony:S({map:FV.balcony,vertexColors:true,roughness:.88}),tile:S({map:FV.tile,vertexColors:true,roughness:.4,metalness:.1}),
    colonial:S({map:FV.colonial,vertexColors:true,roughness:.92}),brick:S({map:FV.brick,vertexColors:true,roughness:.95}),market:S({map:FV.market,vertexColors:true,roughness:.6}),glass:facadeMats[GLASS_IDX],
    factory:S({map:factTex,vertexColors:true,roughness:.8}),props:paintMat,slab:S({map:sidewalkTex,roughness:.75}),field:S({map:paddyTex,roughness:.95}),forest:S({map:forestTex,roughness:.95}),
    grass:S({map:grassTex,roughness:.95}),sand:S({map:sandTex,roughness:.95}),water:S({color:0x4b5a52,roughness:.06,metalness:.15,normalMap:riverNormal,normalScale:new T.Vector2(.35,.35)}),
    road:S({map:asphaltTex,roughness:.55}),ground:S({map:groundTex,roughness:.93})};
  MATS.glass.vertexColors=true; MATS.glass.needsUpdate=true;
  asphaltTex.repeat.set(1,1); window._groundMat=MATS.road;
  ROOF=S({vertexColors:true,roughness:.93}); RAIL=S({vertexColors:true,roughness:.85});
  MARK=S({color:0xeeeeee,roughness:.6,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
}
// ---------- geometry helpers
function Geo(){ return {p:[],n:[],u:[],c:[],i:[]}; }
function finishGeo(G,colors){ if(!G.i.length) return null; const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(G.p,3)); g.setAttribute('normal',new T.BufferAttribute(new Int8Array(G.n),3,true)); g.setAttribute('uv',new T.Float32BufferAttribute(G.u,2));
  if(colors) g.setAttribute('color',new T.BufferAttribute(new Uint8Array(G.c),4,true));
  g.setIndex(G.p.length/3>65535?new T.Uint32BufferAttribute(G.i,1):new T.Uint16BufferAttribute(G.i,1)); g.computeBoundingSphere(); return g; }
const _c=new T.Color();
function vtx(G,x,y,z,nx,ny,nz,u,v,col){ G.p.push(x,y,z); G.n.push(Math.round(nx*127),Math.round(ny*127),Math.round(nz*127)); G.u.push(u,v); if(col) G.c.push(col[0],col[1],col[2],0); return G.p.length/3-1; }
const TINTS=['#f1ece1','#ece4cf','#e9dfc7','#f0e6d2','#e3d9c6','#ead5c4','#dfe6e0','#e4e8ec','#f3e3b5','#eccbbb','#d9e2cf','#cfd9e3','#f2efe8','#e8e1d4'].map(h=>{ _c.set(h); return [_c.r*255|0,_c.g*255|0,_c.b*255|0]; });
const WHITE=[255,255,255];
function facadeFor(k,r,h,area){
  if(k===4) return 'factory'; if(k===8) return 'brick';
  if(k===3||h>38) return r<.42?'glass':r<.72?'tile':'apt';
  if(k===1) return r<.45?'colonial':r<.75?'brick':'apt';
  if(k===5||k===6) return r<.7?'apt':'balcony';
  if(area<45) return r<.5?'brick':'colonial';
  return r<.5?'apt':r<.78?'balcony':r<.88?'tile':r<.95?'colonial':'market';
}
// ---------- one 250 m block of buildings
function buildBlock(t,bi){
  const B=t.J.b, ids=t.blk[bi]; if(!ids||!ids.length) return null;
  const per={}, roof=Geo(), ox=t.ox, oz=t.oz;
  for(const id of ids){
    const n=B.n[id], o=B.o[id], h=B.h[id]/10, mh=B.m[id]/10, k=B.k[id];
    const xs=new Float64Array(n), zs=new Float64Array(n); let A=0;
    for(let j=0;j<n;j++){ xs[j]=ox+B.p[(o+j)*2]/10; zs[j]=oz+B.p[(o+j)*2+1]/10; }
    for(let j=0;j<n;j++){ const j2=(j+1)%n; A+=xs[j]*zs[j2]-xs[j2]*zs[j]; } A/=2;
    const r=hash(Math.round(xs[0]*10),Math.round(zs[0]*10)), mat=facadeFor(k,r,h,Math.abs(A));
    const plain=mat==='glass'||mat==='brick'||mat==='market', col=plain?WHITE:TINTS[Math.floor(r*977)%TINTS.length];
    const G=per[mat]||(per[mat]=Geo()); let acc=0;
    for(let j=0;j<n;j++){ const j2=(j+1)%n, ax=xs[j], az=zs[j], bx=xs[j2], bz=zs[j2], dx=bx-ax, dz=bz-az, L=Math.hypot(dx,dz); if(L<.05) continue;
      let nx=dz/L, nz=-dx/L; if(A<0){ nx=-nx; nz=-nz; }
      const u0=acc/8, u1=(acc+L)/8, v0=mh/6.8, v1=h/6.8; acc+=L;
      const a=vtx(G,ax,mh,az,nx,0,nz,u0,v0,col), b=vtx(G,bx,mh,bz,nx,0,nz,u1,v0,col), c=vtx(G,bx,h,bz,nx,0,nz,u1,v1,col), d=vtx(G,ax,h,az,nx,0,nz,u0,v1,col);
      if(A>0) G.i.push(a,c,b,a,d,c); else G.i.push(a,b,c,a,c,d); }
    // flat roof, concrete with a little variation; water tank on bigger roofs comes from the colour only
    const pts=[]; for(let j=0;j<n;j++) pts.push(new T.Vector2(xs[j],zs[j]));
    let tri; try{ tri=T.ShapeUtils.triangulateShape(pts,[]); }catch(e){ tri=[]; }
    const g=150+Math.floor(r*60), rc=[g,g-4,g-12], base=roof.p.length/3;
    for(let j=0;j<n;j++) vtx(roof,xs[j],h,zs[j],0,1,0,.01,.01,rc);
    for(const f of tri){ const [i0,i1,i2]=f; const cy=(zs[i1]-zs[i0])*(xs[i2]-xs[i0])-(xs[i1]-xs[i0])*(zs[i2]-zs[i0]); if(cy>0) roof.i.push(base+i0,base+i1,base+i2); else roof.i.push(base+i0,base+i2,base+i1); }
  }
  const grp=new T.Group();
  for(const m in per){ const g=finishGeo(per[m],true); if(g){ const me=new T.Mesh(g,MATS[m]); me.castShadow=me.receiveShadow=true; grp.add(me); } }
  const rg=finishGeo(roof,true); if(rg){ const me=new T.Mesh(rg,ROOF); me.castShadow=me.receiveShadow=true; grp.add(me); }
  scene.add(grp); return grp;
}
// ---------- tile-wide meshes: ground, parks, water, roads, canals, rails
const RY=[.045,.043,.041,.039,.037,.033,.031,.029,.027,.025,.023];
function ribbon(G,xs,zs,w,y,col,uvw){ const n=xs.length; if(n<2) return;
  for(let j=0;j<n;j++){ const a=Math.max(0,j-1), b=Math.min(n-1,j+1); let dx=xs[b]-xs[a], dz=zs[b]-zs[a]; const L=Math.hypot(dx,dz)||1; dx/=L; dz/=L;
    const px=-dz*w/2, pz=dx*w/2, ys=Array.isArray(y)?y[j]:y;
    vtx(G,xs[j]+px,ys,zs[j]+pz,0,1,0,uvw?(xs[j]+px)/8:0,uvw?(zs[j]+pz)/8:0,col); vtx(G,xs[j]-px,ys,zs[j]-pz,0,1,0,uvw?(xs[j]-px)/8:1,uvw?(zs[j]-pz)/8:0,col);
    if(j){ const q=G.p.length/3-4; G.i.push(q,q+2,q+1,q+1,q+2,q+3); } } }
function polyMesh(V,I,ox,oz,y,mat,uvs){ const G=Geo(); for(let j=0;j<V.length;j+=2){ const x=ox+V[j]/10, z=oz+V[j+1]/10; vtx(G,x,y,z,0,1,0,x/uvs,z/uvs,null); }
  for(let j=0;j<I.length;j+=3) G.i.push(I[j],I[j+2],I[j+1]); const g=finishGeo(G,false); if(!g) return null; const m=new T.Mesh(g,mat); m.receiveShadow=true; return m; }
function lines(L,ox,oz,fn){ if(!L) return; let o=0; for(let r=0;r<L.n.length;r++){ const n=L.n[r], xs=[], zs=[]; for(let j=0;j<n;j++){ xs.push(ox+L.p[(o+j)*2]/10); zs.push(oz+L.p[(o+j)*2+1]/10); } o+=n; fn(r,xs,zs); } }
function buildBase(t){
  const J=t.J, ox=t.ox, oz=t.oz, grp=new T.Group();
  const gq=new T.PlaneGeometry(TILE,TILE,1,1); gq.rotateX(-Math.PI/2); gq.translate(ox+TILE/2,0,oz+TILE/2); const uv=gq.attributes.uv, gp=gq.attributes.position;
  for(let j=0;j<gp.count;j++) uv.setXY(j,gp.getX(j)/9,gp.getZ(j)/9);
  const gm=new T.Mesh(gq,MATS.ground); gm.receiveShadow=true; grp.add(gm);
  const LM=['grass','grass','forest','field','grass','sand','road','road'];
  if(J.la) for(const k in J.la){ const m=polyMesh(J.la[k].v,J.la[k].i,ox,oz,.012,MATS[LM[k]]||MATS.grass,6); if(m) grp.add(m); }
  if(J.wa){ const m=polyMesh(J.wa.v,J.wa.i,ox,oz,.02,MATS.water,20); if(m) grp.add(m); }
  const WG=Geo(); lines(J.wl,ox,oz,(r,xs,zs)=>ribbon(WG,xs,zs,Math.max(1.5,J.wl.w[r]/10),.018,null,true)); const wg=finishGeo(WG,false); if(wg) grp.add(new T.Mesh(wg,MATS.water));
  const RG=Geo(), MG=Geo(); t.roads=[];
  lines(J.r,ox,oz,(r,xs,zs)=>{ const k=J.r.k[r], w=J.r.w[r]/10, fl=J.r.f[r]; ribbon(RG,xs,zs,w,RY[k]||.03,null,true);
    if(k<=4&&w>=7&&!(fl&1)) ribbon(MG,xs,zs,.16,(RY[k]||.03)+.004,null,false);
    t.roads.push({xs,zs,k,w,fl,id:J.r.id[r],nm:J.r.nm[r]}); });
  const rg=finishGeo(RG,false); if(rg){ const m=new T.Mesh(rg,MATS.road); m.receiveShadow=true; grp.add(m); }
  const mg=finishGeo(MG,false); if(mg){ const m=new T.Mesh(mg,MARK); m.material.opacity=.55; grp.add(m); }
  // rails: ballast + sleepers colour; MRT on a viaduct
  const LG=Geo(), VG=Geo();
  lines(J.rl,ox,oz,(r,xs,zs)=>{ const elev=J.rl.k[r]===1&&(J.rl.f[r]&2); if(elev){ ribbon(VG,xs,zs,8.6,11.2,[205,200,190],false); ribbon(VG,xs,zs,6.5,11.35,[95,92,88],false);
      for(let j=1;j<xs.length;j++){ const L=Math.hypot(xs[j]-xs[j-1],zs[j]-zs[j-1]); for(let s=0;s<L;s+=32){ const f=s/L, x=xs[j-1]+(xs[j]-xs[j-1])*f, z=zs[j-1]+(zs[j]-zs[j-1])*f; pillar(VG,x,z,11.1); } } }
    else { ribbon(LG,xs,zs,3.4,.05,[110,100,88],false); ribbon(LG,xs,zs,1.6,.07,[60,56,52],false); } });
  for(const G of [LG,VG]){ const g=finishGeo(G,true); if(g){ const m=new T.Mesh(g,RAIL); m.castShadow=G===VG; m.receiveShadow=true; grp.add(m); } }
  scene.add(grp); t.base=grp;
}
function pillar(G,x,z,h){ const s=.7, c=[196,192,184]; for(const [nx,nz] of [[1,0],[-1,0],[0,1],[0,-1]]){ const px=x+nx*s, pz=z+nz*s, tx=-nz*s, tz=nx*s;
  const a=vtx(G,px-tx,0,pz-tz,nx,0,nz,0,0,c), b=vtx(G,px+tx,0,pz+tz,nx,0,nz,0,0,c), cc=vtx(G,px+tx,h,pz+tz,nx,0,nz,0,0,c), d=vtx(G,px-tx,h,pz-tz,nx,0,nz,0,0,c); G.i.push(a,cc,b,a,d,cc); } }
// ---------- collision: 1 m raster per tile (1 = building, 2 = water)
function raster(t){
  const g=new Uint8Array(TILE*TILE), J=t.J;
  const fill=(xs,zs,val,only)=>{ const n=xs.length; let z0=1e9,z1=-1e9; for(const z of zs){ z0=Math.min(z0,z); z1=Math.max(z1,z); }
    for(let zi=Math.max(0,Math.ceil(z0)); zi<=Math.min(TILE-1,Math.floor(z1)); zi++){ const zc=zi+.5, X=[];
      for(let j=0;j<n;j++){ const j2=(j+1)%n, a=zs[j], b=zs[j2]; if((a<=zc&&b>zc)||(b<=zc&&a>zc)) X.push(xs[j]+(zc-a)/(b-a)*(xs[j2]-xs[j])); }
      X.sort((p,q)=>p-q); for(let k=0;k+1<X.length;k+=2){ for(let xi=Math.max(0,Math.ceil(X[k]-.5)); xi<=Math.min(TILE-1,Math.floor(X[k+1]-.5)); xi++){ const c=zi*TILE+xi; if(only==null||g[c]===only) g[c]=val; } } } };
  if(J.wa){ const V=J.wa.v, I=J.wa.i; for(let j=0;j<I.length;j+=3){ const xs=[],zs=[]; for(const q of [I[j],I[j+1],I[j+2]]){ xs.push(V[q*2]/10); zs.push(V[q*2+1]/10); } fill(xs,zs,2); } }
  if(J.wl){ let o=0; for(let r=0;r<J.wl.n.length;r++){ const n=J.wl.n[r], w=J.wl.w[r]/20; if(w>=2) for(let j=0;j+1<n;j++){ const ax=J.wl.p[(o+j)*2]/10, az=J.wl.p[(o+j)*2+1]/10, bx=J.wl.p[(o+j+1)*2]/10, bz=J.wl.p[(o+j+1)*2+1]/10, L=Math.hypot(bx-ax,bz-az)||1, px=-(bz-az)/L*w, pz=(bx-ax)/L*w;
      fill([ax+px,bx+px,bx-px,ax-px],[az+pz,bz+pz,bz-pz,az-pz],2); } o+=n; } }
  if(J.b){ const B=J.b; for(let id=0;id<B.n.length;id++){ const n=B.n[id], o=B.o[id], xs=[], zs=[]; if(B.m[id]>25) continue; for(let j=0;j<n;j++){ xs.push(B.p[(o+j)*2]/10); zs.push(B.p[(o+j)*2+1]/10); } fill(xs,zs,1); } }
  if(J.r){ let o=0; for(let r=0;r<J.r.n.length;r++){ const n=J.r.n[r], w=J.r.w[r]/20+.6; for(let j=0;j+1<n;j++){ const ax=J.r.p[(o+j)*2]/10, az=J.r.p[(o+j)*2+1]/10, bx=J.r.p[(o+j+1)*2]/10, bz=J.r.p[(o+j+1)*2+1]/10, L=Math.hypot(bx-ax,bz-az)||1, px=-(bz-az)/L*w, pz=(bx-ax)/L*w;
      fill([ax+px,bx+px,bx-px,ax-px],[az+pz,bz+pz,bz-pz,az-pz],0,2); } o+=n; } }   // roads and bridges cross water
  t.grid=g;
}
// ---------- minimap image per tile (roads + water), 200 px per km
function miniImg(t){ const c=document.createElement('canvas'); c.width=c.height=200; const g=c.getContext('2d'), s=.2, J=t.J;
  g.fillStyle='#3a3f45'; g.fillRect(0,0,200,200);
  const tri=(V,I,col)=>{ g.fillStyle=col; g.beginPath(); for(let j=0;j<I.length;j+=3){ for(let k=0;k<3;k++){ const q=I[j+k]; const x=V[q*2]/10*s, z=V[q*2+1]/10*s; k?g.lineTo(x,z):g.moveTo(x,z); } g.closePath(); } g.fill(); };
  if(J.la) for(const k in J.la) tri(J.la[k].v,J.la[k].i,k<3?'#3f5a36':'#4a5238');
  if(J.wa) tri(J.wa.v,J.wa.i,'#2f6f9a');
  g.lineCap='round';
  if(J.b){ g.fillStyle='#585d63'; const B=J.b; g.beginPath(); for(let id=0;id<B.n.length;id++){ const n=B.n[id], o=B.o[id]; for(let j=0;j<n;j++){ const x=B.p[(o+j)*2]/10*s, z=B.p[(o+j)*2+1]/10*s; j?g.lineTo(x,z):g.moveTo(x,z); } g.closePath(); } g.fill(); }
  if(J.r){ const W=[3.4,3,2.6,2.2,1.8,1.3,1.1,.9,.7,.6,.5], C=['#ffb74d','#ffcc80','#fff3c4','#f5f5f5','#e0e0e0','#cfcfcf','#c4c4c4','#bdbdbd','#a8a8a8','#9e9e9e','#8d8d8d'];
    for(let pass=10;pass>=0;pass--){ let o=0; g.strokeStyle=C[pass]; g.lineWidth=W[pass]; g.beginPath(); for(let r=0;r<J.r.n.length;r++){ const n=J.r.n[r]; if(J.r.k[r]===pass){ for(let j=0;j<n;j++){ const x=J.r.p[(o+j)*2]/10*s, z=J.r.p[(o+j)*2+1]/10*s; j?g.lineTo(x,z):g.moveTo(x,z); } } o+=n; } g.stroke(); } }
  return c; }
// ---------- streaming
async function loadTile(tx,tz){
  const k=key(tx,tz); if(RM.tiles.has(k)) return; const t={tx,tz,ox:tx*TILE,oz:tz*TILE,J:null,blk:{},meshes:{},base:null,grid:null,state:'load'}; RM.tiles.set(k,t);
  if(!RM.have.has(k)){ t.state='empty'; return; }
  try{ t.J=await getTile(tx,tz); }catch(e){ t.state='fail'; RM.err=String(e.message||e); return; }
  const B=t.J.b; if(B){ B.o=new Uint32Array(B.n.length); let o=0; for(let id=0;id<B.n.length;id++){ B.o[id]=o; o+=B.n[id]; }
    for(let id=0;id<B.n.length;id++){ const o2=B.o[id]; const bx=Math.min(NSUB-1,Math.max(0,Math.floor(B.p[o2*2]/10/SUB))), bz=Math.min(NSUB-1,Math.max(0,Math.floor(B.p[o2*2+1]/10/SUB))); (t.blk[bz*NSUB+bx]=t.blk[bz*NSUB+bx]||[]).push(id); } }
  raster(t); buildBase(t); RM.mini.set(k,miniImg(t)); indexRoads(t); t.state='ok';
}
function dropTile(k){ const t=RM.tiles.get(k); if(!t) return; for(const bi in t.meshes) disposeGrp(t.meshes[bi]); if(t.base) disposeGrp(t.base); RM.tiles.delete(k); RM.mini.delete(k);
  RM.pieces=RM.pieces.filter(p=>p.t!==t); rebuildEnds(); }
function disposeGrp(g){ if(!g) return; scene.remove(g); g.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); }
let streaming=false;
async function stream(force){
  if(streaming) return; streaming=true;
  try{ const px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z, cx=tOf(px), cz=tOf(pz), R=1;
    const want=[]; for(let a=-R;a<=R;a++) for(let b=-R;b<=R;b++) want.push([cx+a,cz+b]);
    want.sort((p,q)=>Math.hypot(p[0]*TILE+500-px,p[1]*TILE+500-pz)-Math.hypot(q[0]*TILE+500-px,q[1]*TILE+500-pz));
    for(const [a,b] of want) if(!RM.tiles.has(key(a,b))){ await loadTile(a,b); if(!force) break; }
    for(const k of [...RM.tiles.keys()]){ const t=RM.tiles.get(k); if(Math.abs(t.tx-cx)>R+1||Math.abs(t.tz-cz)>R+1) dropTile(k); }
    // building blocks by distance (a few per call so the frame rate stays smooth)
    let built=0; const todo=[];
    for(const t of RM.tiles.values()){ if(t.state!=='ok') continue;
      for(const bi in t.blk){ const bx=t.ox+(bi%NSUB+.5)*SUB, bz=t.oz+(Math.floor(bi/NSUB)+.5)*SUB, d=Math.hypot(bx-px,bz-pz);
        if(d<RAD+SUB*.7&&!t.meshes[bi]) todo.push([d,t,bi]); else if(d>KEEP+SUB*.7&&t.meshes[bi]){ disposeGrp(t.meshes[bi]); delete t.meshes[bi]; } } }
    todo.sort((p,q)=>p[0]-q[0]); for(const [,t,bi] of todo){ t.meshes[bi]=buildBlock(t,bi)||new T.Group(); if(++built>=(force?99:2)) break; }
  }finally{ streaming=false; }
}
// ---------- collision + zone overrides
function tileAt(x,z){ return RM.tiles.get(key(tOf(x),tOf(z))); }
function cellVal(x,z){ const t=tileAt(x,z); if(!t||!t.grid) return 0; const xi=Math.floor(x-t.ox), zi=Math.floor(z-t.oz); return t.grid[zi*TILE+xi]; }
function nearPlace(x,z){ let best=null, bd=1e18; for(const p of RM.places){ if(p[2]<2) continue; const d=((p[3]-x)**2+(p[4]-z)**2)*(1+p[2]*.35); if(d<bd){ bd=d; best=p; } } return best; }
// ---------- road graph + simple traffic that drives on the left, like Dhaka
function indexRoads(t){ for(const r of t.roads){ if(r.k>8) continue; const L=[0]; for(let j=1;j<r.xs.length;j++) L.push(L[j-1]+Math.hypot(r.xs[j]-r.xs[j-1],r.zs[j]-r.zs[j-1])); r.L=L; r.len=L[L.length-1]; r.t=t; if(r.len>4) RM.pieces.push(r); } rebuildEnds(); }
const ek=(x,z)=>Math.round(x*2)+'|'+Math.round(z*2);
function rebuildEnds(){ RM.ends.clear(); for(const r of RM.pieces){ const n=r.xs.length-1; for(const [e,x,z] of [[0,r.xs[0],r.zs[0]],[1,r.xs[n],r.zs[n]]]){ const k=ek(x,z); (RM.ends.get(k)||RM.ends.set(k,[]).get(k)).push([r,e]); } } }
function at(r,s){ const L=r.L; let j=1; while(j<L.length-1&&L[j]<s) j++; const f=(s-L[j-1])/Math.max(.001,L[j]-L[j-1]); return [r.xs[j-1]+(r.xs[j]-r.xs[j-1])*f,r.zs[j-1]+(r.zs[j]-r.zs[j-1])*f,Math.atan2(r.xs[j]-r.xs[j-1],r.zs[j]-r.zs[j-1])]; }
const MIX=[['bus','car','microbus','truck','dbus','car'],['bus','car','cng','truck','microbus','bus'],['bus','car','cng','microbus','leguna','bike'],['car','cng','bus','microbus','bike','leguna'],['cng','car','rickshaw','bike','leguna','car'],['rickshaw','cng','car','bike','rickshaw','cng'],['rickshaw','rickshaw','cng','bike','car','rickshaw'],['rickshaw','bike'],['rickshaw','cng','car','bike']];
function spawnTraffic(px,pz){ const cand=RM.pieces.filter(r=>{ const m=Math.floor(r.xs.length/2), d=Math.hypot(r.xs[m]-px,r.zs[m]-pz); return d>70&&d<260&&r.k<=8; }); if(!cand.length) return;
  const r=pick(cand), dir=(r.fl&1)?1:(Math.random()<.5?1:-1), s=rand(0,r.len), type=pick(MIX[Math.min(8,r.k)]);
  const [x,z,h]=at(r,s); const v=makeVehicle(type,x,z,dir>0?h:h+Math.PI); v.ai=true; v.rmT=1;
  RM.traffic.push({v,r,s,dir,lane:(r.fl&1)?rand(-.2,.25)*r.w:r.w*rand(.18,.3),sp:0}); }
function trafficTick(dt){
  const px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z, N=IS_TOUCH?14:30;
  RM.trafT-=dt; if(RM.trafT<=0&&RM.traffic.length<N){ RM.trafT=.25; spawnTraffic(px,pz); }
  for(let i=RM.traffic.length-1;i>=0;i--){ const a=RM.traffic[i], v=a.v;
    if(v===player.inVeh||!v.ai||v.dead){ v.rmT=0; RM.traffic.splice(i,1); continue; }
    if(Math.hypot(v.x-px,v.z-pz)>340||!RM.pieces.includes(a.r)){ removeVehicle(v); RM.traffic.splice(i,1); continue; }
    const max=({bus:9,dbus:8,truck:8,rickshaw:4,bike:11,car:12,cng:9,microbus:11,leguna:8,minibus:9})[v.type]||9;
    let want=max*(a.r.k<=2?1.2:a.r.k>=6?.7:1)*(1-water.level*.6), fx=Math.sin(v.h), fz=Math.cos(v.h);
    const gap=(o)=>{ const dx=o.x-v.x, dz=o.z-v.z, ah=dx*fx+dz*fz, sd=Math.abs(-dx*fz+dz*fx); return ah>0&&sd<2.2?ah:1e9; };
    let g=gap(player.inVeh||player); for(const b of RM.traffic) if(b!==a) g=Math.min(g,gap(b.v)); for(const p of police) g=Math.min(g,gap(p));
    if(g<14) want=Math.min(want,Math.max(0,(g-5)*1.1));
    a.sp+=(want-a.sp)*Math.min(1,dt*(want<a.sp?3:.8)); a.s+=a.dir*a.sp*dt;
    if(a.s<0||a.s>a.r.len){ const endX=a.s<0?a.r.xs[0]:a.r.xs[a.r.xs.length-1], endZ=a.s<0?a.r.zs[0]:a.r.zs[a.r.zs.length-1];
      const opts=(RM.ends.get(ek(endX,endZ))||[]).filter(([r,e])=>r!==a.r&&r.k<=8&&!((r.fl&1)&&e===1));
      if(opts.length){ const [r,e]=pick(opts); a.r=r; a.dir=e===0?1:-1; a.s=e===0?0:r.len; a.lane=(r.fl&1)?a.lane*.3:r.w*rand(.18,.3); }
      else { a.dir=-a.dir; a.s=Math.max(0,Math.min(a.r.len,a.s)); } }
    const [x,z,h]=at(a.r,a.s), hh=a.dir>0?h:h+Math.PI, lx=Math.cos(hh), lz=-Math.sin(hh);
    const tx=x-lx*a.lane, tz=z-lz*a.lane;                // keep left
    v.h=lerpAngle(v.h,hh,Math.min(1,dt*6)); v.yawRate=0; v.accel=0; v.x+=(tx-v.x)*Math.min(1,dt*5); v.z+=(tz-v.z)*Math.min(1,dt*5); v.spd=a.sp;
    bodyMotion(v,dt); v.mesh.visible=true; }
}
// ---------- minimap (north-up tiles, rotated like the original)
function drawMiniReal(){
  const dpr=Math.min(2,devicePixelRatio||1), W=mini.width=mini.clientWidth*dpr, H=mini.height=mini.clientHeight*dpr; const sc=W/300;
  const cx=player.inVeh?player.inVeh.x:player.x, cz=player.inVeh?player.inVeh.z:player.z;
  mg.fillStyle='#2b3138'; mg.fillRect(0,0,W,H); mg.save(); mg.translate(W/2,H*.62); mg.rotate(Math.PI+camYaw); mg.scale(sc,sc); mg.translate(-cx,-cz);
  for(const [k,img] of RM.mini){ const t=RM.tiles.get(k); if(t) mg.drawImage(img,t.ox,t.oz,TILE,TILE); }
  for(const a of RM.traffic){ mg.fillStyle='#9fd0ff'; mg.fillRect(a.v.x-1.5,a.v.z-1.5,3,3); }
  mg.restore(); mg.fillStyle='#ffd23c'; mg.beginPath(); mg.moveTo(W/2,H*.62-9*dpr); mg.lineTo(W/2-6*dpr,H*.62+6*dpr); mg.lineTo(W/2+6*dpr,H*.62+6*dpr); mg.closePath(); mg.fill();
  mg.fillStyle='rgba(255,255,255,.75)'; mg.font=`${9*dpr}px sans-serif`; mg.fillText('© OpenStreetMap',4*dpr,H-5*dpr);
}
// ---------- start free roam on the real map
function nearestRoadPoint(x,z,maxK){ let best=null,bd=1e18; for(const r of RM.pieces){ if(r.k>maxK) continue; for(let j=0;j<r.xs.length;j++){ const d=(r.xs[j]-x)**2+(r.zs[j]-z)**2; if(d<bd){ bd=d; best=[r,j]; } } } return best; }
function start(){
  resetRunState(); useHero(0); const H=hero();
  const rp=nearestRoadPoint(RM.spawn.x,RM.spawn.z,4); let x=RM.spawn.x, z=RM.spawn.z, h=0;
  if(rp){ const [r,j]=rp, j2=Math.min(r.xs.length-1,j+1), j1=j2-1; h=Math.atan2(r.xs[j2]-r.xs[j1],r.zs[j2]-r.zs[j1]); const lx=Math.cos(h), lz=-Math.sin(h); x=r.xs[j]-lx*(r.w/2+2.2); z=r.zs[j]-lz*(r.w/2+2.2); }
  for(let t=0;t<60&&!walkable(x,z);t++){ x+=rand(-3,3); z+=rand(-3,3); }
  Object.assign(player,{hp:H.maxHp,fall:0,punchT:0,amp:0,y:.15,inVeh:null,x,z,h});
  HEROES.forEach((Q,i)=>{ Object.assign(Q.st,{x:x+i*1.2,z,h}); const v=Q.st.ownVeh; if(v){ const lx=Math.cos(h), lz=-Math.sin(h); Object.assign(v,{x:x+lx*(2.6+i*0)+Math.sin(h)*(i*6),z:z+lz*2.6+Math.cos(h)*(i*6),h,spd:0,y:0,fixed:true,ai:false}); } });
  state.freeRoam=true; state.step=MISSIONS.length; weatherCleared=true; state.money=H.money+2000; state.clock=10.5*3600;
  rainLevel=rainTarget=0; cloudLevel=cloudTarget=.35; water.level=water.target=0;
  state.checkpoint={x,z}; state.runLive=true; camYaw=h; updateCamera(0,true);
  enterGame(); const P=nearPlace(x,z);
  toast(`🗺️ আসল ঢাকা (বেটা) — ${P?P[0]+' থেকে শুরু। ':''}OpenStreetMap-এর আসল রাস্তা আর বিল্ডিং। মিশন আসছে পরের আপডেটে।`,6);
}
// ---------- hooks used by the game
async function boot(){
  makeMats();
  try{ const r=await fetch('map/index.json'); if(!r.ok) throw new Error('index '+r.status); RM.idx=await r.json(); }catch(e){ RM.err='ম্যাপ ফাইল পাওয়া যায়নি (ইন্টারনেট লাগবে)'; RM.on=false; return false; }
  RM.places=RM.idx.places||[]; for(const [a,b] of RM.idx.tiles) RM.have.add(key(a,b));
  if(DECKS) DECKS.length=0;
  // the real map replaces the grid city's collision, ground and names
  walkable=(x,z)=>cellVal(x,z)===0; onRoad=()=>true; roadAt=()=>true;
  zoneAt=(x,z)=>{ const p=nearPlace(x,z); return p?p[0]:'ঢাকা'; }; zoneKindAt=()=>'mirpur';
  drawMini=drawMiniReal; toggleMap=()=>toast('🗺️ আসল ঢাকার বড় ম্যাপ আসছে পরের আপডেটে — আপাতত ছোট ম্যাপ দেখো',3);
  continueGame=start; newGame=async()=>start(); playGig=async()=>start();
  captureRun=()=>SAVE.run;            // the classic story's saved progress stays untouched while exploring the real map
  player.x=RM.spawn.x; player.z=RM.spawn.z; await stream(true); RM.ok=true; return true;
}
function thinFog(){ const cy=camera.position.y; scene.fog.density*=1-.55*Math.min(1,Math.max(0,(cy-20)/140)); }   // haze thins when flying high
function frame(dt){
  if(beam) beam.visible=ring.visible=arrow.visible=false;
  updatePlayer(dt); trafficTick(dt);
  for(const v of vehicles) if(!v.rmT) bodyMotion(v,dt);
  syncPeds(); syncPlayer(); syncWeapons(dt);
  if(state.failT>0){ state.failT-=dt; if(state.failT<=0) respawn(); }
  water.level+=clamp(water.target-water.level,-dt*.02,dt*.01); waterMesh.visible=water.level>.008; waterMesh.position.set(player.x,water.level,player.z); waterMat.opacity=clamp(.25+water.level*1.25,0,.93);
  if(window._groundMat) window._groundMat.roughness=.62-rainLevel*.38;
  updateRain(dt); updateSky(dt); thinFog(); fxTick(dt);
  RM.streamT-=dt; if(RM.streamT<=0){ RM.streamT=.25; stream(false); }
  if(AU.ctx) AU.rainG.gain.value=.04+rainLevel*.22;
  updateCamera(dt,false); miniT-=dt; if(miniT<=0){ miniT=1/15; drawMini(); } updateHUD(dt); drawFrame();
}
function menu(dt){
  trafficTick(dt); updateRain(dt); updateSky(dt); thinFog(); RM.streamT-=dt; if(RM.streamT<=0){ RM.streamT=.4; stream(false); }
  R_menuA+=dt*.03; const x=player.x, z=player.z; camera.position.set(x+Math.sin(R_menuA)*120,70,z+Math.cos(R_menuA)*120); camera.lookAt(x-Math.sin(R_menuA)*40,5,z-Math.cos(R_menuA)*40); drawFrame();
}
let R_menuA=0;
// home-screen switch between the classic grid city and the real map
function addSwitch(){ const c=$('contBtn'); if(!c||$('rmSwitch')) return; const b=document.createElement('button'); b.id='rmSwitch'; b.className='btn ghost'; b.style.marginTop='8px';
  b.textContent=on?'⬅ ক্লাসিক ঢাকায় ফিরে যাও':'🗺️ আসল ঢাকা (বেটা) — OpenStreetMap'; b.onclick=()=>{ try{ persist(); }catch(e){} location.search=on?'':'?map=real'; };
  c.insertAdjacentElement('afterend',b); }
return {get on(){ return RM.on; },boot,frame,menu,start,addSwitch,RM};
})();
