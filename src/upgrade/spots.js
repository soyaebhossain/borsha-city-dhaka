// ================= ছবির জায়গা (photo spots): each reference photo's scene rebuilt, with the game's own original models,
// at the real place in Dhaka the photo shows. Data: map/spots.json (place, photos, weather/time, camera, scene kits).
// Also here: a real night (sky, sodium lamps, lit lake lights) and region-based flooding (low spots fill up when it rains).
window._P=P;
const SPOTS=(()=>{
const T=THREE, BUILD=IS_TOUCH?380:520;
const SP={list:[],ok:false,seen:new Set(),jam:[],night:0,view:null,card:null,cardFor:null,cardT:0,wBase:0,wSet:-1,M:null,t:0,streaks:[]};
try{ for(const id of JSON.parse(localStorage.getItem('borsha_spots')||'[]')) SP.seen.add(id); }catch(e){}
const saveSeen=()=>{ try{ localStorage.setItem('borsha_spots',JSON.stringify([...SP.seen])); }catch(e){} };
const sm=t=>{ t=clamp(t,0,1); return t*t*(3-2*t); };
const pp=()=>player.inVeh?{x:player.inVeh.x,z:player.inVeh.z}:{x:player.x,z:player.z};
async function load(){
  try{ const r=await fetch('map/spots.json'); if(!r.ok) return; const J=await r.json();
    SP.list=J.spots.map(s=>Object.assign({g:null,veh:[],zones:[],streaks:[],anchor:null,mats:[]},s)); SP.ok=true; }catch(e){ return; }
  if(!shopMat) buildShopAtlas(); if(!signMat) buildSignAtlas(); mats(); waterMat.color.set(0x7a6443); waterMat.roughness=.2; nightWindows();
}
// ---------- lit windows at night: an emissive map made from each facade texture (dark glass = window, random warm/cool lights)
function nightWindows(){ SP.win=[]; const done=new Map();
  for(const k of ['apt','balcony','tile','colonial','brick','market','glass','factory']){ const m=MATS[k]; if(!m||!m.map||!m.map.image) continue; let tex=done.get(m.map.uuid);
    if(!tex){ const img=m.map.image, w=img.width, h=img.height; if(!w||!h) continue; let src; try{ const cv0=document.createElement('canvas'); cv0.width=w; cv0.height=h; const g0=cv0.getContext('2d'); g0.drawImage(img,0,0); src=g0.getImageData(0,0,w,h).data; }catch(e){ continue; }
      const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const g=cv.getContext('2d'), out=g.createImageData(w,h), B=Math.max(6,Math.round(w/24)), lit=new Map();
      for(let y=0;y<h;y++) for(let x=0;x<w;x++){ const i=(y*w+x)*4, r=src[i], gg=src[i+1], b=src[i+2], L=(r*.3+gg*.59+b*.11)/255; let o=[0,0,0];
        if(L<.34&&b>=r-8){ const key=Math.floor(x/B)+'|'+Math.floor(y/B); let c=lit.get(key); if(c===undefined){ const q=Math.random(); c=q<.42?null:q<.82?[255,196,118]:q<.93?[255,236,200]:[190,220,255]; lit.set(key,c); }
          if(c){ const f=.55+.45*(1-L/.34); o=[c[0]*f,c[1]*f,c[2]*f]; } }
        out.data[i]=o[0]; out.data[i+1]=o[1]; out.data[i+2]=o[2]; out.data[i+3]=255; }
      g.putImageData(out,0,0); tex=new T.CanvasTexture(cv); tex.colorSpace=T.SRGBColorSpace; tex.wrapS=m.map.wrapS; tex.wrapT=m.map.wrapT; tex.repeat.copy(m.map.repeat); done.set(m.map.uuid,tex); }
    m.emissiveMap=tex; m.emissive=new T.Color(0xffffff); m.emissiveIntensity=0; m.needsUpdate=true; SP.win.push(m); } }
// ---------- shared materials
function radial(inner,outer){ const c=document.createElement('canvas'); c.width=c.height=64; const g=c.getContext('2d'), gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,inner); gr.addColorStop(.35,'rgba(255,255,255,.45)'); gr.addColorStop(1,outer); g.fillStyle=gr; g.fillRect(0,0,64,64); const t=new T.CanvasTexture(c); return t; }
function streakTex(){ const c=document.createElement('canvas'); c.width=16; c.height=128; const g=c.getContext('2d'), gr=g.createLinearGradient(0,0,0,128);
  gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(.25,'rgba(255,255,255,.55)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,16,128);
  const gx=g.getImageData(0,0,16,128); for(let y=0;y<128;y++) for(let x=0;x<16;x++){ const k=(y*16+x)*4+3, e=1-Math.abs(x-7.5)/8; gx.data[k]*=e*e*(.75+.25*Math.sin(y*.9)); } g.putImageData(gx,0,0);
  return new T.CanvasTexture(c); }
function mats(){ if(SP.M) return;
  SP.M={glow:new T.MeshBasicMaterial({vertexColors:true}),                       // lamp heads, lake lights, arch LEDs: brightness follows the night
    pool:new T.MeshBasicMaterial({map:radial('rgba(255,255,255,1)','rgba(255,255,255,0)'),vertexColors:true,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),
    streak:new T.MeshBasicMaterial({map:streakTex(),transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}),
    arch:new T.MeshStandardMaterial({color:0xeeeeea,roughness:.35,metalness:.1}),
    flag:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),
    halo:new T.PointsMaterial({size:5.5,map:radial('rgba(255,255,255,1)','rgba(255,255,255,0)'),vertexColors:true,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}),
    wire:new T.LineBasicMaterial({color:0x141414})};
}
// ---------- geometry helpers (the game's own P/seg/colorize; glow parts get plain RGB colours)
function col3(g,c){ if(g.index) g=g.toNonIndexed(); const C=new T.Color(c), n=g.attributes.position.count, a=new Float32Array(n*3); for(let i=0;i<n;i++){ a[i*3]=C.r; a[i*3+1]=C.g; a[i*3+2]=C.b; } g.setAttribute('color',new T.BufferAttribute(a,3)); return g; }
function G3(geo,c,x,y,z,sx,sy,sz,ry=0){ const g=geo.index?geo.toNonIndexed():geo.clone(); g.scale(sx,sy,sz); if(ry) g.rotateY(ry); g.translate(x,y,z); return col3(g,c); }
function Bk(){ return {props:[],glow:[],pool:[],decals:[],signs:[],arch:[],flags:[],wires:[],halo:[],figs:[],posts:[]}; }
function finishB(B,s){ const grp=new T.Group(), add=(list,mat,shadow)=>{ if(!list.length) return; const m=new T.Mesh(finish(list),mat); if(shadow){ m.castShadow=true; m.receiveShadow=true; } grp.add(m); };
  add(B.props,paintMat,true); add(B.decals,shopMat); add(B.signs,signMat); add(B.arch,SP.M.arch,true); add(B.glow,SP.M.glow); add(B.pool,SP.M.pool); s.poolMesh=grp.children.find(m=>m.material===SP.M.pool)||null;
  if(B.flags.length){ const g=new T.BufferGeometry(); const P=[],C=[]; for(const f of B.flags){ P.push(...f.p); for(let k=0;k<3;k++) C.push(f.c.r,f.c.g,f.c.b); }
    g.setAttribute('position',new T.Float32BufferAttribute(P,3)); g.setAttribute('color',new T.Float32BufferAttribute(C,3)); grp.add(new T.Mesh(g,SP.M.flag)); }
  if(B.halo.length){ const g=new T.BufferGeometry(), P=[], C=[]; for(const h of B.halo){ P.push(h[0],h[1],h[2]); const c=new T.Color(h[3]); C.push(c.r,c.g,c.b); }
    g.setAttribute('position',new T.Float32BufferAttribute(P,3)); g.setAttribute('color',new T.Float32BufferAttribute(C,3)); const pts=new T.Points(g,SP.M.halo); pts.frustumCulled=false; grp.add(pts); }
  if(B.wires.length){ const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(B.wires,3)); grp.add(new T.LineSegments(g,SP.M.wire)); }
  if(s.streaks.length){ const im=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2).translate(0,0,.5),SP.M.streak,s.streaks.length); im.frustumCulled=false;
    s.streaks.forEach((q,i)=>im.setColorAt(i,new T.Color(q.c))); im.userData.streaks=s.streaks; grp.add(im); s.streakMesh=im; }
  scene.add(grp); return grp; }
