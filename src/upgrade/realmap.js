// ================= আসল ঢাকা (beta): the real Greater Dhaka from OpenStreetMap, streamed in 1 km tiles.
// Open with ?map=real. Buildings are extruded from real footprints (height from floors), roads/rivers/parks follow the map.
// Map data © OpenStreetMap contributors, ODbL. Tiles are built by tools/osm_extract.py + tools/osm_tiles.py.
const RMAP=(()=>{
const T=THREE, MQ=new URLSearchParams(location.search).get('map'), on=MQ==='real'||(MQ!=='classic'&&/^https?:$/.test(location.protocol));
const TILE=1000, SUB=250, NSUB=TILE/SUB;
const RAD=IS_TOUCH?430:720, KEEP=RAD+220;               // building meshes inside RAD, dropped beyond KEEP
const RM={on,idx:null,have:new Set(),tiles:new Map(),places:[],traffic:[],pieces:[],ends:new Map(),spawn:{x:-1010,z:4705},ok:false,err:'',streamT:0,trafT:0,mini:new Map(),failN:new Map()};
// ---------- data
async function getTile(tx,tz){   // a slow or dropped phone connection must not hang the map: time out and try again later
  const ac=typeof AbortController!=='undefined'?new AbortController():null, tm=ac?setTimeout(()=>ac.abort(),15000):0;
  let b; try{ const r=await fetch(`map/t/${tx}_${tz}.json.gz`,ac?{signal:ac.signal}:undefined); if(!r.ok) throw new Error('tile '+r.status); b=new Uint8Array(await r.arrayBuffer()); }
  catch(e){ throw new Error(e&&e.name==='AbortError'?'timeout':String(e&&e.message||e)); } finally{ clearTimeout(tm); }
  if(b[0]===0x1f&&b[1]===0x8b) b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(b));
}
const key=(tx,tz)=>tx+'_'+tz, tOf=v=>Math.floor(v/TILE);
// ---------- thin solid things cars and the player must not pass through: metro pillars, electric poles, lamp posts, tree trunks, stalls
const POST=new Map(), pk=(x,z)=>Math.floor(x/16)+'_'+Math.floor(z/16);
function addPost(x,z,r,own){ const k=pk(x,z); let a=POST.get(k); if(!a) POST.set(k,a=[]); a.push([x,z,r,own]); }
function dropPosts(own){ for(const [k,a] of POST){ const b=a.filter(p=>p[3]!==own); if(!b.length) POST.delete(k); else if(b.length!==a.length) POST.set(k,b); } }
function postsNear(x,z,f){ const gx=Math.floor(x/16), gz=Math.floor(z/16); for(let a=-1;a<=1;a++) for(let b=-1;b<=1;b++){ const L=POST.get((gx+a)+'_'+(gz+b)); if(L) for(const p of L) f(p); } }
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
  MATS.ornate=S({map:ornateTex(),vertexColors:true,roughness:.9});
  MATS.glass.vertexColors=true; MATS.glass.needsUpdate=true;
  asphaltTex.repeat.set(1,1); window._groundMat=MATS.road;
  ROOF=S({vertexColors:true,roughness:.93}); RAIL=S({vertexColors:true,roughness:.85});
  MARK=S({color:0xeeeeee,roughness:.6,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
}
// Old Dhaka facade: arched windows with ornate frames, louvred shutters, iron balconies, pilasters and dentil cornices (original drawing)
function ornateTex(){ return canvasTex(256,256,(g,w,h)=>{ g.fillStyle='#f2ede2'; g.fillRect(0,0,w,h); noise(g,w,h,1100,.07,5);
  for(let i=0;i<10;i++){ g.fillStyle='rgba(40,34,24,.13)'; g.fillRect(rand(0,w),rand(0,h*.5),rand(3,9),h*rand(.3,.9)); }
  for(let by=0;by<2;by++) for(let bx=0;bx<2;bx++){ g.save(); g.translate(bx*128,by*128);
    g.fillStyle='#fbf8f0'; g.fillRect(0,0,10,128); g.fillRect(118,0,10,128); g.fillStyle='rgba(0,0,0,.18)'; g.fillRect(10,0,3,128); g.fillRect(115,0,3,128);
    for(const x of [1,119]){ g.fillStyle='#fffdf6'; g.fillRect(x-1,8,10,6); g.fillRect(x-1,96,10,5); }
    g.fillStyle='#fffaf0'; g.beginPath(); g.moveTo(28,104); g.lineTo(28,46); g.arc(64,46,36,Math.PI,0); g.lineTo(100,104); g.closePath(); g.fill();
    g.strokeStyle='rgba(0,0,0,.22)'; g.lineWidth=2; g.stroke();
    for(let k=0;k<=10;k++){ const a=Math.PI+k/10*Math.PI; g.fillStyle='#fffdf8'; g.beginPath(); g.arc(64+Math.cos(a)*38,46+Math.sin(a)*38,4,0,7); g.fill(); g.strokeStyle='rgba(0,0,0,.18)'; g.lineWidth=1; g.stroke(); }
    g.fillStyle='#fffdf8'; g.fillRect(58,4,12,12); g.strokeRect(58,4,12,12);
    g.fillStyle='#24302a'; g.beginPath(); g.moveTo(36,100); g.lineTo(36,48); g.arc(64,48,28,Math.PI,0); g.lineTo(92,100); g.closePath(); g.fill();
    g.strokeStyle='#d9cfa8'; g.lineWidth=1.5; for(let k=0;k<7;k++){ const a=Math.PI+k/6*Math.PI; g.beginPath(); g.moveTo(64,48); g.lineTo(64+Math.cos(a)*27,48+Math.sin(a)*27); g.stroke(); }
    const sh=pick(['#2f7d6b','#2e7d32','#3b6fa0','#5d7f3a','#2a6f7a']); g.fillStyle=sh; g.fillRect(37,52,26,48); g.fillRect(65,52,26,48);
    g.fillStyle='rgba(0,0,0,.28)'; for(let y=55;y<98;y+=5){ g.fillRect(37,y,26,2); g.fillRect(65,y,26,2); }
    g.strokeStyle='#1d1d1d'; g.lineWidth=2; g.beginPath(); g.moveTo(22,86); g.lineTo(106,86); g.moveTo(22,104); g.lineTo(106,104); g.stroke();
    for(let x=26;x<104;x+=10){ g.beginPath(); g.arc(x+5,95,4,0,7); g.stroke(); }
    g.fillStyle='#fffaf0'; g.fillRect(0,110,128,10); g.fillStyle='rgba(0,0,0,.25)'; g.fillRect(0,120,128,4); g.fillStyle='#fffdf6'; for(let x=2;x<128;x+=8) g.fillRect(x,110,5,6);
    for(const x of [16,112]){ g.fillStyle='#fffaf2'; g.beginPath(); g.arc(x,30,7,0,7); g.fill(); g.fillStyle=pick(['#c9a24a','#b5655a','#6a8f6a']); g.beginPath(); g.arc(x,30,3,0,7); g.fill(); }
    g.restore(); } }); }
const OLDZ=[[-2300,8650,2800,11200]], BUSY=[[1300,8450,380],[-1600,7300,320],[-1000,4650,300],[-600,5350,320],[-420,6900,260],[370,5650,260],[2150,8100,360],[-3190,-770,320],[-2850,180,260]];
function oldDhaka(x,z){ return OLDZ.some(b=>x>b[0]&&z>b[1]&&x<b[2]&&z<b[3]); }
function busy(x,z){ return oldDhaka(x,z)||BUSY.some(b=>Math.hypot(x-b[0],z-b[1])<b[2]); }
const OLD_TINTS=['#a8d8bf','#7cc4bb','#f0d27a','#eaa79a','#a9cfe8','#f2e6c4','#c7e3a0','#e8b96f','#d9c2e6','#f4efe4','#9fd3c7','#f3c6a5'].map(h=>{ const c=new THREE.Color(h); return [c.r*255|0,c.g*255|0,c.b*255|0]; });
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
    const r=hash(Math.round(xs[0]*10),Math.round(zs[0]*10)), old=h<=30&&k!==3&&k!==4&&oldDhaka(xs[0],zs[0]);
    const mat=old?(r<.5?'ornate':r<.66?'colonial':r<.78?'brick':r<.88?'market':'apt'):facadeFor(k,r,h,Math.abs(A));
    const plain=mat==='glass'||mat==='brick'||mat==='market', col=plain?WHITE:old?OLD_TINTS[Math.floor(r*977)%OLD_TINTS.length]:TINTS[Math.floor(r*977)%TINTS.length];
    const G=per[mat]||(per[mat]=Geo()); let acc=0;
    for(let j=0;j<n;j++){ const j2=(j+1)%n, ax=xs[j], az=zs[j], bx=xs[j2], bz=zs[j2], dx=bx-ax, dz=bz-az, L=Math.hypot(dx,dz); if(L<.05) continue;
      let nx=dz/L, nz=-dx/L; if(A<0){ nx=-nx; nz=-nz; }
      const u0=acc/8, u1=(acc+L)/8, v0=mh/6.8, v1=h/6.8; acc+=L;
      const a=vtx(G,ax,mh,az,nx,0,nz,u0,v0,col), b=vtx(G,bx,mh,bz,nx,0,nz,u1,v0,col), c=vtx(G,bx,h,bz,nx,0,nz,u1,v1,col), d=vtx(G,ax,h,az,nx,0,nz,u0,v1,col);
      if(A>0) G.i.push(a,c,b,a,d,c); else G.i.push(a,b,c,a,c,d);
      if(old&&L>1.8) for(const [y0,y1,o] of (IS_TOUCH?[[h-.55,h+.2,.38]]:[[h-.55,h+.2,.38],[3.05,3.35,.22]])){   // cornice + shop-line band: a front face and its shadowed underside
        const cc=[238,232,216], ox=nx*o, oz=nz*o, e=vtx(roof,ax+ox,y0,az+oz,nx,0,nz,.01,.01,cc), f=vtx(roof,bx+ox,y0,bz+oz,nx,0,nz,.01,.01,cc), g2=vtx(roof,bx+ox,y1,bz+oz,nx,0,nz,.01,.01,cc), k2=vtx(roof,ax+ox,y1,az+oz,nx,0,nz,.01,.01,cc);
        if(A>0) roof.i.push(e,g2,f,e,k2,g2); else roof.i.push(e,f,g2,e,g2,k2);
        const sc=[170,164,150], u0=vtx(roof,ax,y0,az,0,-1,0,.01,.01,sc), u1=vtx(roof,bx,y0,bz,0,-1,0,.01,.01,sc), u2=vtx(roof,bx+ox,y0,bz+oz,0,-1,0,.01,.01,sc), u3=vtx(roof,ax+ox,y0,az+oz,0,-1,0,.01,.01,sc);
        const cy=(bx-ax)*(oz)-(bz-az)*(ox); if(cy>0) roof.i.push(u0,u1,u2,u0,u2,u3); else roof.i.push(u0,u2,u1,u0,u3,u2); } }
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
function strip(G,xs,zs,off,y0,y1,col){ const n=xs.length; if(n<2) return;   // vertical wall along a line (both faces)
  for(let j=0;j<n;j++){ const a=Math.max(0,j-1), b=Math.min(n-1,j+1); let dx=xs[b]-xs[a], dz=zs[b]-zs[a]; const L=Math.hypot(dx,dz)||1; dx/=L; dz/=L; const nx=-dz, nz=dx, x=xs[j]+nx*off, z=zs[j]+nz*off;
    vtx(G,x,y0,z,nx*Math.sign(off),0,nz*Math.sign(off),0,0,col); vtx(G,x,y1,z,nx*Math.sign(off),0,nz*Math.sign(off),0,0,col);
    if(j){ const q=G.p.length/3-4; G.i.push(q,q+2,q+1,q+1,q+2,q+3,q,q+1,q+2,q+1,q+3,q+2); } } }
function ribbon(G,xs,zs,w,y,col,uvw,down){ const n=xs.length; if(n<2) return;
  for(let j=0;j<n;j++){ const a=Math.max(0,j-1), b=Math.min(n-1,j+1); let dx=xs[b]-xs[a], dz=zs[b]-zs[a]; const L=Math.hypot(dx,dz)||1; dx/=L; dz/=L;
    const px=-dz*w/2, pz=dx*w/2, ys=Array.isArray(y)?y[j]:y;
    const ny=down?-1:1; vtx(G,xs[j]+px,ys,zs[j]+pz,0,ny,0,uvw?(xs[j]+px)/8:0,uvw?(zs[j]+pz)/8:0,col); vtx(G,xs[j]-px,ys,zs[j]-pz,0,ny,0,uvw?(xs[j]-px)/8:1,uvw?(zs[j]-pz)/8:0,col);
    if(j){ const q=G.p.length/3-4; if(down) G.i.push(q,q+1,q+2,q+1,q+3,q+2); else G.i.push(q,q+2,q+1,q+1,q+2,q+3); } } }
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
  lines(J.r,ox,oz,(r,xs,zs)=>{ if(DK.ids.has(J.r.id[r])) return; const k=J.r.k[r], w=J.r.w[r]/10, fl=J.r.f[r]; ribbon(RG,xs,zs,w,RY[k]||.03,null,true);
    if(k<=4&&w>=7&&!(fl&1)) ribbon(MG,xs,zs,.16,(RY[k]||.03)+.004,null,false);
    t.roads.push({xs,zs,k,w,fl,id:J.r.id[r],nm:J.r.nm[r]}); });
  const rg=finishGeo(RG,false); if(rg){ const m=new T.Mesh(rg,MATS.road); m.receiveShadow=true; grp.add(m); }
  const mg=finishGeo(MG,false); if(mg){ const m=new T.Mesh(mg,MARK); m.material.opacity=.55; grp.add(m); }
  // rails: ballast + sleepers colour; MRT on a viaduct
  const LG=Geo(), VG=Geo();
  lines(J.rl,ox,oz,(r,xs,zs)=>{ const elev=J.rl.k[r]===1&&(J.rl.f[r]&2); if(elev){ ribbon(VG,xs,zs,8.6,11.2,[205,200,190],false); ribbon(VG,xs,zs,6.5,11.35,[95,92,88],false);
      ribbon(VG,xs,zs,8.6,10.45,[150,146,140],false,true); for(const sd of [4.3,-4.3]) strip(VG,xs,zs,sd,10.45,12.3,[214,209,199]);
      for(let j=1;j<xs.length;j++){ const L=Math.hypot(xs[j]-xs[j-1],zs[j]-zs[j-1]); for(let s=0;s<L;s+=32){ const f=s/L, x=xs[j-1]+(xs[j]-xs[j-1])*f, z=zs[j-1]+(zs[j]-zs[j-1])*f; pillar(VG,x,z,11.1); addPost(x,z,.9,t); } } }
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
  if(J.r){ let o=0; for(let r=0;r<J.r.n.length;r++){ const n=J.r.n[r], w=J.r.w[r]/20+.6; if(DK.ids.has(J.r.id[r])){ o+=n; continue; } for(let j=0;j+1<n;j++){ const ax=J.r.p[(o+j)*2]/10, az=J.r.p[(o+j)*2+1]/10, bx=J.r.p[(o+j+1)*2]/10, bz=J.r.p[(o+j+1)*2+1]/10, L=Math.hypot(bx-ax,bz-az)||1, px=-(bz-az)/L*w, pz=(bx-ax)/L*w;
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
  try{ t.J=await getTile(tx,tz); }catch(e){ const n=(RM.failN.get(k)||0)+1; RM.failN.set(k,n); t.state='fail'; t.retry=performance.now()+Math.min(15000,1500*2**(n-1)); RM.err=String(e.message||e); console.warn('tile',k,RM.err); return; }
  RM.failN.delete(k);
  try{
  const B=t.J.b; if(B){ B.o=new Uint32Array(B.n.length); let o=0; for(let id=0;id<B.n.length;id++){ B.o[id]=o; o+=B.n[id]; }
    for(let id=0;id<B.n.length;id++){ const o2=B.o[id]; const bx=Math.min(NSUB-1,Math.max(0,Math.floor(B.p[o2*2]/10/SUB))), bz=Math.min(NSUB-1,Math.max(0,Math.floor(B.p[o2*2+1]/10/SUB))); (t.blk[bz*NSUB+bx]=t.blk[bz*NSUB+bx]||[]).push(id); } }
  raster(t); buildBase(t); RM.mini.set(k,miniImg(t)); indexRoads(t); t.state='ok';
  }catch(e){ t.state='fail'; t.retry=performance.now()+4000; RM.err='build: '+String(e.message||e); console.error('tile build',k,e); }
}
function dropTile(k){ const t=RM.tiles.get(k); if(!t) return; for(const bi in t.meshes) disposeGrp(t.meshes[bi]); if(t.base) disposeGrp(t.base); RM.tiles.delete(k); RM.mini.delete(k); dropPosts(t);
  RM.pieces=RM.pieces.filter(p=>p.t!==t); rebuildEnds(); }
function disposeGrp(g){ if(!g) return; scene.remove(g); g.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); }
let streaming=false;
async function stream(force){
  if(streaming) return; streaming=true;
  try{ const px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z, cx=tOf(px), cz=tOf(pz), R=1;
    const now=performance.now(); for(const [k,t] of RM.tiles) if(t.state==='fail'&&now>(t.retry||0)) RM.tiles.delete(k);   // retry tiles that failed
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
    deckMeshes(px,pz,force?99:1);
  }finally{ streaming=false; }
}
// ---------- elevated roads (flyovers, expressways) from map/decks.json, driven through the game's own deck system
const DK={list:[],ids:new Set(),mesh:new Map()};
async function loadDecks(){
  let J; try{ const r=await fetch('map/decks.json'); if(!r.ok) return; J=await r.json(); }catch(e){ return; }
  J.decks.forEach((d,i)=>{ for(const id of d.ids) DK.ids.add(id);
    const P=d.p, segL=[]; for(let k=1;k<P.length;k++) segL.push(Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]));
    const L=segL.reduce((a,b)=>a+b,0), S=[]; let k=0, base=0;
    for(let s=0;s<=L+1e-6;s+=IST){ while(k<segL.length-1&&base+segL[k]<s){ base+=segL[k]; k++; } const t=segL[k]?Math.min(1,(s-base)/segL[k]):0, A=P[k], B=P[k+1]||P[k];
      S.push({x:A[0]+(B[0]-A[0])*t,z:A[1]+(B[1]-A[1])*t,y:A[2]+(B[2]-A[2])*t,s}); }
    if(S.length<3) return;
    let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
    for(let j=0;j<S.length;j++){ const p=S[Math.max(0,j-1)], q=S[Math.min(S.length-1,j+1)], l=Math.hypot(q.x-p.x,q.z-p.z)||1, Q=S[j]; Q.tx=(q.x-p.x)/l; Q.tz=(q.z-p.z)/l;
      Q.w=d.W*clamp(.42+.58*Q.y/Math.min(d.H,6),0,1); x0=Math.min(x0,Q.x); x1=Math.max(x1,Q.x); z0=Math.min(z0,Q.z); z1=Math.max(z1,Q.z); }
    const D={id:'rm'+i,kind:d.one?'ovp':'fly',name:d.n||(d.k==='motorway'?'এক্সপ্রেসওয়ে':'ফ্লাইওভার'),H:d.H,W:d.W,S,L:S[S.length-1].s,s0:0,s1:S[S.length-1].s,corners:[],R:85,bb:[x0,z0,x1,z1]};
    DK.list.push(D); DECKS.push(D); });
}
function deckMeshes(px,pz,budget){ let built=0;
  for(const D of DK.list){ const [x0,z0,x1,z1]=D.bb, d=Math.hypot(Math.max(x0-px,0,px-x1),Math.max(z0-pz,0,pz-z1)), has=DK.mesh.has(D);
    if(d<RAD&&!has){ if(built>=budget) continue; built++;
      const parts=[], pl=[]; sweep(D,deckCross(D),0,D.S.length-1,parts);
      for(let s=11;s<D.L;s+=22){ const q=deckAt(D,s); if(q.y<4.4) continue; const bot=q.y-1.9, ry=Math.atan2(q.tx,q.tz);
        parts.push(P(CYL,'#c9c3b8',q.x,bot/2,q.z,.85,bot,.85,0,0,0,.05)); parts.push(P(RB(Math.max(4,D.W*.62),1.2,2.2,.25),'#bfb9ad',q.x,bot-.4,q.z,1,1,1,0,ry+Math.PI/2,0,.05)); pl.push([q.x,q.z]); }
      if(!parts.length){ DK.mesh.set(D,null); continue; }
      const m=new T.Mesh(finish(parts),paintMat); m.castShadow=m.receiveShadow=true; scene.add(m); DK.mesh.set(D,{m,pl}); for(const p of pl) pillars.push(p); }
    else if(has&&d>KEEP){ const o=DK.mesh.get(D); if(o){ scene.remove(o.m); o.m.geometry.dispose(); for(const p of o.pl){ const i=pillars.indexOf(p); if(i>=0) pillars.splice(i,1); } } DK.mesh.delete(D); } }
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
  const r=pick(cand), dir=(r.fl&1)?1:(Math.random()<.5?1:-1), s=rand(0,r.len), type=oldDhaka(px,pz)&&r.k>=3?pick(['rickshaw','rickshaw','rickshaw','cng','bike','rickshaw','leguna','rickshaw']):pick(MIX[Math.min(8,r.k)]);
  const [x,z,h]=at(r,s); const v=makeVehicle(type,x,z,dir>0?h:h+Math.PI); v.ai=true; v.rmT=1;
  RM.traffic.push({v,r,s,dir,lane:(r.fl&1)?rand(-.2,.25)*r.w:r.w*rand(.18,.3),sp:0}); }
function trafficTick(dt){
  const px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z, N=Math.round((IS_TOUCH?14:30)*(busy(px,pz)?1.45:1));
  RM.trafT-=dt; if(RM.trafT<=0&&RM.traffic.length<N){ RM.trafT=.25; spawnTraffic(px,pz); }
  for(let i=RM.traffic.length-1;i>=0;i--){ const a=RM.traffic[i], v=a.v;
    if(v===player.inVeh||!v.ai||v.dead){ v.rmT=0; RM.traffic.splice(i,1); continue; }
    if(Math.hypot(v.x-px,v.z-pz)>340||!RM.pieces.includes(a.r)){ removeVehicle(v); RM.traffic.splice(i,1); continue; }
    const max=({bus:9,dbus:8,truck:8,rickshaw:4,bike:11,car:12,cng:9,microbus:11,leguna:8,minibus:9})[v.type]||9;
    let want=max*(a.r.k<=2?1.2:a.r.k>=6?.7:1)*(1-water.level*.6), fx=Math.sin(v.h), fz=Math.cos(v.h);
    const gap=(o)=>{ const dx=o.x-v.x, dz=o.z-v.z, ah=dx*fx+dz*fz, sd=Math.abs(-dx*fz+dz*fx); return ah>0&&sd<2.2?ah:1e9; };
    let g=gap(player.inVeh||player); for(const b of RM.traffic) if(b!==a) g=Math.min(g,gap(b.v)); for(const p of police) g=Math.min(g,gap(p)); for(const j of SPOTS.jam) g=Math.min(g,gap(j));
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
  for(const a of RM.traffic){ mg.fillStyle='#9fd0ff'; mg.fillRect(a.v.x-1.5,a.v.z-1.5,3,3); } SPOTS.drawMini(mg);
  strokeRoute(mg,4.5); for(const m of HM.list){ if(m.kind==='flag'||water.level<.08){ mg.fillStyle='#ff3b3b'; mg.beginPath(); mg.arc(m.x,m.z,2.6,0,7); mg.fill(); } }
  const OBm=objectiveReal(); if(OBm.target){ mg.fillStyle='#ffd23c'; mg.strokeStyle='#000'; mg.lineWidth=1.2; mg.beginPath(); mg.arc(OBm.target.x,OBm.target.z,6,0,7); mg.fill(); mg.stroke(); }
  mg.restore(); mg.fillStyle='#ffd23c'; mg.beginPath(); mg.moveTo(W/2,H*.62-9*dpr); mg.lineTo(W/2-6*dpr,H*.62+6*dpr); mg.lineTo(W/2+6*dpr,H*.62+6*dpr); mg.closePath(); mg.fill();
  mg.fillStyle='rgba(255,255,255,.75)'; mg.font=`${9*dpr}px sans-serif`; mg.fillText('© OpenStreetMap',4*dpr,H-5*dpr);
}
// ---------- GPS: road graph (map/gps.json.gz) + A* route to a mission target or a waypoint tapped on the big map
const GPS={ok:false,loading:null,route:null,dest:null,recT:0,goal:null};
async function gunzipJSON(url){ const r=await fetch(url); if(!r.ok) throw new Error(url+' '+r.status); let b=new Uint8Array(await r.arrayBuffer());
  if(b[0]===0x1f&&b[1]===0x8b) b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(b)); }
function gpsLoad(){ if(GPS.ok) return Promise.resolve(true); if(GPS.loading) return GPS.loading;
  GPS.loading=gunzipJSON('map/gps.json.gz').then(J=>{ const N=J.n.length/2, X=new Float32Array(N), Z=new Float32Array(N); for(let i=0;i<N;i++){ X[i]=J.n[i*2]; Z[i]=J.n[i*2+1]; }
    const E=J.e, deg=new Uint32Array(N+1); for(const e of E){ deg[e[0]+1]++; deg[e[1]+1]++; } for(let i=0;i<N;i++) deg[i+1]+=deg[i];
    const to=new Uint32Array(deg[N]), eid=new Uint32Array(deg[N]), fill=deg.slice(0,N);
    E.forEach((e,i)=>{ to[fill[e[0]]]=e[1]; eid[fill[e[0]]++]=i; to[fill[e[1]]]=e[0]; eid[fill[e[1]]++]=i; });
    const cell=new Map(); for(let i=0;i<N;i++){ const k=Math.floor(X[i]/250)+'|'+Math.floor(Z[i]/250); (cell.get(k)||cell.set(k,[]).get(k)).push(i); }
    Object.assign(GPS,{N,X,Z,E,start:deg,to,eid,cell,ok:true}); return true; }).catch(()=>false);
  return GPS.loading; }
function gpsNear(x,z){ const cx=Math.floor(x/250), cz=Math.floor(z/250); let best=-1, bd=1e18;
  for(let r=0;r<6&&best<0;r++) for(let a=-r;a<=r;a++) for(let b=-r;b<=r;b++){ if(Math.max(Math.abs(a),Math.abs(b))!==r) continue; const L=GPS.cell.get((cx+a)+'|'+(cz+b)); if(!L) continue;
    for(const i of L){ const d=(GPS.X[i]-x)**2+(GPS.Z[i]-z)**2; if(d<bd){ bd=d; best=i; } } }
  return best; }
const KF=[1,1,1,1.08,1.15,1.3,1.45,1.6];
function gpsRoute(x0,z0,x1,z1){
  const a=gpsNear(x0,z0), b=gpsNear(x1,z1); if(a<0||b<0) return null; if(a===b) return [[x0,z0],[x1,z1]];
  const N=GPS.N, g=new Float32Array(N).fill(Infinity), prev=new Int32Array(N).fill(-1), pe=new Int32Array(N).fill(-1), done=new Uint8Array(N);
  const H=[], hx=GPS.X[b], hz=GPS.Z[b], push=(n,f)=>{ H.push([f,n]); let i=H.length-1; while(i){ const p=(i-1)>>1; if(H[p][0]<=H[i][0]) break; [H[p],H[i]]=[H[i],H[p]]; i=p; } },
    pop=()=>{ const top=H[0], last=H.pop(); if(H.length){ H[0]=last; let i=0; for(;;){ const l=i*2+1, r=l+1; let m=i; if(l<H.length&&H[l][0]<H[m][0]) m=l; if(r<H.length&&H[r][0]<H[m][0]) m=r; if(m===i) break; [H[m],H[i]]=[H[i],H[m]]; i=m; } } return top; };
  g[a]=0; push(a,0); let it=0;
  while(H.length&&it++<400000){ const [,n]=pop(); if(done[n]) continue; done[n]=1; if(n===b) break;
    for(let k=GPS.start[n];k<GPS.start[n+1];k++){ const m=GPS.to[k], e=GPS.E[GPS.eid[k]], c=g[n]+e[2]*(KF[e[3]]||1.6); if(c<g[m]){ g[m]=c; prev[m]=n; pe[m]=GPS.eid[k]; push(m,c+Math.hypot(GPS.X[m]-hx,GPS.Z[m]-hz)); } } }
  if(prev[b]<0) return null;
  const pts=[[x1,z1],[GPS.X[b],GPS.Z[b]]]; let n=b;
  while(n!==a){ const p=prev[n], e=GPS.E[pe[n]], poly=e[4]||[], seg=[]; for(let j=0;j<poly.length;j+=2) seg.push([poly[j],poly[j+1]]);
    if(e[0]===n) seg.reverse(); for(let j=seg.length-1;j>=0;j--) pts.push(seg[j]); pts.push([GPS.X[p],GPS.Z[p]]); n=p; }
  pts.push([x0,z0]); return pts.reverse(); }
function gpsGoal(){ const M=MS.cur; return M?{x:M.x,z:M.z}:GPS.dest; }
function gpsTick(dt){ const G=gpsGoal(), px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z;
  if(!G){ GPS.route=null; return; } GPS.recT-=dt;
  let off=1e9; if(GPS.route){ for(let j=0;j<GPS.route.length;j+=2){ const p=GPS.route[j]; off=Math.min(off,Math.hypot(p[0]-px,p[1]-pz)); } }
  const moved=GPS.goal&&(GPS.goal.x!==G.x||GPS.goal.z!==G.z);
  if(GPS.ok&&(moved||!GPS.route||(off>45&&GPS.recT<=0))){ GPS.recT=4; GPS.goal={x:G.x,z:G.z}; GPS.route=gpsRoute(px,pz,G.x,G.z); }
  else if(!GPS.ok) gpsLoad(); }
function routeAhead(px,pz,d){ const R=GPS.route; if(!R) return null; let bi=0, bd=1e18; for(let j=0;j<R.length;j++){ const q=(R[j][0]-px)**2+(R[j][1]-pz)**2; if(q<bd){ bd=q; bi=j; } }
  let acc=0; for(let j=bi;j<R.length-1;j++){ acc+=Math.hypot(R[j+1][0]-R[j][0],R[j+1][1]-R[j][1]); if(acc>=d) return {x:R[j+1][0],z:R[j+1][1]}; } const L=R[R.length-1]; return {x:L[0],z:L[1]}; }
function strokeRoute(g,lw){ const R=GPS.route; if(!R) return; g.lineJoin=g.lineCap='round'; g.strokeStyle='rgba(0,0,0,.55)'; g.lineWidth=lw*1.7; g.beginPath(); R.forEach((p,j)=>j?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])); g.stroke();
  g.strokeStyle='#c77dff'; g.lineWidth=lw; g.stroke(); }
// ---------- big map: whole Greater Dhaka (overview image) + detailed tiles when zoomed in; tap to set a GPS waypoint
const BM={img:null,meta:null,span:7000,cx:null,cz:null,ui:false};
function bigMapReal(){
  const cv=$('bigMap'), S=Math.floor(Math.min(innerWidth,innerHeight)*.92), dpr=Math.min(2,devicePixelRatio||1); cv.style.width=cv.style.height=S+'px'; cv.width=cv.height=S*dpr; const g=cv.getContext('2d');
  if(!BM.meta){ fetch('map/overview.json').then(r=>r.json()).then(m=>{ BM.meta=m; const im=new Image(); im.onload=()=>{ BM.img=im; if(toggleMapOpen()) bigMapReal(); }; im.src='map/overview.webp'; }).catch(()=>{}); }
  if(!BM.ui) bmUI();
  const px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z; if(BM.cx==null){ BM.cx=px; BM.cz=pz; }
  const span=BM.span, k=S*dpr/span, ox=BM.cx-span/2, oz=BM.cz-span/2;
  g.fillStyle='#23282e'; g.fillRect(0,0,S*dpr,S*dpr); g.save(); g.scale(k,k); g.translate(-ox,-oz);
  if(BM.img&&BM.meta){ const m=BM.meta; g.imageSmoothingEnabled=true; g.drawImage(BM.img,m.x0,m.z0,m.x1-m.x0,m.z1-m.z0); }
  if(span<=4000) for(const [key2,img] of RM.mini){ const t=RM.tiles.get(key2); if(t) g.drawImage(img,t.ox,t.oz,TILE,TILE); }
  strokeRoute(g,Math.max(6,span/260));
  const pin=(x,z,col)=>{ const r=span/90; g.fillStyle=col; g.strokeStyle='#000'; g.lineWidth=r/4; g.beginPath(); g.arc(x,z-r*1.2,r,0,7); g.fill(); g.stroke(); g.beginPath(); g.moveTo(x-r*.55,z-r*.6); g.lineTo(x,z); g.lineTo(x+r*.55,z-r*.6); g.fill(); };
  if(GPS.dest) pin(GPS.dest.x,GPS.dest.z,'#c77dff'); if(MS.cur) pin(MS.cur.x,MS.cur.z,'#ffd23c');
  g.restore(); SPOTS.drawBig(g,ox,oz,k,dpr,S*dpr,span);
  g.textAlign='center'; g.textBaseline='middle';
  for(const p of RM.places){ if(p[2]>(span>9000?2:span>4000?3:4)) continue; const X=(p[3]-ox)*k, Y=(p[4]-oz)*k; if(X<0||Y<0||X>S*dpr||Y>S*dpr) continue;
    g.font=`700 ${Math.round((p[2]<=2?13:11)*dpr)}px "Hind Siliguri"`; g.lineWidth=3.5*dpr; g.strokeStyle='rgba(0,0,0,.8)'; g.strokeText(p[0],X,Y); g.fillStyle=p[2]<=2?'#fff':'#d8dde2'; g.fillText(p[0],X,Y); }
  g.save(); g.translate((px-ox)*k,(pz-oz)*k); g.rotate(Math.PI-(player.inVeh?player.inVeh.h:player.h)); g.fillStyle='#fff'; g.strokeStyle='#000'; g.lineWidth=2*dpr; const a=11*dpr;
  g.beginPath(); g.moveTo(0,-a); g.lineTo(a*.65,a*.7); g.lineTo(0,a*.35); g.lineTo(-a*.65,a*.7); g.closePath(); g.fill(); g.stroke(); g.restore();
  g.font=`700 ${Math.round(13*dpr)}px "Hind Siliguri"`; g.fillStyle='#fff'; g.textAlign='left'; g.fillText('↑ উত্তর · ট্যাপ করে গন্তব্য বসাও · 📷 = ছবির জায়গা ('+SPOTS.count()+')',10*dpr,S*dpr-24*dpr);
  g.font=`${Math.round(11*dpr)}px sans-serif`; g.fillStyle='rgba(255,255,255,.7)'; g.fillText('© OpenStreetMap contributors',10*dpr,S*dpr-8*dpr);
}
function setDest(tx,tz,msg){ GPS.dest={x:tx,z:tz}; GPS.route=null; GPS.goal=null; const P=nearPlace(tx,tz); toast(msg||`📍 গন্তব্য: ${P?P[0]:'বসানো হলো'} — বেগুনি পথ ধরে যাও`,3);
  gpsLoad().then(()=>{ if(!MS.cur){ const px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z; GPS.route=gpsRoute(px,pz,tx,tz); GPS.goal={x:tx,z:tz}; } if(toggleMapOpen()) bigMapReal(); }); if(toggleMapOpen()) bigMapReal(); }
function bmUI(){ BM.ui=true; const cv=$('bigMap'), box=$('mapScreen');
  const mk=(t,fn,top)=>{ const b=document.createElement('button'); b.className='btn pill'; b.textContent=t; Object.assign(b.style,{position:'absolute',right:'12px',top:top+'px',minWidth:'46px'}); b.onclick=e=>{ e.stopPropagation(); fn(); bigMapReal(); }; box.appendChild(b); };
  mk('＋',()=>{ BM.span=Math.max(1200,BM.span/1.8); },64); mk('－',()=>{ BM.span=Math.min(60000,BM.span*1.8); },112); mk('◎',()=>{ BM.cx=BM.cz=null; },160);
  mk('✕ গন্তব্য',()=>{ GPS.dest=null; GPS.route=null; },208); mk('📷 অ্যালবাম',()=>SPOTS.album(),256);
  let drag=null;
  cv.addEventListener('pointerdown',e=>{ drag={x:e.clientX,y:e.clientY,cx:BM.cx,cz:BM.cz,moved:false}; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove',e=>{ if(!drag) return; const S=cv.clientWidth, dx=e.clientX-drag.x, dy=e.clientY-drag.y; if(Math.hypot(dx,dy)>6) drag.moved=true;
    if(drag.moved){ BM.cx=drag.cx-dx/S*BM.span; BM.cz=drag.cz-dy/S*BM.span; bigMapReal(); } });
  cv.addEventListener('pointerup',e=>{ const d=drag; drag=null; if(!d||d.moved) return; const r=cv.getBoundingClientRect(), S=r.width;
    const x=BM.cx-BM.span/2+(e.clientX-r.left)/S*BM.span, z=BM.cz-BM.span/2+(e.clientY-r.top)/S*BM.span;
    const sp=SPOTS.pick(x,z,BM.span/26); if(sp) setDest(sp.x,sp.z,`📷 ${sp.name} — বেগুনি পথ ধরে যাও`); else setDest(x,z); });
  cv.addEventListener('wheel',e=>{ e.preventDefault(); BM.span=Math.min(60000,Math.max(1200,BM.span*(e.deltaY>0?1.25:.8))); bigMapReal(); },{passive:false}); }
// ---------- story on the real map: six missions at real places
const MIS=[
 {t:'প্রথম ট্রিপ',d:'ফার্মগেট থেকে সিএনজি নিয়ে কাওরান বাজারে সবজির ঝুড়ি পৌঁছে দাও',x:-626,z:5336,w:[0,.3,0],m:300,xp:80},
 {t:'সংসদ ভবনের সামনে',d:'মানিক মিয়া এভিনিউ ধরে সংসদ ভবনের সামনে যাও — যাত্রী ছবি তুলবেন',x:-2204,z:3978,w:[0,.35,0],m:250,xp:80},
 {t:'হাতিরঝিলের বিকেল',d:'যাত্রীকে হাতিরঝিলে নামিয়ে দাও — ব্রিজ আর লেকের ধারে',x:1389,z:3108,w:[0,.45,0],clk:17.4,m:300,xp:100},
 {t:'শাপলা চত্বরে জরুরি কাগজ',d:'মগবাজার ফ্লাইওভার ধরে মতিঝিলে ব্যাংকের কাগজ পৌঁছাও — সময় ৭ মিনিট',x:2159,z:8043,w:[.35,.8,0],lim:420,m:450,xp:140},
 {t:'বৃষ্টিতে পুরান ঢাকা',d:'ঝুম বৃষ্টি, রাস্তায় পানি! আহসান মঞ্জিলে যাও — পানির নিচে খোলা ম্যানহোল সাবধান',x:616,z:10111,w:[1,1,.28],holes:true,m:650,xp:200},
 {t:'গুলশান-১ এ পার্সেল',d:'বৃষ্টি থেমেছে — গুলশান-১ এ পার্সেল পৌঁছে দিয়ে দিন শেষ করো',x:1721,z:2150,w:[0,.3,.05],m:500,xp:160},
];
const MS={i:0,cur:null,t0:0,nextT:0};
try{ MS.i=Math.max(0,Math.min(MIS.length,JSON.parse(localStorage.getItem('borsha_rm')||'{}').i|0)); }catch(e){}
function msSave(){ try{ localStorage.setItem('borsha_rm',JSON.stringify({i:MS.i})); }catch(e){} }
function msStart(){ const M=MIS[MS.i]; if(!M){ MS.cur=null; return; } MS.cur=M; MS.t0=state.time;
  rainTarget=M.w[0]; cloudTarget=M.w[1]; water.target=M.w[2]; if(M.clk) state.clock=M.clk*3600;
  state.checkpoint={x:player.inVeh?player.inVeh.x:player.x,z:player.inVeh?player.inVeh.z:player.z};
  big(`মিশন ${bn(MS.i+1)}: ${M.t}`,M.d,5); GPS.route=null; GPS.goal=null; gpsLoad(); }
function msTick(dt){
  if(!MS.cur){ if(MS.i<MIS.length&&(MS.nextT-=dt)<=0&&state.failT<=0) msStart(); return; }
  const M=MS.cur, px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z;
  if(M.lim&&state.time-MS.t0>M.lim&&state.failT<=0){ big('⏱️ সময় শেষ!','ব্যাংক বন্ধ হয়ে গেছে 😓 — আবার চেষ্টা করো',3.5,true); MS.t0=state.time; }
  if(Math.hypot(M.x-px,M.z-pz)<22&&state.failT<=0){ state.money+=M.m; addXP(M.xp); addCoins(Math.round(M.m/10));
    big('✅ মিশন শেষ!',`${M.t} — ৳${bn(M.m)} আর ${bn(M.xp)} XP পেলে`,4); AU.tone&&AU.tone(660,990,.5,'sine',.05);
    MS.i++; msSave(); MS.cur=null; MS.nextT=7; clearHoles(); GPS.route=null; if(MS.i>=MIS.length){ setTimeout(()=>big('🎉 আসল ঢাকার গল্প শেষ!','এখন ফ্রি রোম — বড় ম্যাপে (M) যেকোনো জায়গায় গন্তব্য বসাও',6),4500); } }
  if(M.holes&&water.level>.05) holeTick(px,pz,dt); }
// ---------- open manholes on real roads (only in the rain mission), same fall rules as the classic map
const HM={mat:null,rim:null,swirl:null,list:[],t:0};
function clearHoles(){ for(const m of HM.list){ for(const o of m.objs) scene.remove(o); const i=manholes.indexOf(m); if(i>=0) manholes.splice(i,1); } HM.list.length=0; }
function holeTick(px,pz,dt){ if((HM.t-=dt)>0) return; HM.t=.4;
  if(!HM.mat){ HM.mat=new T.MeshBasicMaterial({color:0x050505}); HM.rim=new T.MeshStandardMaterial({color:0x6e6a64,roughness:.6}); HM.swirl=new T.MeshBasicMaterial({color:0xd8e4ea,transparent:true,opacity:.4,depthWrite:false}); }
  for(const m of [...HM.list]) if(Math.hypot(m.x-px,m.z-pz)>220){ for(const o of m.objs) scene.remove(o); HM.list.splice(HM.list.indexOf(m),1); const i=manholes.indexOf(m); if(i>=0) manholes.splice(i,1); }
  if(HM.list.length>=(IS_TOUCH?10:16)) return;
  const cand=RM.pieces.filter(r=>r.k>=3&&r.k<=8); if(!cand.length) return; let x, z, ok=false;
  for(let t=0;t<8&&!ok;t++){ const r=pick(cand), s=rand(0,r.len), [x0,z0,h]=at(r,s), lat=rand(-r.w*.3,r.w*.3); x=x0+Math.cos(h)*lat; z=z0-Math.sin(h)*lat; const d=Math.hypot(x-px,z-pz);
    ok=!(d<40||d>200||HM.list.some(m=>Math.hypot(m.x-x,m.z-z)<25)||Math.hypot(x-(MS.cur?MS.cur.x:1e9),z-(MS.cur?MS.cur.z:1e9))<30); }
  if(!ok) return;
  const kind=pick(['flag','swirl','bubble','swirl']), objs=[];
  const hole=new T.Mesh(new T.CircleGeometry(.75,20),HM.mat); hole.rotation.x=-Math.PI/2; hole.position.set(x,.046,z); objs.push(hole);
  const rim=new T.Mesh(new T.RingGeometry(.75,.92,20),HM.rim); rim.rotation.x=-Math.PI/2; rim.position.set(x,.047,z); objs.push(rim);
  const m={x,z,kind,cool:0,objs};
  if(kind!=='flag'){ const sw=new T.Mesh(new T.RingGeometry(.35,.9,20,1,0,Math.PI*1.4),HM.swirl); sw.rotation.x=-Math.PI/2; sw.position.set(x,water.level+.02,z); objs.push(sw); m.swirl=sw; }
  else { const f=new T.Mesh(new T.BoxGeometry(.5,.32,.02),new T.MeshStandardMaterial({color:0xe01b1b,emissive:0x400000})); f.position.set(x+1.25,1.6,z); const pole=new T.Mesh(new T.CylinderGeometry(.04,.04,1.8,6),HM.rim); pole.position.set(x+1,.9,z); objs.push(f,pole); }
  for(const o of objs) scene.add(o); HM.list.push(m); manholes.push(m); }
// ---------- pedestrians walk the pavements of the real roads (the game's own crowd models)
const PD={n:0};
function pedPlace(p,px,pz,minD){ const cand=RM.pieces.filter(r=>r.k>=2&&r.k<=8); if(!cand.length){ p.state='hidden'; return; }
  for(let t=0;t<12;t++){ const r=pick(cand), s=rand(0,r.len), [x,z]=at(r,s), d=Math.hypot(x-px,z-pz); if(d<minD||d>150) continue;
    p.rm={r,s,dir:Math.random()<.5?1:-1,side:Math.random()<.5?1:-1,sp:rand(1,1.5)}; p.state='walk'; p.hp=100; p.stateT=0; pedPos2(p); return; }
  p.state='hidden'; }
function pedPos2(p){ const a=p.rm, [x,z,h]=at(a.r,a.s); let off=a.r.w/2+1.4; const lx=Math.cos(h), lz=-Math.sin(h);
  for(let t=0;t<3&&!walkable(x+lx*a.side*off,z+lz*a.side*off);t++) off-=.9;
  p.x=x+lx*a.side*off; p.z=z+lz*a.side*off; p.h=a.dir>0?h:h+Math.PI; }
function pedTick(dt){ const t=pedTarget();
  for(const p of peds){ if(p.spare||p.keeper) continue;
    if(p.state==='hidden'||!p.rm||!RM.pieces.includes(p.rm.r)||Math.hypot(p.x-t.x,p.z-t.z)>165){ if(Math.random()<.2) pedPlace(p,t.x,t.z,p.rm?70:10); continue; }
    if(p.state==='down'){ p.stateT-=dt; p.jy=Math.max(0,(p.jy||0)+(p.jv||0)*dt); p.jv=(p.jv||0)-9.8*dt; if(p.stateT<=0){ p.state='flee'; p.stateT=4; } continue; }
    let sp=p.rm.sp, a=p.rm;
    if(p.state==='flee'||p.state==='mob'||p.state==='fight'||p.state==='snatcher'){ p.stateT-=dt; sp*=2.6; const away=((p.x-t.x)*Math.sin(p.h)+(p.z-t.z)*Math.cos(p.h))<0; if(away) a.dir=-a.dir; if(p.stateT<=0) p.state='walk'; }
    else p.state='walk';
    a.s+=a.dir*sp*dt*(1-water.level*.5);
    if(a.s<0||a.s>a.r.len){ const ex=a.s<0?a.r.xs[0]:a.r.xs[a.r.xs.length-1], ez=a.s<0?a.r.zs[0]:a.r.zs[a.r.zs.length-1], opts=(RM.ends.get(ek(ex,ez))||[]).filter(([r])=>r!==a.r&&r.k>=2&&r.k<=8);
      if(opts.length){ const [r,e]=pick(opts); a.r=r; a.dir=e===0?1:-1; a.s=e===0?0:r.len; } else { a.dir=-a.dir; a.s=Math.max(0,Math.min(a.r.len,a.s)); } }
    pedPos2(p); p.phase+=dt*sp*5.2; p.amp=Math.min(.95,.35+sp*.2); }
}
// ---------- objective, route arrow and target beam
function objectiveReal(){ const M=MS.cur, px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z;
  if(M){ let sub=`দূরত্ব: ${bn(Math.round(Math.hypot(M.x-px,M.z-pz)))} মিটার`; if(M.lim){ const left=Math.max(0,Math.ceil(M.lim-(state.time-MS.t0))); sub+=` · ⏱️ ${bn(Math.floor(left/60))}:${String(left%60).padStart(2,'0').replace(/\d/g,d=>'০১২৩৪৫৬৭৮৯'[d])}`; }
    return {text:`মিশন ${bn(MS.i+1)}: ${M.t}`,sub,target:{x:M.x,z:M.z}}; }
  if(GPS.dest) return {text:'গন্তব্যের দিকে যাও',sub:`দূরত্ব: ${bn(Math.round(Math.hypot(GPS.dest.x-px,GPS.dest.z-pz)))} মিটার · বেগুনি পথ ধরো`,target:GPS.dest};
  return {text:`আসল ঢাকা — ফ্রি রোম · 📷 ${SPOTS.count()}`,sub:`${IS_TOUCH?'🗺️ বাটনে':'M চেপে'} বড় ম্যাপ খোলো — 📷 চিহ্নে ট্যাপ করলে ছবির জায়গায় পথ দেখাবে`}; }
function markers(){ const OB=objectiveReal(), tg=OB.target, px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z;
  if(!beam) return; if(!tg){ beam.visible=ring.visible=arrow.visible=false; return; }
  if(GPS.dest&&!MS.cur&&Math.hypot(tg.x-px,tg.z-pz)<25){ toast('📍 গন্তব্যে পৌঁছে গেছো!',2.5); GPS.dest=null; GPS.route=null; }
  beam.position.set(tg.x,40,tg.z); ring.position.set(tg.x,water.level+.05,tg.z); ring.scale.setScalar(1+Math.sin(state.time*4)*.08); beam.visible=ring.visible=true;
  const nx=routeAhead(px,pz,28)||tg, ay=(player.inVeh?(player.inVeh.y||0)+3.2:2.75);
  arrow.position.set(px,ay+Math.sin(state.time*3)*.08,pz); arrow.lookAt(nx.x,arrow.position.y,nx.z); arrow.visible=Math.hypot(tg.x-px,tg.z-pz)>14; }
// ---------- start free roam on the real map
function nearestRoadPoint(x,z,maxK){ let best=null,bd=1e18; for(const r of RM.pieces){ if(r.k>maxK) continue; for(let j=0;j<r.xs.length;j++){ const d=(r.xs[j]-x)**2+(r.zs[j]-z)**2; if(d<bd){ bd=d; best=[r,j]; } } } return best; }
function start(){
  resetRunState(); useHero(0); const H=hero();
  const rp=nearestRoadPoint(RM.spawn.x,RM.spawn.z,4); let x=RM.spawn.x, z=RM.spawn.z, h=0;
  if(rp){ const [r,j]=rp, j2=Math.min(r.xs.length-1,j+1), j1=j2-1; h=Math.atan2(r.xs[j2]-r.xs[j1],r.zs[j2]-r.zs[j1]); const lx=Math.cos(h), lz=-Math.sin(h); x=r.xs[j]-lx*(r.w/2+2.2); z=r.zs[j]-lz*(r.w/2+2.2); }
  for(let t=0;t<60&&!walkable(x,z);t++){ x+=rand(-3,3); z+=rand(-3,3); }
  Object.assign(player,{hp:H.maxHp,fall:0,punchT:0,amp:0,y:.15,inVeh:null,x,z,h});
  HEROES.forEach((Q,i)=>{ Object.assign(Q.st,{x:x+i*1.2,z,h}); const v=Q.st.ownVeh; if(v){ const lx=Math.cos(h), lz=-Math.sin(h); Object.assign(v,{x:x+lx*(2.6+i*0)+Math.sin(h)*(i*6),z:z+lz*2.6+Math.cos(h)*(i*6),h,spd:0,y:0,fixed:true,ai:false}); } });
  state.freeRoam=true; state.step=MISSIONS.length; weatherCleared=false; rainbowAmt=0; state.money=H.money+2000; state.clock=10.5*3600;
  const W0=(MIS[MS.i]||{w:[0,.35,0]}).w; rainLevel=rainTarget=W0[0]; cloudLevel=cloudTarget=W0[1]; water.level=water.target=W0[2]*.6;
  HEROES.forEach(Q=>{ Q.home={x,z}; });
  state.checkpoint={x,z}; state.runLive=true; camYaw=h; updateCamera(0,true);
  MS.cur=null; MS.nextT=MS.i<MIS.length?6:1e9; clearHoles();
  enterGame(); const P=nearPlace(x,z);
  toast(`🗺️ আসল ঢাকা (বেটা) — ${P?P[0]+' থেকে শুরু। ':''}OpenStreetMap-এর আসল রাস্তা আর বিল্ডিং।${MS.i<MIS.length?' প্রথম মিশন আসছে…':' বড় ম্যাপে (M) গন্তব্য বসাও।'}`,6);
}
// ---------- hooks used by the game
async function boot(){
  makeMats();
  try{ const r=await fetch('map/index.json'); if(!r.ok) throw new Error('index '+r.status); RM.idx=await r.json(); }catch(e){ RM.err='ম্যাপ ফাইল পাওয়া যায়নি (ইন্টারনেট লাগবে)'; RM.on=false; return false; }
  RM.places=RM.idx.places||[]; for(const [a,b] of RM.idx.tiles) RM.have.add(key(a,b));
  if(DECKS) DECKS.length=0; await loadDecks(); await SPOTS.load();
  // the real map replaces the grid city's collision, ground and names
  walkable=(x,z)=>cellVal(x,z)===0; onRoad=()=>true; roadAt=()=>true;
  { const rc0=resolveContacts; resolveContacts=(obj,spec,h,self)=>{ let hit=rc0(obj,spec,h,self);
      for(const c of circles(obj.x,obj.z,h,spec)) postsNear(c[0],c[1],p=>{ const dx=c[0]-p[0], dz=c[1]-p[1], d=Math.hypot(dx,dz)||.001, m=c[2]+p[2]; if(d<m){ obj.x+=dx/d*(m-d); obj.z+=dz/d*(m-d); hit=hit||'pillar'; } });
      return hit; }; }
  zoneAt=(x,z)=>{ const p=nearPlace(x,z); return p?p[0]:'ঢাকা'; }; zoneKindAt=()=>'mirpur';
  drawMini=drawMiniReal; drawBigMap=bigMapReal; objective=objectiveReal;
  continueGame=start; newGame=async()=>start(); playGig=async()=>start();
  captureRun=()=>SAVE.run;            // the classic story's saved progress stays untouched while exploring the real map
  player.x=RM.spawn.x; player.z=RM.spawn.z; await stream(true); RM.ok=true; return true;
}
function thinFog(){ const cy=camera.position.y; scene.fog.density*=1-.55*Math.min(1,Math.max(0,(cy-20)/140)); }   // haze thins when flying high
const G=(n,f)=>{ try{ f(); }catch(e){ noteErr(n,e); } };
function noteErr(n,e){ const m=n+': '+String(e&&e.message||e); if(!RM.errs) RM.errs=[]; if(!RM.errs.includes(m)){ RM.errs.push(m); console.error(n,e); } }
window.addEventListener('error',e=>{ if(RM.on) noteErr('js',e.error||e.message); });
window.addEventListener('unhandledrejection',e=>{ if(RM.on) noteErr('async',e.reason); });
// map status chip: shows while the ground under the player is still loading, or what went wrong (tap to retry)
let stT=0; function statusTick(dt){ if((stT-=dt)>0) return; stT=.5; let el=$('rmStat'); const px=player.inVeh?player.inVeh.x:player.x, pz=player.inVeh?player.inVeh.z:player.z, t=RM.tiles.get(key(tOf(px),tOf(pz)));
  const ok=t&&(t.state==='ok'||t.state==='empty'), msg=!RM.ok?('⚠️ ম্যাপ চালু হয়নি: '+(RM.err||'?')):ok?'':t&&t.state==='fail'?(/404/.test(RM.err)?'⚠️ এই জায়গার ম্যাপের ফাইল পাওয়া যায়নি ('+RM.err+') · ট্যাপ করো':'⚠️ এই জায়গার ম্যাপ আসছে না ('+RM.err+') — ইন্টারনেট দেখো, আবার চেষ্টা হচ্ছে · ট্যাপ করো'):'🗺️ ম্যাপ লোড হচ্ছে…';
  if(!msg){ if(el) el.style.display='none'; return; }
  if(!el){ el=document.createElement('div'); el.id='rmStat'; el.style.cssText='position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 8px);transform:translateX(-50%);z-index:60;max-width:86vw;padding:7px 12px;border-radius:12px;background:rgba(20,24,32,.88);color:#ffe9a8;font:600 13px "Hind Siliguri",sans-serif;text-align:center;pointer-events:auto';
    el.onclick=()=>{ for(const [k,q] of RM.tiles) if(q.state==='fail') RM.tiles.delete(k); RM.failN.clear(); stream(true); }; document.body.appendChild(el); }
  el.textContent=msg; el.style.display=''; el.style.top=(innerHeight>innerWidth?Math.round(innerHeight*.2):64)+'px'; }
function frame(dt){
  if(state.clock>=86400) state.clock-=86400;
  G('player',()=>updatePlayer(dt)); G('traffic',()=>trafficTick(dt)); G('peds',()=>pedTick(dt)); G('missions',()=>msTick(dt)); G('gps',()=>gpsTick(dt)); G('markers',markers); G('spots',()=>SPOTS.tick(dt));
  G('body',()=>{ for(const v of vehicles) if(!v.rmT) bodyMotion(v,dt); });
  G('sync',()=>{ syncPeds(); syncPlayer(); syncWeapons(dt); });
  if(state.failT>0){ state.failT-=dt; if(state.failT<=0) respawn(); }
  water.level+=clamp(water.target-water.level,-dt*.02,dt*.01); waterMesh.visible=water.level>.008; waterMesh.position.set(player.x,water.level,player.z); waterMat.opacity=clamp(.25+water.level*1.25,0,.93);
  if(window._groundMat) window._groundMat.roughness=.62-rainLevel*.38;
  G('sky',()=>{ updateRain(dt); updateSky(dt); }); G('night',()=>SPOTS.night(dt)); thinFog(); G('fx',()=>fxTick(dt));
  RM.streamT-=dt; if(RM.streamT<=0){ RM.streamT=.25; stream(false).catch(e=>noteErr('stream',e)); } statusTick(dt);
  if(AU.ctx) AU.rainG.gain.value=.04+rainLevel*.22;
  updateCamera(dt,false); miniT-=dt; if(miniT<=0){ miniT=1/15; drawMini(); } updateHUD(dt); drawFrame();
}
function menu(dt){
  trafficTick(dt); updateRain(dt); updateSky(dt); thinFog(); RM.streamT-=dt; if(RM.streamT<=0){ RM.streamT=.4; stream(false); }
  R_menuA+=dt*.03; const x=player.x, z=player.z; camera.position.set(x+Math.sin(R_menuA)*120,70,z+Math.cos(R_menuA)*120); camera.lookAt(x-Math.sin(R_menuA)*40,5,z-Math.cos(R_menuA)*40); drawFrame();
}
let R_menuA=0;
// home-screen switch between the classic grid city and the real map
function addSwitch(){ const c=$('contBtn'); if(!c||$('rmSwitch')||!/^https?:$/.test(location.protocol)) return; const b=document.createElement('button'); b.id='rmSwitch'; b.className='btn ghost'; b.style.marginTop='8px';
  b.textContent=RM.on?'📖 ক্লাসিক ঢাকা — গল্পের মিশন আর বস ফাইট':'🗺️ আসল ঢাকায় ফিরে যাও (OpenStreetMap)'; b.onclick=()=>{ try{ persist(); }catch(e){} location.search=RM.on?'?map=classic':''; };
  c.insertAdjacentElement('afterend',b); }
return {get on(){ return RM.on; },boot,frame,menu,start,addSwitch,RM,MS,GPS,HM,nearRoad:nearestRoadPoint,at,cellVal,tileAt,setDest,busy,addPost,dropPosts,postsNear,POST};
})();