// ---------- the real roads around a spot
function roadSamples(x,z,r,step,k=[0,8]){ const out=[], RM=RMAP.RM, k1=Math.min(8,k[1]);
  for(const rd of RM.pieces){ if(rd.k<k[0]||rd.k>k1) continue; let near=false;
    for(let j=0;j<rd.xs.length;j++) if(Math.abs(rd.xs[j]-x)<r+60&&Math.abs(rd.zs[j]-z)<r+60){ near=true; break; } if(!near) continue;
    const pts=[]; for(let s=step/2;s<rd.len;s+=step){ const [px,pz,h]=RMAP.at(rd,s); if((px-x)**2+(pz-z)**2<=r*r) pts.push({x:px,z:pz,h,w:rd.w,k:rd.k,r:rd,s}); }
    if(pts.length) out.push(pts); }
  return out; }
function faceDist(px,pz,lx,lz,d0,d1,st=.5){ for(let d=d0;d<=d1;d+=st) if(RMAP.cellVal(px+lx*d,pz+lz*d)===1) return d; return -1; }
function anchorOf(s){ if(s.anchor) return s.anchor; const rp=RMAP.nearRoad(s.x,s.z,s.maxK??8); if(!rp) return null;
  const [r,j]=rp; if(Math.hypot(r.xs[j]-s.x,r.zs[j]-s.z)>160) return null;
  const j2=Math.min(r.xs.length-1,j+1), j1=j2-1, h=Math.atan2(r.xs[j2]-r.xs[j1],r.zs[j2]-r.zs[j1]);
  return s.anchor={x:r.xs[j],z:r.zs[j],h,r,s:r.L?r.L[j]:0,w:r.w}; }
const SHOP_PICK=['tea','grocery','fruit','clothes','phone','pharmacy','sweets','biryani','hardware','sari','salon','tea','grocery','phone'];
const AWN=['#1e5aa8','#2e7d32','#c62828','#f9a825','#00838f','#6a1b9a','#e65100'];
// ---------- scene kits
function cart(B,x,z,ry){ const c=Math.cos(ry), sn=Math.sin(ry), L=(u,v,y)=>[x+sn*u+c*v,y,z+c*u-sn*v];
  const q=L(0,0,0); for(const u of [-.5,.5]){ const c=L(u,0,0); B.posts.push([c[0],c[2],.55]); } B.props.push(P(BOX,'#8d6e4f',q[0],.8,q[2],1.7,.07,1.0,0,ry,0,.8)); B.props.push(P(BOX,'#6d4c33',q[0],.88,q[2],1.74,.1,1.04,0,ry,0,.8));
  for(const u of [-.75,.75]) for(const v of [-.45,.45]){ const w=L(u,v,0); B.props.push(seg([w[0],.1,w[2]],[w[0],.78,w[2]],.025,'#5b4636')); }
  for(const v of [-.55,.55]){ const w=L(.1,v,0); B.props.push(P(CYL,'#2b2b2b',w[0],.26,w[2],.26,.05,.26,Math.PI/2,ry,0,.6)); B.props.push(P(CYL,'#9e9e9e',w[0],.26,w[2],.06,.07,.06,Math.PI/2,ry,0,.4)); }
  for(const e of [-1,1]){ const a=L(-.85,e*.42,0), b=L(-1.5,e*.42,0); B.props.push(seg([a[0],.88,a[2]],[b[0],.92,b[2]],.02,'#6d4c33')); }
  const fr=pick([['#ff8f00','#ffa726','#fb8c00'],['#f9d71c','#e6c619','#7cb342'],['#7cb342','#8bc34a','#689f38'],['#c62828','#e53935','#ad1457']]);
  for(let k=0;k<26;k++){ const w=L((Math.random()-.5)*1.4,(Math.random()-.5)*.8,0), hgt=.96+Math.random()*.16*(1-Math.abs(w[0]-x)); B.props.push(P(SPH_S,pick(fr),w[0],hgt,w[2],.075,.07,.075)); }
  const um=L(.6,.35,0); B.props.push(seg([um[0],.9,um[2]],[um[0],2.3,um[2]],.02,'#333')); B.props.push(P(CONE8,pick(['#1e88e5','#e53935','#43a047','#fdd835']),um[0],2.38,um[2],1.1,.4,1.1,0,0,0,.35)); }
const KIT={
 shops(B,s,o,A){ let n=0; const cap=IS_TOUCH?60:130;
  for(const line of roadSamples(A.x,A.z,o.r||100,6.5,o.k||[2,8])) for(const p of line) for(const sd of [1,-1]){
    if(n>=cap||Math.random()<.18) continue; const lx=Math.cos(p.h)*sd, lz=-Math.sin(p.h)*sd, d=faceDist(p.x,p.z,lx,lz,Math.max(.8,p.w/2-.6),p.w/2+9,.25); if(d<0||d<p.w/2-.2) continue; n++;
    const fx=p.x+lx*(d-.5), fz=p.z+lz*(d-.5), ry=Math.atan2(-lx,-lz), tx=Math.cos(ry), tz=-Math.sin(ry), nx=-lx, nz=-lz;
    const type=Math.random()<(o.closed??.12)?'closed':pick(SHOP_PICK);
    B.decals.push(D(PLANE,SR[type],fx,1.38,fz,3.2,2.42,1,0,ry,0));
    for(const e of [-1,1]) B.props.push(P(BOX,'#bdb6aa',fx+tx*e*1.72+nx*.1,1.45,fz+tz*e*1.72+nz*.1,.24,2.9,.24,0,ry,0));
    if(type!=='closed') B.props.push(P(BOX,pick(AWN),fx+nx*.6,2.72,fz+nz*.6,3.5,.07,1.15,0,ry,0,.2));
    const si=pick(Math.random()<.8?SIGN_IDX.s:SIGN_IDX.c); B.signs.push(signGeo(signRect(si),fx+nx*.09,3.42,fz+nz*.09,3.5,.84,ry));
    if(Math.random()<.35){ const s2=pick(SIGN_IDX.s); B.signs.push(signGeo(signRect(s2),fx+nx*.95+tx*1.5,4.5+Math.random()*1.4,fz+nz*.95+tz*1.5,1.7,.5,ry+Math.PI/2)); B.props.push(seg([fx+tx*1.5,5.2,fz+tz*1.5],[fx+nx*1.7+tx*1.5,5.2,fz+nz*1.7+tz*1.5],.025,'#333')); } } },
 wires(B,s,o,A){ const dense=!!o.dense, nC=dense?7:4;
  for(const line of roadSamples(A.x,A.z,o.r||100,dense?15:21,o.k||[2,8])){ let prev=null; const sd=(line[0].r.id&1)?1:-1;
    for(const p of line){ const lx=Math.cos(p.h)*sd, lz=-Math.sin(p.h)*sd; let off=p.w/2+.7; if(!walkable(p.x+lx*off,p.z+lz*off)) off=p.w/2+.2;
      const x=p.x+lx*off, z=p.z+lz*off; B.props.push(P(CYL,'#8e8a82',x,4.4,z,.13,8.8,.13)); B.posts.push([x,z,.24]); B.props.push(P(BOX,'#5d5a55',x,7.9,z,1.7,.1,.1,0,p.h+Math.PI/2,0));
      if(dense){ B.props.push(P(TOR,'#161616',x,6.6,z,.55,.55,.9,Math.PI/2,0,0)); B.props.push(P(BOX,'#3b3b38',x+lx*.2,5.2,z+lz*.2,.35,.5,.25,0,p.h,0)); }
      if(prev) for(let c=0;c<nC;c++){ const y0=6.1+Math.random()*2.2, sag=.4+Math.random()*1.3, o1=(Math.random()-.5)*.8, o2=(Math.random()-.5)*.8; let q=[prev[0]+o1,y0,prev[1]];
        for(let t=1;t<=6;t++){ const u=t/6, nx2=prev[0]+(x-prev[0])*u+(o1+(o2-o1)*u)*.3, nz2=prev[1]+(z-prev[1])*u, ny=y0-Math.sin(u*Math.PI)*sag; B.wires.push(...q,nx2,ny,nz2); q=[nx2,ny,nz2]; } }
      if(dense&&Math.random()<.55){ const dd=faceDist(p.x,p.z,-lx,-lz,p.w/2,p.w/2+8); if(dd>0){ const X=p.x-lx*dd, Z=p.z-lz*dd, y1=5+Math.random()*2.5; let q=[x,7,z];
          for(let t=1;t<=6;t++){ const u=t/6, ny=7+(y1-7)*u-Math.sin(u*Math.PI)*.9; const nx2=x+(X-x)*u, nz2=z+(Z-z)*u; B.wires.push(...q,nx2,ny,nz2); q=[nx2,ny,nz2]; } } }
      prev=[x,z]; } } },
 festoon(B,s,o,A){ const C=['#e53935','#fdd835','#43a047','#1e88e5','#ffffff','#fb8c00','#e91e63'].map(c=>new T.Color(c));
  for(const line of roadSamples(A.x,A.z,o.r||100,9,o.k||[2,8])) for(const p of line){ const lx=Math.cos(p.h), lz=-Math.sin(p.h);
    let a=faceDist(p.x,p.z,lx,lz,p.w/2,p.w/2+7), b=faceDist(p.x,p.z,-lx,-lz,p.w/2,p.w/2+7); a=a<0?p.w/2+3:a; b=b<0?p.w/2+3:b;
    const P0=[p.x+lx*a,p.z+lz*a], P1=[p.x-lx*b,p.z-lz*b], y0=5.6+Math.random()*1.4, sag=.5+Math.random()*.8; let prev=null; const N=Math.max(8,Math.round((a+b)/.55));
    for(let i=0;i<=N;i++){ const u=i/N, x=P0[0]+(P1[0]-P0[0])*u, z=P0[1]+(P1[1]-P0[1])*u, y=y0-Math.sin(u*Math.PI)*sag; if(prev) B.wires.push(...prev,x,y,z);
      if(i<N){ const u2=(i+.8)/N, x2=P0[0]+(P1[0]-P0[0])*u2, z2=P0[1]+(P1[1]-P0[1])*u2, y2=y0-Math.sin(u2*Math.PI)*sag; B.flags.push({p:[x,y,z,x2,y2,z2,(x+x2)/2,(y+y2)/2-.32,(z+z2)/2],c:C[(i+Math.floor(p.s))%C.length]}); }
      prev=[x,y,z]; } } },
 lamps(B,s,o,A){ const col=o.col||'#ffb347'; let n=0, i=0; const cap=IS_TOUCH?34:64;
  for(const line of roadSamples(A.x,A.z,o.r||180,o.step||30,[0,6])) for(const p of line){ if(n>=cap) return; const sd=(i++%2)?1:-1, lx=Math.cos(p.h)*sd, lz=-Math.sin(p.h)*sd;
    let off=p.w/2+.5; if(!walkable(p.x+lx*off,p.z+lz*off)) continue; const x=p.x+lx*off, z=p.z+lz*off, hx=x-lx*1.7, hz=z-lz*1.7; n++;
    B.props.push(P(CYL,'#5f6366',x,4,z,.09,8,.09,0,0,0,.4)); B.posts.push([x,z,.18]); B.props.push(seg([x,7.9,z],[hx,8,hz],.05,'#5f6366'));
    B.glow.push(G3(BOX,col,hx,7.88,hz,.6,.13,.3,p.h)); B.halo.push([hx,7.75,hz,col]); B.pool.push(G3(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),col,hx,.07,hz,10,1,10)); } },
 lakeLights(B,s,o,A){ const cols=o.cols||['#ffffff'], r=o.r||260, used=new Set(); let n=0, ci=0; const cap=IS_TOUCH?50:100;
  for(let gx=-r;gx<=r;gx+=8) for(let gz=-r;gz<=r;gz+=8){ if(n>=cap||gx*gx+gz*gz>r*r) continue; const x=s.x+gx, z=s.z+gz; if(RMAP.cellVal(x,z)!==0) continue;
    let wd=null; for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) if(RMAP.cellVal(x+dx*5,z+dz*5)===2){ wd=[dx,dz]; break; } if(!wd) continue;
    const key=Math.floor(x/15)+'|'+Math.floor(z/15); if(used.has(key)) continue; used.add(key); n++;
    const c=cols[ci++%cols.length], lx=x+wd[0]*1.5, lz=z+wd[1]*1.5;
    B.props.push(P(CYL,'#2d2f33',lx,1.9,lz,.06,3.8,.06,0,0,0,.4)); B.posts.push([lx,lz,.12]); B.glow.push(G3(SPH_S,c,lx,3.9,lz,.45,.45,.45)); B.halo.push([lx,3.9,lz,c]);
    B.pool.push(G3(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),c,lx,.08,lz,6,1,6)); s.streaks.push({x:lx+wd[0]*2,z:lz+wd[1]*2,c,len:22,w:.9}); } },
 arches(B,s,o){ for(const b of o.b){ const P2=b.p, L=[0]; for(let j=1;j<P2.length;j++) L.push(L[j-1]+Math.hypot(P2[j][0]-P2[j-1][0],P2[j][1]-P2[j-1][1])); const Lt=L[L.length-1], n=b.n||3;
    const along=sv=>{ let j=1; while(j<L.length-1&&L[j]<sv) j++; const f=(sv-L[j-1])/Math.max(.01,L[j]-L[j-1]), A=P2[j-1], Bq=P2[j]; const dx=Bq[0]-A[0], dz=Bq[1]-A[1], l=Math.hypot(dx,dz)||1;
      return {x:A[0]+dx*f,z:A[1]+dz*f,tx:dx/l,tz:dz/l}; };
    for(let i=0;i<n;i++){ const s0=Lt*(i/n)+Lt*.02, s1=Lt*((i+1)/n)-Lt*.02, H=(n===3?[.75,1,.75][i]:.9)*Math.min(15,Math.max(8,Lt/n*.32));
      for(const sd of [1,-1]){ const pts=[], led=[];
        for(let t=0;t<=24;t++){ const u=t/24, q=along(s0+(s1-s0)*u), off=b.w/2+.5; const x=q.x-q.tz*off*sd, z=q.z+q.tx*off*sd, y=.2+H*Math.sin(u*Math.PI);
          pts.push(new T.Vector3(x,y,z)); led.push(new T.Vector3(x,y+.5,z)); B.halo.push([x,y+.5,z,(i%2&&b.col2)?b.col2:b.col]); if(t%3===0&&t>0&&t<24) s.streaks.push({x,z,c:(i%2&&b.col2)?b.col2:b.col,len:30,w:1.3}); }
        B.arch.push(colorize(new T.TubeGeometry(new T.CatmullRomCurve3(pts),30,.45,7),'#eeeeea'));
        B.glow.push(col3(new T.TubeGeometry(new T.CatmullRomCurve3(led),30,.3,6),(i%2&&b.col2)?b.col2:b.col));
        for(const e of [0,24]) B.props.push(P(BOX,'#cfcfc9',pts[e].x,.6,pts[e].z,1.4,1.2,1.4)); } }
    // deck edges and railings so the crossing reads as a bridge over the lake
    for(let sv=0;sv<Lt;sv+=4){ const q=along(sv+2), ry=Math.atan2(q.tx,q.tz); for(const sd of [1,-1]){ const off=b.w/2+.15, x=q.x-q.tz*off*sd, z=q.z+q.tx*off*sd;
      B.props.push(P(BOX,'#d9d7d0',x,.45,z,.35,.9,4.05,0,ry,0)); B.props.push(P(BOX,'#f2f1ec',x,1.02,z,.12,.08,4.05,0,ry,0,.4)); } } } },
 shapla(B,s){ const x=s.x, z=s.z, K=1.45, P=(geo,c,X,y,Z,sx,sy,sz,rx=0,ry=0,rz=0,gl=0)=>window._P(geo,c,x+(X-x)*K,y*K,z+(Z-z)*K,sx*K,sy*K,sz*K,rx,ry,rz,gl);
  B.props.push(P(CYL,'#cdd0d2',x,.3,z,10.5,.6,10.5)); B.props.push(P(CYL,'#4f7f96',x,.62,z,9.8,.06,9.8,0,0,0,.9)); B.props.push(P(CYL,'#e9e9e4',x,2.2,z,1.7,3.2,1.7));
  B.props.push(P(CYL,'#dfe6da',x,5.4,z,.55,4,.55)); for(const [y,r] of [[4.1,3.2],[5.3,2.6]]) B.props.push(P(CYL,'#2f7d4f',x,y,z,r,.14,r,.06,0,.05));
  B.props.push(P(SPH,'#f2c230',x,8.1,z,1.1,.8,1.1,0,0,0,.3));
  [[8,.55,1.35,'#f7f7f3'],[8,.95,1.15,'#f9f6f4'],[6,1.25,.9,'#f3e7ec']].forEach(([cnt,pitch,rad,c],ring)=>{ for(let k=0;k<cnt;k++){ const a=(k+(ring%2)*.5)/cnt*Math.PI*2;
    const g=SPH.clone().toNonIndexed(); g.scale(.78,.2,2.3); g.translate(0,0,1.9); g.rotateX(-pitch); g.rotateY(a); g.scale(K,K,K); g.translate(x+Math.sin(a)*rad*.3*K,(7.7+ring*.25)*K,z+Math.cos(a)*rad*.3*K); B.props.push(colorize(g,c,.2)); } });
  for(let k=0;k<10;k++){ const a=k/10*Math.PI*2; B.glow.push(G3(SPH_S,'#fff6e0',x+Math.sin(a)*9.6*K,.75,z+Math.cos(a)*9.6*K,.22,.22,.22)); B.halo.push([x+Math.sin(a)*9.6*K,.9,z+Math.cos(a)*9.6*K,'#fff6e0']); } },
 flowers(B,s,o,A){ const n=o.n||8; let side=1; const tryAt=(i,sd)=>{ const f=(i-n/2)*2.9, lx=Math.cos(A.h)*sd, lz=-Math.sin(A.h)*sd, fx=Math.sin(A.h), fz=Math.cos(A.h), off=A.w/2+1.7;
    return [A.x+fx*f+lx*off,A.z+fz*f+lz*off,lx,lz,fx,fz]; };
  if(!walkable(...tryAt(0,1).slice(0,2))) side=-1;
  for(let i=0;i<n;i++){ const [x,z,lx,lz,fx,fz]=tryAt(i,side); if(!walkable(x,z)) continue; const ry=Math.atan2(fx,fz);
    B.props.push(P(BOX,'#7a5230',x,.8,z,2.2,.08,1,0,ry+Math.PI/2,0)); for(const e of [-1,1]) for(const q of [-1,1]) B.props.push(P(BOX,'#4e3420',x+fx*e*1+lx*q*.42,.4,z+fz*e*1+lz*q*.42,.06,.8,.06));
    for(const e of [-1,1]) B.posts.push([x+fx*e*1.05+lx*.5,z+fz*e*1.05+lz*.5,.1]); for(const e of [-1,1]) B.props.push(seg([x+fx*e*1.05+lx*.5,0,z+fz*e*1.05+lz*.5],[x+fx*e*1.05+lx*.5,2.45,z+fz*e*1.05+lz*.5],.045,'#b89a62'));
    B.props.push(seg([x-fx*1.1+lx*.5,2.35,z-fz*1.1+lz*.5],[x+fx*1.1+lx*.5,2.35,z+fz*1.1+lz*.5],.04,'#b89a62'));
    for(let k=0;k<9;k++){ const u=-1+k/4, cx=x+fx*u+lx*.5, cz=z+fz*u+lz*.5, tp=Math.random(), c1=tp<.75?'#ff8a12':tp<.9?'#ffc61a':'#d7263d', c2=tp<.75?'#ffb020':c1;
      for(let b=0;b<10;b++) B.props.push(P(SPH_S,b%2?c1:c2,cx,2.22-b*.135,cz,.075,.075,.075,0,0,0,.1)); }
    for(let k=0;k<14;k++) B.props.push(P(SPH_S,pick(['#ff8a12','#ffc61a','#d7263d','#ffffff','#f06292']),x+fx*(Math.random()*2-1)*.95+lx*(Math.random()-.5)*.8,.9+Math.random()*.08,z+fz*(Math.random()*2-1)*.95+lz*(Math.random()-.5)*.8,.11,.08,.11));
    for(let k=0;k<3;k++){ const bx=x+fx*(k-1)*.7-lx*.85, bz=z+fz*(k-1)*.7-lz*.85; B.props.push(P(CYL,pick(['#ff6a00','#e53935','#1e88e5']),bx,.2,bz,.24,.4,.24,0,0,0,.3));
      for(let q=0;q<7;q++) B.props.push(P(SPH_S,k===1?'#f5f5ef':'#c2102a',bx+(Math.random()-.5)*.3,.5+Math.random()*.15,bz+(Math.random()-.5)*.3,.07,.07,.07)); } } },
 hawkers(B,s,o,A){ const n=o.n||12; const fx=Math.sin(A.h), fz=Math.cos(A.h);
  for(let i=0;i<n;i++){ const sd=i%2?1:-1, lx=Math.cos(A.h)*sd, lz=-Math.sin(A.h)*sd, f=(Math.floor(i/2)-n/4)*3.4, off=A.w/2+1.6, x=A.x+fx*f+lx*off, z=A.z+fz*f+lz*off; if(!walkable(x,z)) continue;
    const ry=Math.atan2(fx,fz), face=Math.atan2(-lx,-lz), vx=x+lx*1.05, vz=z+lz*1.05;
    if(walkable(vx,vz)) B.figs.push({kind:Math.random()<.55?'vendor':pick(['lungi','pants']),x:vx,z:vz,h:face+(Math.random()-.5)*.6,tint:pick(['#f2efe6','#d9d2bf','#c9d6e3','#e8e0cc','#b0bec5'])});
    if(Math.random()<.4){ cart(B,x-lx*.5,z-lz*.5,ry); continue; }
    if(Math.random()<.6){ B.props.push(P(BOX,pick(['#1d5fb8','#2a7fc9','#15808a','#1b4f9c']),x,2.55,z,3.2,.04,2.4,0,ry,0,.5)); for(const e of [-1,1]) for(const q of [-1,1]) B.posts.push([x+fx*e*1.5+lx*q*1.1,z+fz*e*1.5+lz*q*1.1,.1]); for(const e of [-1,1]) for(const q of [-1,1]) B.props.push(seg([x+fx*e*1.5+lx*q*1.1,0,z+fz*e*1.5+lz*q*1.1],[x+fx*e*1.5+lx*q*1.1,2.55,z+fz*e*1.5+lz*q*1.1],.035,'#8a7a5a')); }
    else { B.props.push(seg([x,0,z],[x,2.3,z],.04,'#333')); B.posts.push([x,z,.1]); B.props.push(P(CONE8,pick(['#e53935','#1e88e5','#fdd835','#43a047','#8e24aa','#ff7043']),x,2.45,z,1.35,.55,1.35,0,0,0,.3)); }
    B.props.push(P(BOX,pick(['#c62828','#2e7d32','#f5f5f5']),x,.05,z,1.6,.02,1.2,0,ry,0)); for(let q=0;q<6;q++) B.props.push(P(BOX,pick(['#e53935','#fdd835','#43a047','#1e88e5','#ffffff','#6d4c41']),x+(Math.random()-.5)*1.2,.15,z+(Math.random()-.5)*1.2,.25,.12,.2)); } },
 avenue(B,s,o,A){ const step=o.dense?9:12.5; let n=0; const cap=IS_TOUCH?70:140;
  for(const line of roadSamples(A.x,A.z,o.r||160,step,[0,6])) for(const p of line) for(const sd of [1,-1]){ if(n>=cap) continue; const lx=Math.cos(p.h)*sd, lz=-Math.sin(p.h)*sd, off=p.w/2+1.9, x=p.x+lx*off, z=p.z+lz*off;
    if(o.kerb) for(let k=0;k<Math.round(step);k++){ const u=(k-step/2), fx=Math.sin(p.h), fz=Math.cos(p.h), kx=p.x+lx*(p.w/2+.15)+fx*u, kz=p.z+lz*(p.w/2+.15)+fz*u; B.props.push(P(BOX,k%2?'#f2f2ee':'#1d1d1d',kx,.13,kz,.28,.26,.98,0,p.h,0)); }
    if(!walkable(x,z)||Math.random()<.2) continue; n++; const h=3+Math.random()*1.5, s2=.9+Math.random()*.6;
    B.props.push(P(CYL,'#5b4636',x,h/2,z,.2*s2,h,.2*s2)); B.posts.push([x,z,.24*s2]); for(let c=0;c<3;c++) B.props.push(P(SPH_S,pick(['#3d6e2e','#46783a','#35612a']),x+(Math.random()-.5)*2.2,h+1.2+Math.random()*1.6,z+(Math.random()-.5)*2.2,2.2*s2,1.7*s2,2.2*s2)); } },
 rickrow(B,s,o,A){ const n=Math.round((o.n||8)*(IS_TOUCH?.6:1)), fx=Math.sin(A.h), fz=Math.cos(A.h);
  for(const sd of [1,-1]){ const lx=Math.cos(A.h)*sd, lz=-Math.sin(A.h)*sd, off=A.w/2-.9; if(!walkable(A.x+lx*(off+2.5),A.z+lz*(off+2.5))&&sd===1) continue;
    for(let i=0;i<n;i++){ const f=8+i*1.25, x=A.x+fx*f+lx*off, z=A.z+fz*f+lz*off, hv=A.h+sd*.55+Math.PI*(sd<0?1:0); const v=makeVehicle('rickshaw',x,z,hv,randInt(0,11),false); Object.assign(v,{fixed:true,spd:0}); s.veh.push(v);
      const r=Math.random(); if(r<.45) B.figs.push({kind:'puller',key:'sit',x:x-Math.sin(hv)*.5,y:.36,z:z-Math.cos(hv)*.5,h:hv,seat:1,o:{gamcha:true}});           // resting on the passenger seat
      else if(r<.65){ const px=x+Math.cos(hv)*.85, pz=z-Math.sin(hv)*.85; B.figs.push({kind:'puller',x:px,z:pz,h:hv+Math.PI/2+(Math.random()-.5),o:{gamcha:true}}); } }
    break; } },
 police(B,s,o,A){ const fx=Math.sin(A.h), fz=Math.cos(A.h);
  for(const sd of (IS_TOUCH?[1]:[1,-1])){ const lx=Math.cos(A.h)*sd, lz=-Math.sin(A.h)*sd, off=Math.max(A.w*.5-.8,A.w*.33+1.9), f=sd>0?9:16, x=A.x+fx*f+lx*off, z=A.z+fz*f+lz*off;
    const dx=-fx*.75-lx*.65, dz=-fz*.75-lz*.65;
    B.props.push(P(CYL,'#f2f2ee',x,.13,z,.5,.26,.5)); B.posts.push([x,z,.55]); B.props.push(P(CYL,'#d32f2f',x,.2,z,.51,.06,.51));                                   // the little round stand
    B.props.push(seg([x-dx*.5,.26,z-dz*.5],[x-dx*.5,2.5,z-dz*.5],.03,'#444')); B.props.push(P(CONE8,sd>0?'#1565c0':'#d32f2f',x-dx*.5,2.62,z-dz*.5,1.25,.42,1.25,0,0,0,.35));
    B.figs.push({kind:'sergeant',key:'wave',x,y:.26,z,h:Math.atan2(dx,dz),wave:true,tint:'#a9c8e8',o:{low:'#1f2c46'}}); } },
 jam(B,s,o,A){ const types=o.types||['bus','car','cng'], L=o.L||80, cap=Math.round((o.n||16)*(IS_TOUCH?.55:1)), LEN={bus:12.5,dbus:12.5,minibus:9.5,truck:10,car:6,microbus:6.5,cng:4.6,rickshaw:3.6,bike:3,leguna:6}, me=pp(), cp=camOf(s).p;
  const roads=[A.r, ...RMAP.RM.pieces.filter(r=>r!==A.r&&r.k<=5&&r.xs.some((x,j)=>Math.hypot(x-A.x,r.zs[j]-A.z)<18))].slice(0,2); let n=0, ti=0;
  for(const r of roads){ let s0=A.s; if(r!==A.r){ let bj=0,bd=1e18; r.xs.forEach((x,j)=>{ const d=(x-A.x)**2+(r.zs[j]-A.z)**2; if(d<bd){ bd=d; bj=j; } }); s0=r.L[bj]; } const dirs=(r.fl&1)?[1]:[1,-1];
    for(const dir of dirs) for(const lane of [.14,.33]){ let sv=Math.max(0,s0-L)+Math.random()*3;
      while(sv<Math.min(r.len,s0+L)&&n<cap){ const type=types[ti++%types.length]; const [x,z,h]=RMAP.at(r,sv), hh=dir>0?h:h+Math.PI, off=r.w*lane;
        const X=x-Math.cos(hh)*off, Z=z+Math.sin(hh)*off; sv+=(LEN[type]||6)+.6+Math.random()*1.6;
        if(Math.hypot(X-me.x,Z-me.z)<8||Math.hypot(X-cp.x,Z-cp.z)<11||vehicles.some(v=>Math.hypot(v.x-X,v.z-Z)<3)) continue;
        const v=makeVehicle(type,X,Z,hh+(Math.random()-.5)*.08,type==='dbus'?0:randInt(0,11),true); Object.assign(v,{fixed:true,spd:0,spotJam:true}); s.veh.push(v); SP.jam.push(v); n++; } } } },
 flood(B,s,o,A){ s.zones.push({x:A.x,z:A.z,r:o.r||180,d:o.d||.5}); },
};
function build(s){ const A=anchorOf(s)||{x:s.x,z:s.z,h:0,w:7,r:null,s:0}; const B=Bk(); s.streaks=[]; s.veh=[]; s.zones=[];
  for(const [k,o] of s.kits){ try{ if(KIT[k]&&(A.r||!['jam','rickrow'].includes(k))) KIT[k](B,s,o||{},A); }catch(e){ console.warn('spot kit',s.id,k,e); } }
  if(A.r&&s.kits.some(k=>k[0]==='jam')) try{ KIT.police(B,s,{},A); }catch(e){ console.warn('spot police',s.id,e); }
  s.g=finishB(B,s); figBuild(s,B);
  for(const p of B.posts) RMAP.addPost(p[0],p[1],p[2],s); for(const f of B.figs) if(!f.seat) RMAP.addPost(f.x,f.z,.3,s); }
// street people who stay put: traffic police waving at the jam, vendors behind stalls and carts, pullers resting on their rickshaws
function figBuild(s,B){ s.figs=[]; const by={}; for(const f of B.figs){ const k=f.kind+(f.key||''); (by[k]=by[k]||[]).push(f); }
  for(const key in by){ const L=by[key], f0=L[0], im=makeCrowdMesh(animatedPersonGeo(f0.kind,{...(f0.o||{}),mustache:Math.random()<.5,beard:f0.kind==='puller'&&Math.random()<.5}),L.length), A=im.geometry.attributes;
    L.forEach((f,i)=>{ _o.position.set(f.x,f.y||0,f.z); _o.rotation.set(0,f.h,0); _o.scale.set(1,1,1); _o.updateMatrix(); im.setMatrixAt(i,_o.matrix);
      const t=new T.Color(f.tint||tintFor(f.kind==='puller'||f.kind==='vendor'?'lungi':f.kind)); A.iTint.setXYZ(i,t.r,t.g,t.b); A.iAnim.setXYZW(i,Math.random()*6,0,0,f.seat||0); });
    A.iTint.needsUpdate=true; A.iAnim.needsUpdate=true; im.instanceMatrix.needsUpdate=true; im.castShadow=!IS_TOUCH; s.figs.push({im,L,wave:L.some(f=>f.wave)}); } }
function figTick(s,t){ for(const F of s.figs){ if(!F.wave) continue; const A=F.im.geometry.attributes.iAnim;
  F.L.forEach((f,i)=>{ const c=(t*.5+i*.37)%4; A.setZ(i,c<2.6?.55+.4*Math.sin(t*3.1+i)*Math.min(1,c):0); }); A.needsUpdate=true; } }
function dispose(s){ if(s.g){ scene.remove(s.g); s.g.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); s.g=null; s.streakMesh=null; }
  if(s.figs){ for(const F of s.figs){ scene.remove(F.im); F.im.geometry.dispose(); F.im.dispose&&F.im.dispose(); } s.figs=[]; }
  RMAP.dropPosts(s);
  for(const v of s.veh){ if(v===player.inVeh) continue; removeVehicle(v); const i=SP.jam.indexOf(v); if(i>=0) SP.jam.splice(i,1); } s.veh=[]; s.zones=[]; s.anchor=null; }
// ---------- night: after ~19:00 the sky goes dark, lamps and lake lights come on (the game clock keeps running on the real map)
const NT=new T.Color(0x070b18), NB=new T.Color(0x2a2232), NH=new T.Color(0x56628f);
function nightTick(dt){ const hr=(state.clock%86400)/3600, n=hr>=12?sm((hr-18.6)/1.5):1-sm((hr-4.8)/1.4); SP.night=n;
  if(n>0){ const u=skyMat.uniforms; u.top.value.lerp(NT,n*.93); u.bot.value.lerp(NB,n*.88); u.sunAmt.value*=1-n; scene.fog.color.copy(u.bot.value);
    sun.intensity*=1-n*.96; hemi.intensity*=1-.45*n; hemi.color.lerp(NH,n*.6); if(shopMat) shopMat.emissiveIntensity+=n*1.3; if(signMat) signMat.emissiveIntensity=.35+n*1.15; }
  else if(signMat) signMat.emissiveIntensity=.35;
  if(n>.05&&typeof rainbow!=='undefined'&&rainbow){ rainbow.visible=false; rainbowAmt=0; }
  if(SP.win) for(const m of SP.win) m.emissiveIntensity=n*.85;
  if(SP.M){ const k=.3+.95*n+(rainLevel>.5?.1:0); SP.M.glow.color.setRGB(k,k,k); SP.M.pool.opacity=n*.55; SP.M.streak.opacity=n*.75; SP.M.halo.opacity=n*.85; SP.M.arch.emissive.setRGB(.55*n,.58*n,.65*n); } }
// ---------- region flooding: low spots fill while it rains and drain slowly after (blueprint §2)
function floodTick(){ let z=0; const me=pp();
  for(const s of SP.list) for(const q of s.zones){ const d=Math.hypot(me.x-q.x,me.z-q.z); z=Math.max(z,q.d*sm((q.r-d)/(q.r*.35))); }
  if(water.target!==SP.wSet) SP.wBase=water.target;
  const want=Math.max(SP.wBase,z*clamp(rainLevel*1.3,0,1)); water.target=want; SP.wSet=want; }
// ---------- arrival card, reward and the photo-angle camera
function cardEl(){ if(SP.card) return SP.card; const c=document.createElement('div'); c.id='spotCard';
  c.style.cssText='position:fixed;left:50%;bottom:21%;transform:translateX(-50%);width:min(430px,92vw);background:rgba(12,16,22,.9);color:#fff;border-radius:16px;padding:12px 14px 12px;z-index:70;font-family:"Hind Siliguri",sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.45);border:1px solid rgba(255,255,255,.12);display:none';
  c.innerHTML='<div id="spIm" style="position:relative;margin:-12px -14px 9px;border-radius:16px 16px 0 0;overflow:hidden;aspect-ratio:16/9;background:#0b0e12;cursor:pointer"><img id="spI" alt="" style="width:100%;height:100%;object-fit:cover;display:block"><span id="spIC" style="position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.62);padding:2px 9px;border-radius:8px;font-size:12px"></span></div>'+'<div id="spK" style="font-size:13px;color:#ffd23c;font-weight:700"></div><div id="spN" style="font-size:19px;font-weight:800;line-height:1.25;margin:2px 0"></div><div id="spD" style="font-size:14px;opacity:.88;line-height:1.35"></div><div id="spP" style="font-size:12px;opacity:.6;margin-top:4px"></div>'+
    '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn pill" id="spV" style="flex:1">📷 ছবির মতো দেখাও</button><button class="btn ghost" id="spX" style="min-width:52px">✕</button></div>';
  document.body.appendChild(c); c.querySelector('#spV').onclick=e=>{ e.stopPropagation(); const s=SP.list.find(q=>q.id===SP.cardFor); if(s) view(s); };
  c.querySelector('#spX').onclick=e=>{ e.stopPropagation(); hideCard(); };
  c.querySelector('#spIm').onclick=e=>{ e.stopPropagation(); const s=SP.list.find(q=>q.id===SP.cardFor); if(s&&s.pics&&s.pics.length>1){ SP.pi=(SP.pi+1)%s.pics.length; photoIn(c,s); SP.cardT=Math.max(SP.cardT,10); } };
  return SP.card=c; }
function photoIn(c,s){ const P=s.pics||[], box=c.querySelector('#spIm'); if(!P.length){ box.style.display='none'; return; } box.style.display='block'; const n=P[SP.pi%P.length];
  c.querySelector('#spI').src=`photos/${n}.webp`; c.querySelector('#spIC').textContent=`আসল ছবি #${bn(n)}`+(P.length>1?` · ${bn(SP.pi%P.length+1)}/${bn(P.length)} (ট্যাপ করো)`:''); }
function showCard(s,first){ const c=cardEl(); c.querySelector('#spK').textContent=`📷 ছবির জায়গা ${bn(SP.seen.size)}/${bn(SP.list.length)} · ${s.area} (ব্লুপ্রিন্ট: ${s.bp})`+(first?' · নতুন! +৳১৫০':'');
  c.querySelector('#spN').textContent=s.name; c.querySelector('#spD').textContent=s.desc; c.querySelector('#spP').textContent='ওপরে আসল ছবি, আর "ছবির মতো দেখাও" চাপলে খেলায় একই দৃশ্য'; SP.pi=0; photoIn(c,s);
  const wide=innerHeight<520&&innerWidth>innerHeight, im=c.querySelector('#spIm');
  if(wide){ c.style.width='min(720px,78vw)'; c.style.bottom='8px'; c.style.display='grid'; c.style.gridTemplateColumns='44% 1fr'; c.style.columnGap='12px'; c.style.alignItems='center';
    im.style.margin='-12px 0 -12px -14px'; im.style.borderRadius='16px 0 0 16px'; im.style.aspectRatio='auto'; im.style.height='100%'; im.style.minHeight='150px'; im.style.gridRow='1 / span 6'; }
  else { c.style.width='min(430px,92vw)'; c.style.bottom='21%'; c.style.display='block'; im.style.margin='-12px -14px 9px'; im.style.borderRadius='16px 16px 0 0'; im.style.aspectRatio='16/9'; im.style.height=''; im.style.minHeight=''; im.style.gridRow=''; }
  SP.cardFor=s.id; SP.cardT=16; }
function hideCard(){ if(SP.card) SP.card.style.display='none'; SP.cardT=0; }
function camOf(s){ const C=s.cam||{t:'street',y:1.6}; if(C.t==='fixed') return {p:new T.Vector3(...C.p),l:new T.Vector3(...C.l)};
  const A=anchorOf(s)||{x:s.x,z:s.z,h:0,w:7}, fx=Math.sin(A.h), fz=Math.cos(A.h), lx=Math.cos(A.h), lz=-Math.sin(A.h), y=C.y||1.6;
  if(C.t==='orbit'){ const d=C.d||70; return {p:new T.Vector3(s.x-fx*d,C.y||28,s.z-fz*d),l:new T.Vector3(s.x,C.ly??6,s.z)}; }
  if(C.t==='elev') return {p:new T.Vector3(A.x-fx*24+lx*A.w*.2,y,A.z-fz*24+lz*A.w*.2),l:new T.Vector3(A.x+fx*70,0,A.z+fz*70)};
  return {p:new T.Vector3(A.x-fx*7+lx*A.w*.22,y,A.z-fz*7+lz*A.w*.22),l:new T.Vector3(A.x+fx*60,y*.85+.6,A.z+fz*60)}; }
function view(s){ hideCard(); const L=s.look||[0,.4,0,11];
  rainLevel=rainTarget=L[0]; cloudLevel=cloudTarget=L[1]; state.clock=L[3]*3600; SP.wBase=L[2]; water.target=SP.wSet=L[2]; water.level=L[2];
  rainbowAmt=0; if(typeof rainbow!=='undefined'&&rainbow) rainbow.visible=false;
  const c=camOf(s), dir=c.l.clone().sub(c.p).setY(0).normalize(); SP.view={t:0,dur:11,c,dir,s};
  const hook=cam=>{ const V=SP.view; if(!V){ return; } cam.position.copy(V.c.p).addScaledVector(V.dir,V.t*.35); cam.lookAt(V.c.l); };
  SP.hook=hook; window.__camHook=hook; pip(s); big('📷 '+s.name,'রেফারেন্স ছবি '+s.photos.map(n=>'#'+bn(n)).join(', ')+' এর দৃশ্য — '+s.area,4); }
function endView(){ SP.view=null; if(window.__camHook===SP.hook) window.__camHook=null; if(SP.pipEl) SP.pipEl.style.display='none'; }
function pip(s){ const P=s.pics||[]; if(!P.length) return; let e=SP.pipEl; if(!e){ e=SP.pipEl=document.createElement('div');
    e.style.cssText='position:fixed;right:12px;top:calc(12px + env(safe-area-inset-top));width:min(34vw,300px);border-radius:12px;overflow:hidden;z-index:71;box-shadow:0 6px 24px rgba(0,0,0,.5);border:2px solid rgba(255,255,255,.85);background:#000;display:none;pointer-events:none';
    e.innerHTML='<img style="width:100%;display:block;aspect-ratio:16/10;object-fit:cover"><div style="position:absolute;left:6px;top:6px;background:rgba(0,0,0,.6);color:#fff;font:700 12px \'Hind Siliguri\',sans-serif;padding:1px 7px;border-radius:7px">আসল ছবি</div>'; document.body.appendChild(e); }
  e.querySelector('img').src=`photos/${P[0]}.webp`; e.style.display='block'; }
// ---------- per-frame
function tick(dt){ crowdTick(dt); if(!SP.ok) return; const me=pp();
  if(SP.view){ SP.view.t+=dt; if(SP.view.t>SP.view.dur||state.failT>0) endView(); }
  if(SP.cardT>0){ SP.cardT-=dt; const s=SP.list.find(q=>q.id===SP.cardFor); if(SP.cardT<=0||(s&&Math.hypot(s.x-me.x,s.z-me.z)>90)) hideCard(); }
  floodTick();
  for(let i=SP.jam.length-1;i>=0;i--){ const v=SP.jam[i]; if(v===player.inVeh){ v.fixed=false; v.spotJam=false; SP.jam.splice(i,1); for(const s of SP.list){ const k=s.veh.indexOf(v); if(k>=0) s.veh.splice(k,1); } } }
  for(const s of SP.list){ if(s.streakMesh&&SP.M.streak.opacity>.01) streakTick(s); if(s.poolMesh) s.poolMesh.position.y=Math.max(0,water.level-.05); if(s.figs&&s.figs.length) figTick(s,state.time); }
  if((SP.t-=dt)>0) return; SP.t=.5; let built=false;
  for(const s of SP.list){ const d=Math.hypot(s.x-me.x,s.z-me.z);
    if(!s.g&&d<BUILD&&!built){ const t=RMAP.tileAt(s.x,s.z); if(t&&t.state==='ok'){ build(s); built=true; } }
    else if(s.g&&d>BUILD+260) dispose(s);
    if(d<42&&SP.cardFor!==s.id&&!SP.view&&state.failT<=0){ const first=!SP.seen.has(s.id);
      if(first){ SP.seen.add(s.id); saveSeen(); state.money+=150; addXP(40); addCoins(15); AU.tone&&AU.tone(880,1320,.35,'sine',.05); }
      showCard(s,first); }
    if(d>140&&SP.cardFor===s.id&&SP.cardT<=0) SP.cardFor=null; } }
const _o=new T.Object3D();
function streakTick(s){ const im=s.streakMesh, cam=SP.view?SP.view.c.p.clone().addScaledVector(SP.view.dir,SP.view.t*.35):camera.position, y=Math.max(.05,water.level+.03);
  s.streaks.forEach((q,i)=>{ const dx=cam.x-q.x, dz=cam.z-q.z, far=Math.hypot(dx,dz); _o.position.set(q.x,y,q.z); _o.rotation.set(0,Math.atan2(dx,dz),0);
    _o.scale.set(q.w*Math.max(1,far/70),1,Math.min(q.len*Math.max(1,far/120),far*.6)); _o.updateMatrix(); im.setMatrixAt(i,_o.matrix); }); im.instanceMatrix.needsUpdate=true; }
// ---------- crowds: the game's own animated people, walking both ways along the real roads around the player in busy areas
const CR={slots:[],ppl:[],on:false,built:false,t:0};
function crowdBuild(){ if(CR.built) return; CR.built=true; const n=IS_TOUCH?60:140, kinds=['lungi','pants','panjabi','salwar','sari','burqa','office','pants','salwar','lungi','student','worker'];
  const per=Math.ceil(n/kinds.length); kinds.forEach((kind,ki)=>{ for(const umb of [false,true]){
    const geo=animatedPersonGeo(kind,{umbrella:umb?pick(['#111111','#1d3f8a','#5a1a1a','#2e4d2e','#c62828']):null,mustache:Math.random()<.5,beard:kind==='panjabi'||(kind==='worker'&&Math.random()<.4),cap:kind==='panjabi'&&Math.random()<.7?pick(['#f4f4f4','#8d8a80','#f4f4f4']):null,scarf:kind==='panjabi'&&Math.random()<.35,
      low:kind==='salwar'?pick(['#f2f2f2','#ffd23c','#f8bbd0','#80cbc4']):kind==='office'?'#2b2f3a':pick(['#2b2f3a','#3b3b3b','#4a3b2a','#2d4f8c']),blouse:pick(['#7d1f3a','#1f3a7d','#3a7d1f','#b8860b']),bag:Math.random()<.35?pick(['#5a3a22','#222','#7d1f3a']):null,shoe:['sari','salwar'].includes(kind)?'#7a3b3b':null});
    const im=makeCrowdMesh(geo,per); for(let i=0;i<per;i++){ const t=new T.Color(tintFor(kind)); geo.attributes.iTint.setXYZ(i,t.r,t.g,t.b); } geo.attributes.iTint.needsUpdate=true; CR.slots.push({im,kind,umb,ki}); } });
  for(let i=0;i<n;i++){ const ki=i%kinds.length, idx=Math.floor(i/kinds.length); CR.ppl.push({a:CR.slots[ki*2].im,b:CR.slots[ki*2+1].im,idx,r:null,s:0,dir:1,off:0,sp:1,phase:Math.random()*6,umbP:Math.random()}); } }
const alive=r=>r&&r.t&&RMAP.RM.tiles.get(r.t.tx+'_'+r.t.tz)===r.t;
function crowdCand(me){ if(CR.cand&&CR.candT>0&&Math.hypot(me.x-CR.cx,me.z-CR.cz)<25) return CR.cand; CR.candT=1.2; CR.cx=me.x; CR.cz=me.z;
  return CR.cand=RMAP.RM.pieces.filter(r=>r.k>=2&&r.k<=8&&r.xs.some((x,j)=>Math.abs(x-me.x)<90&&Math.abs(r.zs[j]-me.z)<90)); }
function crowdFocus(me){ let f=null, fd=150; for(const s of SP.list){ if(!s.g||!s.anchor) continue; const d=Math.hypot(s.anchor.x-me.x,s.anchor.z-me.z); if(d<fd){ fd=d; f=s.anchor; } } return f; }
function crowdPlace(p,me){ let cand=crowdCand(me); if(!cand.length){ p.r=null; return; }
  const F=Math.random()<.78?crowdFocus(me):null; if(F){ const near=cand.filter(r=>r.xs.some((x,j)=>Math.hypot(x-F.x,r.zs[j]-F.z)<45)||r===F.r); if(near.length) cand=near; }
  for(let t=0;t<8;t++){ const r=pick(cand), s=F&&r===F.r?Math.max(0,Math.min(r.len,F.s+(Math.random()-.5)*70)):Math.random()*r.len, [x,z]=RMAP.at(r,s); if(Math.hypot(x-me.x,z-me.z)>95) continue; p.r=r; p.s=s; p.dir=Math.random()<.5?1:-1;
    const lane=r.k>=6; p.off=(Math.random()<.5?1:-1)*(lane?r.w*(.15+Math.random()*.35):r.w/2+.7+Math.random()*1.6); p.sp=.85+Math.random()*.6; return; } p.r=null; }
function crowdTick(dt){ const me=pp(), want=RMAP.busy(me.x,me.z);
  if(want&&!CR.built) crowdBuild(); if(!CR.built) return;
  if(!want&&!CR.on) return; CR.on=want; CR.candT-=dt; const rain=rainLevel>.25, wl=water.level; let placed=0;
  for(const p of CR.ppl){ const hide=()=>{ _m4.makeScale(0,0,0); p.a.setMatrixAt(p.idx,_m4); p.b.setMatrixAt(p.idx,_m4); };
    if(!want){ hide(); continue; }
    if(!alive(p.r)){ if(placed++>12){ hide(); continue; } crowdPlace(p,me); if(!p.r){ hide(); continue; } }
    const vsp=p.sp*(1-Math.min(.6,wl)); p.s+=p.dir*vsp*dt; if(p.s<0||p.s>p.r.len){ p.dir=-p.dir; p.s=Math.max(0,Math.min(p.r.len,p.s)); }
    const [x,z,h]=RMAP.at(p.r,p.s), lx=Math.cos(h), lz=-Math.sin(h); let X=x+lx*p.off, Z=z+lz*p.off;
    if(Math.hypot(X-me.x,Z-me.z)>120||RMAP.cellVal(X,Z)===1){ p.r=null; hide(); continue; }
    const v=player.inVeh; if(v&&Math.hypot(v.x-X,v.z-Z)<3.2){ const k=Math.sign(p.off||1); p.off+=k*dt*4; X=x+lx*p.off; Z=z+lz*p.off; }
    p.am=p.am||(.42+Math.random()*.14); p.phase+=dt*vsp*PEOPLE.cad(p.am); const useB=rain&&p.umbP<.7, im=useB?p.b:p.a, other=useB?p.a:p.b, hh=p.dir>0?h:h+Math.PI;
    _q4.setFromEuler(_e4.set(.035,hh,Math.sin(p.phase)*.025,'YXZ')); _m4.compose(_v4.set(X,.03+Math.abs(Math.cos(p.phase))*.03,Z),_q4,_one4); im.setMatrixAt(p.idx,_m4);
    im.geometry.attributes.iAnim.setXYZW(p.idx,p.phase,p.am,0,0); _m4.makeScale(0,0,0); other.setMatrixAt(p.idx,_m4); }
  for(const sl of CR.slots){ sl.im.instanceMatrix.needsUpdate=true; sl.im.geometry.attributes.iAnim.needsUpdate=true; } }
const _m4=new T.Matrix4(), _q4=new T.Quaternion(), _e4=new T.Euler(), _v4=new T.Vector3(), _one4=new T.Vector3(1,1,1);
// ---------- maps
function drawMini(mg){ if(!SP.ok) return; const me=pp(); for(const s of SP.list){ if(Math.abs(s.x-me.x)>420||Math.abs(s.z-me.z)>420) continue;
  mg.fillStyle=SP.seen.has(s.id)?'#5ad17a':'#ffffff'; mg.strokeStyle='#000'; mg.lineWidth=1.5; mg.beginPath(); mg.arc(s.x,s.z,7,0,7); mg.fill(); mg.stroke(); mg.fillStyle='#111'; mg.fillRect(s.x-3.5,s.z-2,7,5); } }
function drawBig(g,ox,oz,k,dpr,W,span){ if(!SP.ok) return; g.textAlign='center'; g.textBaseline='middle';
  for(const s of SP.list){ const X=(s.x-ox)*k, Y=(s.z-oz)*k; if(X<-20||Y<-20||X>W+20||Y>W+20) continue; const r=9*dpr, seen=SP.seen.has(s.id);
    g.fillStyle=seen?'#5ad17a':'#ffffff'; g.strokeStyle='#000'; g.lineWidth=2*dpr; g.beginPath(); g.roundRect?g.roundRect(X-r,Y-r*.78,r*2,r*1.56,3*dpr):g.rect(X-r,Y-r*.78,r*2,r*1.56); g.fill(); g.stroke();
    g.fillStyle='#111'; g.beginPath(); g.arc(X,Y,r*.42,0,7); g.fill(); g.fillStyle=seen?'#5ad17a':'#fff'; g.beginPath(); g.arc(X,Y,r*.2,0,7); g.fill();
    if(span<=9000){ g.font=`700 ${Math.round(11*dpr)}px "Hind Siliguri"`; g.lineWidth=3*dpr; g.strokeStyle='rgba(0,0,0,.85)'; const t=s.name.split(' · ')[0]; g.strokeText('📷 '+t,X,Y+r*1.7); g.fillStyle='#ffe9a8'; g.fillText('📷 '+t,X,Y+r*1.7); } } }
function album(){ let A=SP.albumEl; if(!A){ A=SP.albumEl=document.createElement('div'); A.id='spAlbum';
    A.style.cssText='position:fixed;inset:0;z-index:80;background:rgba(10,13,18,.97);color:#fff;font-family:"Hind Siliguri",sans-serif;overflow:auto;-webkit-overflow-scrolling:touch;display:none;padding:calc(10px + env(safe-area-inset-top)) 12px 24px';
    document.body.appendChild(A); A.addEventListener('click',e=>e.stopPropagation()); }
  const seen=SP.list.filter(s=>SP.seen.has(s.id)).length;
  A.innerHTML=`<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><div style="flex:1"><div style="font-size:20px;font-weight:800">📷 ছবির অ্যালবাম</div><div style="font-size:13px;opacity:.75">${bn(seen)}/${bn(SP.list.length)} জায়গায় গেছো · ছবিতে ট্যাপ করলে বিস্তারিত আর পথ</div></div><button class="btn pill" id="spAX">✕ বন্ধ</button></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${SP.list.map((s,i)=>{ const P=s.pics||[], ok=SP.seen.has(s.id);
      return `<div data-i="${i}" style="background:#1a2028;border-radius:12px;overflow:hidden;cursor:pointer;border:1px solid ${ok?'#5ad17a':'rgba(255,255,255,.1)'}">
        <div style="position:relative;aspect-ratio:4/3;background:#0b0e12">${P.length?`<img loading="lazy" src="photos/t${P[0]}.webp" style="width:100%;height:100%;object-fit:cover;display:block">`:''}<span style="position:absolute;right:6px;top:6px;background:${ok?'#2e8b57':'rgba(0,0,0,.6)'};border-radius:8px;padding:0 7px;font-size:12px">${ok?'✓ গেছো':'নতুন'}</span></div>
        <div style="padding:6px 8px 8px;font-size:13px;line-height:1.3"><b>${s.name.split(' · ')[0]}</b><br><span style="opacity:.75">${s.name.split(' · ')[1]||''}</span></div></div>`; }).join('')}</div>
    <div style="font-size:11px;opacity:.5;margin-top:14px">অন্য সাইটের ওয়াটারমার্ক থাকা ছবি (#১, #২১, #৮৫) রাখা হয়নি।</div>`;
  A.querySelector('#spAX').onclick=()=>{ A.style.display='none'; };
  A.querySelectorAll('[data-i]').forEach(el=>el.onclick=()=>albumItem(SP.list[+el.dataset.i]));
  A.style.display='block'; A.scrollTop=0; }
function albumItem(s){ const A=SP.albumEl, P=s.pics||[]; let k=0;
  A.innerHTML=`<div style="display:flex;gap:8px;margin-bottom:10px"><button class="btn ghost" id="spAB">⬅ অ্যালবাম</button><div style="flex:1"></div><button class="btn pill" id="spAX">✕ বন্ধ</button></div>
    <div id="spAP" style="position:relative;border-radius:14px;overflow:hidden;background:#000;cursor:pointer"><img id="spAI" style="width:100%;max-height:62vh;object-fit:contain;display:block"><span id="spAC" style="position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.62);padding:2px 9px;border-radius:8px;font-size:13px"></span></div>
    <div style="font-size:21px;font-weight:800;margin:10px 0 2px">${s.name}</div><div style="font-size:13px;color:#ffd23c">${s.area} · ব্লুপ্রিন্ট: ${s.bp}${SP.seen.has(s.id)?' · ✓ গেছো':''}</div>
    <div style="font-size:15px;opacity:.88;margin:6px 0 12px;line-height:1.4">${s.desc}</div><button class="btn pill" id="spAG" style="width:100%">🧭 এখানে যাও — GPS পথ দেখাও</button>`;
  const show=()=>{ if(!P.length) return; A.querySelector('#spAI').src=`photos/${P[k]}.webp`; A.querySelector('#spAC').textContent=`আসল ছবি #${bn(P[k])}`+(P.length>1?` · ${bn(k+1)}/${bn(P.length)} (ট্যাপ করো)`:''); }; show();
  A.querySelector('#spAP').onclick=()=>{ k=(k+1)%Math.max(1,P.length); show(); };
  A.querySelector('#spAB').onclick=()=>album(); A.querySelector('#spAX').onclick=()=>{ A.style.display='none'; };
  A.querySelector('#spAG').onclick=()=>{ A.style.display='none'; RMAP.setDest(s.x,s.z,`📷 ${s.name} — বেগুনি পথ ধরে যাও`); if(typeof toggleMap==='function') toggleMap(false); };
  A.scrollTop=0; }
function pick2(x,z,tol){ let best=null, bd=tol; for(const s of SP.list){ const d=Math.hypot(s.x-x,s.z-z); if(d<bd){ bd=d; best=s; } } return best; }
function count(){ return `${bn(SP.seen.size)}/${bn(SP.list.length)}`; }
return {load,tick,night:nightTick,drawMini,drawBig,pick:pick2,count,view,endView,album,SP,CR,get jam(){ return SP.jam; },build,dispose};
})();
