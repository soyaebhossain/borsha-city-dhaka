// ================= People 2.0 — realistic-looking Dhaka people, made here (no outside models): smooth lofted bodies,
// sculpted heads with painted faces, hair and beards, clothes from a painted texture atlas (denim, checked lungi,
// floral kameez, striped office shirt + tie, reflective traffic vest…), and smooth elbows/knees/shoulders/hips.
// It keeps the game's GPU walk cycle (aLimb/aPivot/aPivot2 + per-instance iAnim), so crowds, pedestrians and heroes
// all switch to the new people. Texture alpha marks what the per-person colour tints (cloth/skin) and what keeps its
// own colours (eyes, prints, reflective stripes).
const PEOPLE=(()=>{
const T=THREE, AW=1024, AH=1536;
// ---------- texture atlas
const RG={plain:[0,0,32,32],skin:[32,0,64,64],hair:[96,0,96,64],beard:[192,0,96,64],cap:[288,0,64,64],gamcha:[352,0,96,64],tie:[448,0,32,64],vest:[480,0,160,64],kameezHem:[640,0,256,64],
  face:[0,64,128,128],                                          // 8 faces in a row: 0 clean,1 mustache,2 stubble,3 glasses,4 woman,5 woman bindi-less soft,6 elder,7 beard
  shirt:[0,192,256,256],denim:[256,192,256,256],tee:[512,192,256,256],office:[768,192,256,256],
  jeans:[0,448,256,256],cargo:[256,448,256,256],lungi:[512,448,256,256],kameez:[768,448,256,256],
  sari:[0,704,256,192],panjabi:[256,704,256,192],robe:[512,704,256,192],pajama:[768,704,256,192],
  shoe:[0,896,128,128],sandal:[128,896,128,128],fotua:[256,896,256,128],hoodie:[512,896,256,128],
  check:[0,1024,256,256],floral:[256,1024,256,256],chinos:[512,1024,256,256],scarf:[768,1024,256,128],knit:[768,1152,128,128],bag:[896,1152,128,128],kurta:[0,1280,256,256],sneaker:[256,1280,128,128]};
let ATLAS=null;
function atlas(){ if(ATLAS) return ATLAS;
  const cv=document.createElement('canvas'); cv.width=AW; cv.height=AH; const g=cv.getContext('2d');
  const mk=document.createElement('canvas'); mk.width=AW; mk.height=AH; const m=mk.getContext('2d'); m.fillStyle='#000'; m.fillRect(0,0,AW,AH);   // white in mk = keep own colour
  const R=(k)=>RG[k];
  const clip=(k,fn)=>{ const [x,y,w,h]=R(k); g.save(); g.beginPath(); g.rect(x,y,w,h); g.clip(); g.translate(x,y); m.save(); m.beginPath(); m.rect(x,y,w,h); m.clip(); m.translate(x,y); fn(w,h); g.restore(); m.restore(); };
  const own=(fn)=>{ fn(g); const fs=g.fillStyle, ss=g.strokeStyle; m.fillStyle='#fff'; m.strokeStyle='#fff'; const gg=g; fn(new Proxy(m,{get:(t,p)=>{ if(p==='fillStyle'||p==='strokeStyle') return '#fff'; const v=t[p]; return typeof v==='function'?v.bind(t):v; },set:(t,p,v)=>{ if(p!=='fillStyle'&&p!=='strokeStyle') t[p]=v; return true; }})); };
  const noiseR=(w,h,n,a,lo,hi,sz=2)=>{ for(let i=0;i<n;i++){ const v=lo+Math.random()*(hi-lo); g.fillStyle=`rgba(${v},${v},${v},${a})`; g.fillRect(Math.random()*w,Math.random()*h,sz,sz); } };
  const base=(w,h,v=235)=>{ g.fillStyle=`rgb(${v},${v},${v})`; g.fillRect(0,0,w,h); };
  clip('plain',(w,h)=>base(w,h,255));
  clip('skin',(w,h)=>{ base(w,h,240); noiseR(w,h,500,.25,200,255,1); });
  clip('hair',(w,h)=>{ base(w,h,200); for(let i=0;i<260;i++){ const x=Math.random()*w; g.strokeStyle=`rgba(${Math.random()<.5?90:255},${Math.random()<.5?90:255},${Math.random()<.5?90:255},.18)`; g.lineWidth=1; g.beginPath(); g.moveTo(x,0); g.bezierCurveTo(x+6,h*.3,x-6,h*.7,x+3,h); g.stroke(); } });
  clip('beard',(w,h)=>{ base(w,h,190); noiseR(w,h,900,.35,60,255,1.5); });
  clip('cap',(w,h)=>{ base(w,h,235); noiseR(w,h,200,.15,150,255,1); own(c=>{ c.fillStyle='#f4f4f4'; c.fillRect(0,h*.55,w,h*.18); }); });
  clip('gamcha',(w,h)=>{ own(c=>{ c.fillStyle='#b3261e'; c.fillRect(0,0,w,h); c.fillStyle='rgba(255,255,255,.85)'; for(let x=0;x<w;x+=12) c.fillRect(x,0,3,h); for(let y=0;y<h;y+=12) c.fillRect(0,y,w,3); c.fillStyle='#1b5e20'; for(let x=6;x<w;x+=24) c.fillRect(x,0,2,h); }); });
  clip('tie',(w,h)=>{ own(c=>{ c.fillStyle='#6a2c8e'; c.fillRect(0,0,w,h); c.strokeStyle='#d7c2ea'; c.lineWidth=3; for(let k=-h;k<h*2;k+=10){ c.beginPath(); c.moveTo(0,k); c.lineTo(w,k+w); c.stroke(); } }); });
  clip('vest',(w,h)=>{ own(c=>{ c.fillStyle='#c9f23a'; c.fillRect(0,0,w,h); c.fillStyle='#e8e8e8'; c.fillRect(0,h*.34,w,h*.09); c.fillRect(0,h*.62,w,h*.09); c.fillStyle='#c9c9c9'; c.fillRect(w*.47,0,w*.06,h*.34); c.fillStyle='rgba(0,0,0,.12)'; for(let i=0;i<300;i++) c.fillRect(Math.random()*w,Math.random()*h,1,1); }); });
  clip('kameezHem',(w,h)=>{ base(w,h,240); });
  // faces: front projection of the head; forehead at top, chin at the bottom, skin tone comes from the vertex colour
  for(let f=0;f<8;f++){ const [fx,fy]=[f*128,64]; g.save(); g.beginPath(); g.rect(fx,fy,128,128); g.clip(); g.translate(fx,fy); m.save(); m.beginPath(); m.rect(fx,fy,128,128); m.clip(); m.translate(fx,fy);
    const woman=f===4||f===5, elder=f===6;
    g.fillStyle='rgb(244,244,244)'; g.fillRect(0,0,128,128);
    const sh=(x,y,rx,ry,a)=>{ const gr=g.createRadialGradient(x,y,0,x,y,Math.max(rx,ry)); gr.addColorStop(0,`rgba(120,90,80,${a})`); gr.addColorStop(1,'rgba(120,90,80,0)'); g.fillStyle=gr; g.save(); g.translate(x,y); g.scale(rx/Math.max(rx,ry),ry/Math.max(rx,ry)); g.beginPath(); g.arc(0,0,Math.max(rx,ry),0,7); g.fill(); g.restore(); };
    sh(64,58,40,8,.18); sh(64,84,8,10,.25); sh(40,80,14,10,.08); sh(88,80,14,10,.08); sh(64,118,30,8,.12);
    for(const ex of [43,85]){ // eyes
      own(c=>{ c.fillStyle='#d9d0c4'; c.beginPath(); c.ellipse(ex,66,8,3.9,0,0,7); c.fill(); });
      own(c=>{ c.fillStyle='#3a2416'; c.beginPath(); c.arc(ex,66,3.4,0,7); c.fill(); c.fillStyle='#0c0806'; c.beginPath(); c.arc(ex,66,1.8,0,7); c.fill(); c.fillStyle='#fff'; c.fillRect(ex+1,64.5,1.3,1.3); });
      own(c=>{ c.strokeStyle='#1a120d'; c.lineWidth=woman?2:1.4; c.beginPath(); c.ellipse(ex,66,9.4,4.8,0,Math.PI*1.05,Math.PI*1.95); c.stroke(); if(woman){ c.beginPath(); c.moveTo(ex+(ex<64?-9:9),65); c.lineTo(ex+(ex<64?-12:12),63); c.stroke(); } });
      own(c=>{ c.strokeStyle=elder?'#cfcfcf':'#1a120d'; c.lineWidth=woman?2:3.2; c.lineCap='round'; c.beginPath(); c.moveTo(ex-10,56+(ex<64?1:0)); c.quadraticCurveTo(ex,52,ex+10,56+(ex<64?0:1)); c.stroke(); });
      if(elder){ g.strokeStyle='rgba(90,60,50,.35)'; g.lineWidth=1; for(let k=0;k<3;k++){ g.beginPath(); g.moveTo(ex+(ex<64?-11:11),64+k*3); g.lineTo(ex+(ex<64?-16:16),62+k*4); g.stroke(); } }
    }
    g.strokeStyle='rgba(110,70,60,.55)'; g.lineWidth=1.6; g.beginPath(); g.moveTo(58,88); g.quadraticCurveTo(64,92,70,88); g.stroke();   // nostrils
    g.fillStyle='rgba(90,55,50,.55)'; g.beginPath(); g.ellipse(59.5,88,2.2,1.3,0,0,7); g.ellipse(68.5,88,2.2,1.3,0,0,7); g.fill();
    // lips (tinted by skin, with a warm darker red)
    g.fillStyle=woman?'rgb(176,92,96)':'rgb(170,110,100)'; g.beginPath(); g.moveTo(52,100); g.quadraticCurveTo(64,95,76,100); g.quadraticCurveTo(64,108,52,100); g.fill();
    g.strokeStyle='rgba(70,35,30,.8)'; g.lineWidth=1.1; g.beginPath(); g.moveTo(53,100.5); g.quadraticCurveTo(64,102,75,100.5); g.stroke();
    if(f===1||f===7) own(c=>{ c.fillStyle='#17110c'; c.beginPath(); c.moveTo(50,97); c.quadraticCurveTo(64,90,78,97); c.quadraticCurveTo(64,94,50,97); c.fill(); });
    if(f===2||f===7){ g.fillStyle=f===7?'rgba(25,18,14,.6)':'rgba(40,30,25,.35)'; for(let i=0;i<(f===7?1400:500);i++){ const a=Math.random()*Math.PI, r=28+Math.random()*16; const x=64+Math.cos(a)*r*1.1, y=96+Math.sin(a)*r*.75; if(y>86) g.fillRect(x,y,1,1); } }
    if(f===3) own(c=>{ c.strokeStyle='#1b1b1b'; c.lineWidth=2; c.strokeRect(31,59,24,14); c.strokeRect(73,59,24,14); c.beginPath(); c.moveTo(55,64); c.lineTo(73,64); c.stroke(); });
    if(woman&&f===5) own(c=>{ c.fillStyle='#b3261e'; c.beginPath(); c.arc(64,52,2.2,0,7); c.fill(); });
    g.restore(); m.restore(); }
  // garments (grey-scale detail, tinted by the garment colour; buttons, prints and borders keep their own colours)
  const fabric=(w,h,a=.08)=>{ noiseR(w,h,w*h/40,a,120,255,1); };
  const placket=(w,h,top=.02,bot=.98,btn='#efefef')=>{ g.fillStyle='rgba(0,0,0,.16)'; g.fillRect(w*.5-1,h*top,2,h*(bot-top)); own(c=>{ c.fillStyle=btn; for(let y=h*top+14;y<h*bot;y+=h*.12){ c.beginPath(); c.arc(w*.5+4,y,2.2,0,7); c.fill(); } }); };
  const pocket=(w,h,x,y)=>{ g.strokeStyle='rgba(0,0,0,.22)'; g.lineWidth=1.5; g.strokeRect(x,y,w*.1,h*.13); g.beginPath(); g.moveTo(x,y+h*.03); g.lineTo(x+w*.1,y+h*.03); g.stroke(); };
  const sideSeams=(w,h)=>{ g.fillStyle='rgba(0,0,0,.12)'; g.fillRect(w*.25-1,0,2,h); g.fillRect(w*.75-1,0,2,h); };
  const folds=(w,h,n=14)=>{ for(let i=0;i<n;i++){ const x=Math.random()*w, y=Math.random()*h; g.strokeStyle=`rgba(0,0,0,${.05+Math.random()*.06})`; g.lineWidth=2+Math.random()*3; g.beginPath(); g.moveTo(x,y); g.quadraticCurveTo(x+8,y+14,x+2,y+30); g.stroke(); } };
  clip('shirt',(w,h)=>{ base(w,h,236); fabric(w,h); sideSeams(w,h); folds(w,h); placket(w,h); pocket(w,h,w*.56,h*.22); g.fillStyle='rgba(0,0,0,.18)'; g.fillRect(0,0,w,5); });
  clip('denim',(w,h)=>{ base(w,h,225); for(let y=0;y<h;y+=2){ g.fillStyle=`rgba(255,255,255,${.05+Math.random()*.05})`; g.fillRect(0,y,w,1); } for(let i=0;i<1400;i++){ g.fillStyle=`rgba(${Math.random()<.5?0:255},${Math.random()<.5?0:255},${Math.random()<.5?0:255},.08)`; g.fillRect(Math.random()*w,Math.random()*h,2,1); }
    sideSeams(w,h); folds(w,h,20); placket(w,h,.02,.98,'#d7d2c8'); pocket(w,h,w*.55,h*.2); pocket(w,h,w*.35,h*.2); g.fillStyle='rgba(0,0,0,.18)'; g.fillRect(0,0,w,5); });
  clip('tee',(w,h)=>{ base(w,h,238); fabric(w,h,.05); folds(w,h,10); g.fillStyle='rgba(0,0,0,.2)'; g.fillRect(w*.42,0,w*.16,6); sideSeams(w,h); });
  clip('office',(w,h)=>{ base(w,h,245); for(let x=0;x<w;x+=6){ g.fillStyle='rgba(60,90,160,.28)'; g.fillRect(x,0,1.4,h); } placket(w,h,.02,.98,'#ffffff'); pocket(w,h,w*.56,h*.22); sideSeams(w,h); folds(w,h,8); });
  clip('jeans',(w,h)=>{ base(w,h,215); for(let y=0;y<h;y+=2){ g.fillStyle=`rgba(255,255,255,${.05+Math.random()*.06})`; g.fillRect(0,y,w,1); } for(let i=0;i<1600;i++){ g.fillStyle=`rgba(255,255,255,.07)`; g.fillRect(Math.random()*w,Math.random()*h,3,1); }
    g.fillStyle='rgba(0,0,0,.16)'; for(const x of [.25,.75]) g.fillRect(w*x-1,0,2,h); g.strokeStyle='rgba(120,80,20,.45)'; g.lineWidth=1.2; g.beginPath(); g.moveTo(w*.2,0); g.quadraticCurveTo(w*.3,h*.18,w*.42,h*.14); g.moveTo(w*.8,0); g.quadraticCurveTo(w*.7,h*.18,w*.58,h*.14); g.stroke();
    for(let i=0;i<16;i++){ g.strokeStyle='rgba(0,0,0,.08)'; g.lineWidth=3; const y=h*(.55+Math.random()*.3); g.beginPath(); g.moveTo(Math.random()*w,y); g.lineTo(Math.random()*w,y+6); g.stroke(); } });
  clip('cargo',(w,h)=>{ base(w,h,220); fabric(w,h,.1); folds(w,h,22); for(const x of [.14,.86]){ g.strokeStyle='rgba(0,0,0,.28)'; g.lineWidth=2; g.strokeRect(w*x-14,h*.4,28,34); g.beginPath(); g.moveTo(w*x-14,h*.4+9); g.lineTo(w*x+14,h*.4+9); g.stroke(); } g.fillStyle='rgba(0,0,0,.14)'; for(const x of [.25,.75]) g.fillRect(w*x-1,0,2,h); });
  clip('lungi',(w,h)=>{ base(w,h,240); for(let x=0;x<w;x+=32){ g.fillStyle='rgba(0,0,0,.28)'; g.fillRect(x,0,10,h); g.fillStyle='rgba(255,255,255,.35)'; g.fillRect(x+16,0,3,h); } for(let y=0;y<h;y+=32){ g.fillStyle='rgba(0,0,0,.25)'; g.fillRect(0,y,w,10); g.fillStyle='rgba(255,255,255,.3)'; g.fillRect(0,y+16,w,3); } fabric(w,h,.06); folds(w,h,16); });
  clip('kameez',(w,h)=>{ base(w,h,240); fabric(w,h,.05); folds(w,h,10); own(c=>{ for(let x=8;x<w;x+=22){ const y=h*.9; c.fillStyle='#8e5bbf'; for(let k=0;k<5;k++){ c.beginPath(); c.arc(x+Math.cos(k*1.26)*4,y+Math.sin(k*1.26)*4,3.2,0,7); c.fill(); } c.fillStyle='#f4e6ff'; c.beginPath(); c.arc(x,y,2,0,7); c.fill(); c.fillStyle='#5d9e5a'; c.fillRect(x+6,y+3,6,2); }
      c.fillStyle='#8e5bbf'; c.fillRect(0,h*.975,w,h*.025); c.fillStyle='#b88ad9'; for(let x=20;x<w;x+=40){ c.beginPath(); c.arc(x,h*.1,1.6,0,7); c.fill(); } }); });
  clip('sari',(w,h)=>{ base(w,h,240); fabric(w,h,.05); folds(w,h,16); own(c=>{ c.fillStyle='#d4a537'; c.fillRect(0,h*.86,w,h*.1); c.fillStyle='#8a1c1c'; for(let x=0;x<w;x+=10){ c.beginPath(); c.moveTo(x,h*.86); c.lineTo(x+5,h*.9); c.lineTo(x+10,h*.86); c.fill(); } c.fillStyle='#d4a537'; for(let i=0;i<60;i++){ c.beginPath(); c.arc(Math.random()*w,Math.random()*h*.8,1.5,0,7); c.fill(); } }); });
  clip('panjabi',(w,h)=>{ base(w,h,242); fabric(w,h,.05); folds(w,h,14); g.fillStyle='rgba(0,0,0,.14)'; g.fillRect(w*.5-1,0,2,h*.35); own(c=>{ c.fillStyle='#d9d4c6'; for(let y=10;y<h*.33;y+=14){ c.beginPath(); c.arc(w*.5+3,y,2,0,7); c.fill(); } }); });
  clip('robe',(w,h)=>{ base(w,h,230); fabric(w,h,.06); folds(w,h,24); });
  clip('pajama',(w,h)=>{ base(w,h,244); fabric(w,h,.05); folds(w,h,14); });
  clip('shoe',(w,h)=>{ base(w,h,200); noiseR(w,h,300,.2,80,255,1); g.fillStyle='rgba(0,0,0,.5)'; g.fillRect(0,h*.82,w,h*.18); g.strokeStyle='rgba(255,255,255,.25)'; g.lineWidth=1; for(let y=h*.2;y<h*.6;y+=8){ g.beginPath(); g.moveTo(w*.35,y); g.lineTo(w*.65,y+4); g.stroke(); } });
  clip('sandal',(w,h)=>{ base(w,h,210); noiseR(w,h,200,.2,80,255,1); });
  clip('fotua',(w,h)=>{ base(w,h,236); fabric(w,h,.08); folds(w,h,14); g.fillStyle='rgba(0,0,0,.16)'; g.fillRect(w*.5-1,0,2,h*.4); own(c=>{ c.fillStyle='#e0d7c2'; c.fillRect(w*.5-6,0,12,6); }); pocket(w,h,w*.58,h*.28); });
  clip('hoodie',(w,h)=>{ base(w,h,225); fabric(w,h,.1); folds(w,h,18); g.fillStyle='rgba(0,0,0,.2)'; g.fillRect(w*.3,h*.55,w*.4,h*.25); });
  clip('check',(w,h)=>{ base(w,h,250); for(let x=0;x<w;x+=22){ g.fillStyle='rgba(0,0,0,.32)'; g.fillRect(x,0,11,h); } for(let y=0;y<h;y+=22){ g.fillStyle='rgba(0,0,0,.32)'; g.fillRect(0,y,w,11); }
    fabric(w,h,.05); placket(w,h); pocket(w,h,w*.56,h*.22); sideSeams(w,h); folds(w,h,10); g.fillStyle='rgba(0,0,0,.18)'; g.fillRect(0,0,w,5); });
  clip('floral',(w,h)=>{ base(w,h,244); fabric(w,h,.04); for(let i=0;i<70;i++){ const x=Math.random()*w, y=Math.random()*h, r=Math.random()*6.28; g.save(); g.translate(x,y); g.rotate(r); g.strokeStyle='rgba(40,20,25,.55)'; g.lineWidth=1.3;
      for(let k=-3;k<=3;k++){ g.beginPath(); g.moveTo(0,0); g.quadraticCurveTo(k*3,-6,k*5,-12+Math.abs(k)*2); g.stroke(); } g.restore(); }
    placket(w,h,.02,.98,'#f4f4f4'); sideSeams(w,h); folds(w,h,8); });
  clip('chinos',(w,h)=>{ base(w,h,232); for(let i=0;i<w;i+=3){ g.strokeStyle='rgba(0,0,0,.05)'; g.beginPath(); g.moveTo(i,0); g.lineTo(i+h*.3,h); g.stroke(); } fabric(w,h,.05); folds(w,h,14);
    g.fillStyle='rgba(0,0,0,.14)'; for(const x of [.25,.75]) g.fillRect(w*x-1,0,2,h); g.strokeStyle='rgba(0,0,0,.2)'; g.beginPath(); g.moveTo(w*.18,2); g.lineTo(w*.26,h*.16); g.moveTo(w*.82,2); g.lineTo(w*.74,h*.16); g.stroke();
    for(let i=0;i<8;i++){ g.fillStyle='rgba(0,0,0,.06)'; g.fillRect(0,h*.93+i,w,1); } });
  clip('scarf',(w,h)=>{ own(c=>{ c.fillStyle='#c9962b'; c.fillRect(0,0,w,h); c.strokeStyle='#3b3b6b'; c.lineWidth=2.2; for(let x=-h;x<w+h;x+=16){ c.beginPath(); c.moveTo(x,0); c.lineTo(x+h/2,h/2); c.lineTo(x,h); c.stroke(); c.beginPath(); c.moveTo(x+8,0); c.lineTo(x+8-h/2,h/2); c.lineTo(x+8,h); c.stroke(); }
      c.fillStyle='#7a2f1f'; for(let x=0;x<w;x+=16) for(let y=8;y<h;y+=16){ c.beginPath(); c.arc(x+8,y,2.2,0,7); c.fill(); } c.fillStyle='#3b3b6b'; c.fillRect(0,0,w,4); c.fillRect(0,h-4,w,4); }); });
  clip('knit',(w,h)=>{ base(w,h,225); for(let y=0;y<h;y+=4) for(let x=0;x<w;x+=4){ g.fillStyle=`rgba(0,0,0,${(x/4+y/4)%2?.12:.02})`; g.fillRect(x,y,4,4); } });
  clip('bag',(w,h)=>{ base(w,h,220); fabric(w,h,.12); g.strokeStyle='rgba(0,0,0,.35)'; g.lineWidth=2; g.strokeRect(w*.15,h*.45,w*.7,h*.4); own(c=>{ c.fillStyle='#d9d9d9'; c.fillRect(w*.45,h*.42,w*.1,h*.06); }); });
  clip('kurta',(w,h)=>{ base(w,h,234); fabric(w,h,.1); for(let y=0;y<h;y+=2){ g.fillStyle=`rgba(255,255,255,${Math.random()*.05})`; g.fillRect(0,y,w,1); } folds(w,h,18); g.fillStyle='rgba(0,0,0,.16)'; g.fillRect(w*.5-1,0,2,h*.3);
    own(c=>{ c.fillStyle='#cfc7b5'; for(let y=10;y<h*.28;y+=14){ c.beginPath(); c.arc(w*.5+3,y,2,0,7); c.fill(); } }); sideSeams(w,h); for(let i=0;i<40;i++){ g.fillStyle='rgba(70,50,30,.12)'; g.beginPath(); g.arc(Math.random()*w,h*.6+Math.random()*h*.4,2+Math.random()*5,0,7); g.fill(); } });
  clip('sneaker',(w,h)=>{ base(w,h,245); g.fillStyle='rgba(0,0,0,.12)'; g.fillRect(0,h*.78,w,h*.22); own(c=>{ c.fillStyle='#eeeae2'; c.fillRect(0,h*.84,w,h*.16); }); g.strokeStyle='rgba(0,0,0,.3)'; for(let y=h*.2;y<h*.55;y+=9){ g.beginPath(); g.moveTo(w*.36,y); g.lineTo(w*.64,y+4); g.stroke(); } });
  // combine: alpha 255 = tint by vertex colour, 128 = keep own colour
  const out=document.createElement('canvas'); out.width=AW; out.height=AH; const o=out.getContext('2d');
  const a=g.getImageData(0,0,AW,AH), b=m.getImageData(0,0,AW,AH); for(let i=0;i<a.data.length;i+=4){ a.data[i+3]=b.data[i]>127?128:255; } o.putImageData(a,0,0);
  const t=new T.CanvasTexture(out); t.colorSpace=T.SRGBColorSpace; t.anisotropy=4; t.generateMipmaps=true; t.premultiplyAlpha=false; ATLAS=t; return t; }
// ---------- geometry builder
class GB{ constructor(){ this.p=[]; this.n=[]; this.u=[]; this.c=[]; this.i=[]; this.l=[]; this.pv=[]; this.pv2=[]; this.t=[]; this.w=[]; }
  // add an indexed BufferGeometry: colour, tint flag, limb, uv rect (region key) or null (keep uv in plain), joint weight fn
  add(geo,{col='#ffffff',tint=0,limb=0,rg='plain',uvFn=null,wFn=null,cloth=null,headPart=false}={}){ const g=geo.index?geo:geo; const P=g.attributes.position, N=g.attributes.normal, U=g.attributes.uv, base=this.p.length/3, C=new T.Color(col);
    const [rx,ry,rw,rh]=RG[rg]; const pv=PIV[limb]||[0,0,0], p2=PIV2[limb]||[0,0,0];
    for(let k=0;k<P.count;k++){ const x=P.getX(k), y=P.getY(k), z=P.getZ(k); this.p.push(x,y,z); this.n.push(N.getX(k),N.getY(k),N.getZ(k));
      let uu=U?U.getX(k):.5, vv=U?U.getY(k):.5; if(uvFn){ const r=uvFn(x,y,z,uu,vv); uu=r[0]; vv=r[1]; }
      this.u.push((rx+Math.min(.995,Math.max(.005,uu))*rw)/AW, 1-(ry+(1-Math.min(.995,Math.max(.005,vv)))*rh)/AH);
      this.c.push(C.r,C.g,C.b); this.l.push(limb); this.pv.push(...pv); this.pv2.push(...p2); this.t.push(tint); const w=headPart?[2,0]:cloth?[0,Math.max(.001,Math.min(1,cloth(x,y,z,U?U.getX(k):.5,U?U.getY(k):.5)))]:wFn?wFn(x,y,z):(limb?[1,1]:[0,0]); this.w.push(w[0],w[1]); }
    const I=g.index; if(I) for(let k=0;k<I.count;k++) this.i.push(base+I.getX(k)); else for(let k=0;k<P.count;k++) this.i.push(base+k); }
  geo(){ const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(this.p,3)); g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3)); g.setAttribute('uv',new T.Float32BufferAttribute(this.u,2));
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3)); g.setAttribute('aLimb',new T.Float32BufferAttribute(this.l,1)); g.setAttribute('aPivot',new T.Float32BufferAttribute(this.pv,3)); g.setAttribute('aPivot2',new T.Float32BufferAttribute(this.pv2,3));
    g.setAttribute('aTint',new T.Float32BufferAttribute(this.t,1)); g.setAttribute('aW',new T.Float32BufferAttribute(this.w,2)); g.setIndex(this.p.length/3>65535?new T.Uint32BufferAttribute(this.i,1):new T.Uint16BufferAttribute(this.i,1)); g.computeBoundingSphere(); return g; } }
// loft: horizontal ellipse rings along y → tube (u=.5 is the front, +z). rings: [y, rx, rz, cx=0, cz=0]
const LQ=typeof IS_TOUCH!=='undefined'&&IS_TOUCH?.7:1;   // phones: fewer segments around each body part
function loft(rings,seg=16,{capTop=false,capBot=false,flip=false}={}){ seg=Math.max(8,Math.round(seg*LQ)); const P=[], U=[], I=[], y0=rings[0][0], y1=rings[rings.length-1][0];
  rings.forEach(([y,rx,rz,cx=0,cz=0],r)=>{ for(let k=0;k<=seg;k++){ const u=k/seg, a=(u-.5)*Math.PI*2; P.push(cx+rx*Math.sin(a),y,cz+rz*Math.cos(a)); U.push(u,(y-y0)/((y1-y0)||1)); } });
  const W=seg+1; for(let r=0;r+1<rings.length;r++) for(let k=0;k<seg;k++){ const a=r*W+k, b=a+1, c=a+W, d=c+1; const up=rings[r+1][0]>rings[r][0]; if(up!==flip) I.push(a,b,c,b,d,c); else I.push(a,c,b,b,c,d); }
  const addCap=(r,top)=>{ const [y,,,cx=0,cz=0]=rings[r]; const ci=P.length/3; P.push(cx,y,cz); U.push(.5,top?1:0); for(let k=0;k<seg;k++){ const a=r*W+k; if(top) I.push(ci,a,a+1); else I.push(ci,a+1,a); } };
  if(capTop) addCap(rings.length-1,true); if(capBot) addCap(0,false);
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(P,3)); g.setAttribute('uv',new T.Float32BufferAttribute(U,2)); g.setIndex(I); g.computeVertexNormals(); return g; }
const sm=(a,b,x)=>{ const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); };
// joint weights: [elbow/knee bend weight, shoulder/hip swing weight]
const wArm=(x,y)=>[sm(1.165,1.075,y),sm(1.47,1.36,y)];
const wLeg=(x,y)=>[sm(.53,.43,y),sm(.99,.84,y)];
// ---------- parts
// head shape on the unit sphere → metres (shared by the face, hair and beard so they hug each other)
const HC=1.565;
function hd(x,y,z,female,sc=1){
  if(y<-.2){ const t=(-y-.2)/.8; x*=1-.26*t*t-.08*t; if(z>0) z=z*(1-.1*t)+.05*t; }                  // jaw and chin
  if(z>0){ z*=.9;
    z+=.14*Math.exp(-((x/.12)**2+((y+.22)/.15)**2));                                            // nose
    z-=.05*Math.exp(-(((Math.abs(x)-.34)/.15)**2+((y+.02)/.1)**2));                              // eye sockets
    z+=.045*Math.exp(-((x/.4)**2+((y-.16)/.09)**2));                                             // brow
    z+=.035*Math.exp(-((x/.16)**2+((y+.52)/.08)**2));                                            // lips
    z+=.03*Math.exp(-(((Math.abs(x)-.45)/.18)**2+((y+.2)/.15)**2)); }                             // cheekbones
  x*=.93; const W=female?.09:.095, H=female?.115:.118, D=female?.1:.104;
  return [x*W*sc, y*H*sc+HC, z*D*sc]; }
function shape(g,female,sc){ const P=g.attributes.position; for(let k=0;k<P.count;k++){ const r=hd(P.getX(k),P.getY(k),P.getZ(k),female,sc); P.setXYZ(k,r[0],r[1],r[2]); } g.computeVertexNormals(); return g; }
function lift(g,k=.35){ const P=g.attributes.position, N=g.attributes.normal, v=new T.Vector3(); for(let i=0;i<P.count;i++){ if(P.getZ(i)<=0) continue; v.set(N.getX(i),N.getY(i),N.getZ(i)); const t=Math.max(0,Math.min(1,(HC+.02-P.getY(i))/.1)); v.y+=k*t; v.z+=.15*t; v.normalize(); N.setXYZ(i,v.x,v.y,v.z); } return g; }
function head(B,skin,fi,o,female){ const W=female?.09:.095, H=female?.115:.118;
  RG['face'+fi]=[fi*128,64,128,128];
  B.add(lift(shape(new T.SphereGeometry(1,LQ<1?22:28,LQ<1?17:22),female,1)),{col:skin,rg:'face'+fi,headPart:true,uvFn:(x,y,z)=>[.5+x/W*.5,.5+(y-HC)/H*.5]});
  const ear=new T.SphereGeometry(1,8,6); for(const s of [1,-1]){ const e=ear.clone(); e.scale(.014,.03,.021); e.rotateY(s*.35); e.translate(s*.087,1.555,-.008); B.add(e,{col:skin,rg:'skin',headPart:true}); }
  B.add(loft([[1.40,.05,.052],[1.47,.046,.048],[1.51,.048,.05]],12),{col:skin,rg:'skin'}); }
function faceIndex(kind,o){ if(['salwar','sari','burqa','rider'].includes(kind)) return o.bindi?5:4; if(kind==='elder') return 6; if(kind==='office'&&o.glasses!==false) return 3; if(o.beard) return 7; if(o.mustache) return 1; return o.stubble?2:0; }
function hair(B,kind,o,female){ const hc=o.hair||(kind==='elder'?'#d4d4d4':'#141110');
  if(kind==='burqa') return;
  const cap=new T.SphereGeometry(1,24,12,0,Math.PI*2,0,female?Math.PI*.64:Math.PI*.53); cap.rotateX(female?-.66:-.55-Math.random()*.12);
  B.add(shape(cap,female,female?1.07:1.04+Math.random()*.045),{col:hc,rg:'hair',headPart:true});
  if(female){ // centre-parted hair falling behind the ears, and a long braid over one shoulder (like the reference)
    B.add(loft([[1.62,.092,.09,0,-.025],[1.55,.098,.094,0,-.03],[1.47,.08,.07,0,-.05],[1.43,.05,.04,0,-.06]],14),{col:hc,rg:'hair'});
    if(kind!=='rider'){ const s=o.braidSide??-1, path=new T.CatmullRomCurve3([new T.Vector3(s*.07,1.5,-.06),new T.Vector3(s*.11,1.42,.02),new T.Vector3(s*.12,1.34,.1),new T.Vector3(s*.11,1.15,.13),new T.Vector3(s*.1,.98,.125)]);
      for(let k=0;k<13;k++){ const q=path.getPointAt(k/12), b=new T.SphereGeometry(1,8,6); b.scale(.03-k*.0011,.034,.027-k*.0006); b.translate(q.x,q.y,q.z); B.add(b,{col:hc,rg:'hair'}); }
      const tie=new T.SphereGeometry(1,6,4); tie.scale(.018,.02,.018); const q=path.getPointAt(1); tie.translate(q.x,q.y-.03,q.z); B.add(tie,{col:'#c0392b'}); }
    else { const b=new T.SphereGeometry(1,10,8); b.scale(.05,.07,.045); b.translate(0,1.53,-.12); B.add(b,{col:hc,rg:'hair'}); } }
  if(o.beard){ const bd=new T.SphereGeometry(1,20,8,0,Math.PI*2,0,Math.PI*.27); bd.rotateX(2.74); B.add(lift(shape(bd,false,1.03)),{col:o.beardCol||hc,rg:'beard',headPart:true}); } }
function torso(B,kind,female,col,tint,rg,bottom){ const y0=bottom;
  const R=female?[[y0,.165,.118],[.95,.15,.112],[1.05,.13,.1],[1.15,.14,.108],[1.24,.16,.13],[1.31,.165,.122],[1.38,.19,.108],[1.42,.16,.088],[1.45,.1,.068],[1.465,.056,.053]]
                :[[y0,.165,.118],[.95,.158,.115],[1.05,.152,.11],[1.15,.165,.117],[1.25,.188,.126],[1.33,.205,.124],[1.39,.212,.112],[1.43,.175,.092],[1.455,.11,.07],[1.475,.058,.055]];
  B.add(loft(R,18,{capTop:true}),{col,tint,rg,uvFn:(x,y,z,u,v)=>[u,Math.min(.97,(y-y0)/(1.47-y0))]}); }
function arms(B,o,{sleeve,slCol,slTint,slRg,skin,umb}){ for(const s of [1,-1]){ const limb=s>0?5:6, x=.205*s, G=new GB();
    const skinR=[[.83,.03,.032,x],[.9,.037,.04,x],[1.0,.045,.047,x],[1.08,.042,.044,x],[1.12,.043,.045,x],[1.2,.05,.052,x],[1.3,.056,.059,x],[1.37,.058,.062,x*.97],[1.42,.046,.052,x*.86]];
    G.add(loft(skinR,10,{capTop:true}),{col:skin,rg:'skin',limb,wFn:wArm});
    const end=sleeve==='long'?.855:sleeve==='rolled'?1.07:sleeve==='short'?1.24:null;
    if(end!=null){ const S=skinR.filter(r=>r[0]>=end-.001).map(([y,rx,rz,cx])=>[y,rx*1.18+.004,rz*1.18+.004,cx]); S.unshift([end,S[0][1]*.98,S[0][2]*.98,x]);
      G.add(loft(S,10,{capTop:true}),{col:slCol,tint:slTint,limb,rg:slRg,wFn:wArm,uvFn:(X,Y,Z,u,v)=>[.1+u*.15,.2+v*.6]});
      if(sleeve==='rolled'){ const c=loft([[end-.005,.058,.06,x],[end+.04,.06,.062,x]],10); G.add(c,{col:slCol,tint:slTint,limb,rg:slRg,wFn:wArm,uvFn:(X,Y,Z,u,v)=>[u*.2,.02]}); } }
    const hand=new T.SphereGeometry(1,10,8); hand.scale(.028,.062,.045); hand.translate(x*.99,.775,.005); G.add(hand,{col:skin,rg:'skin',limb,wFn:()=>[1,1]});
    const th=new T.SphereGeometry(1,6,5); th.scale(.012,.028,.012); th.translate(x*.99-s*.0,.8,.045); G.add(th,{col:skin,rg:'skin',limb,wFn:()=>[1,1]});
    const g=G.geo();
    if(umb&&s>0){ // right arm holds the umbrella: bake a bent pose and keep it still
      const P=g.attributes.position, W=g.attributes.aW, sh=new T.Vector3(...PIV[5]), el=new T.Vector3(...PIV2[5]), v=new T.Vector3();
      for(let k=0;k<P.count;k++){ v.set(P.getX(k),P.getY(k),P.getZ(k)); const we=W.getX(k), ws=W.getY(k);
        v.sub(el).applyAxisAngle(new T.Vector3(1,0,0),-1.05*we).add(el); v.sub(sh).applyAxisAngle(new T.Vector3(1,0,0),-.35*ws).add(sh); P.setXYZ(k,v.x,v.y,v.z); g.attributes.aLimb.setX(k,0); }
      g.computeVertexNormals();
      const hand=new T.Vector3(.205,.78,0); hand.sub(el).applyAxisAngle(new T.Vector3(1,0,0),-1.05).add(el).sub(sh).applyAxisAngle(new T.Vector3(1,0,0),-.35).add(sh);
      const pole=new T.CylinderGeometry(.012,.012,1,6); const top=new T.Vector3(.06,2.12,.05), d=top.clone().sub(hand), L=d.length(); pole.translate(0,.5,0); pole.scale(1,L,1);
      pole.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize())); pole.translate(hand.x,hand.y,hand.z); mergeInto(B,g); B.add(pole,{col:'#222'});
      const can=new T.ConeGeometry(.62,.26,10,1,true); can.translate(.06,2.2,.05); B.add(can,{col:umb}); const can2=new T.ConeGeometry(.62,.26,10,1,true); can2.rotateX(Math.PI); can2.translate(.06,2.2,.05); B.add(can2,{col:'#333'});
      continue; }
    mergeInto(B,g); } }
function mergeInto(B,g){ const base=B.p.length/3, A=g.attributes; const push=(arr,att,n)=>{ for(let k=0;k<att.count;k++) for(let j=0;j<n;j++) arr.push(att.array[k*n+j]); };
  push(B.p,A.position,3); push(B.n,A.normal,3); push(B.u,A.uv,2); push(B.c,A.color,3); push(B.l,A.aLimb,1); push(B.pv,A.aPivot,3); push(B.pv2,A.aPivot2,3); push(B.t,A.aTint,1); push(B.w,A.aW,2);
  for(let k=0;k<g.index.count;k++) B.i.push(base+g.index.getX(k)); }
function legs(B,{skin,pant,pantTint,pantRg,shoe,shoeKind,pantEnd=.085,bare=false}){ for(const s of [1,-1]){ const limb=s>0?7:8, x=.09*s;
    const R=[[.07,.036,.04,x],[.13,.04,.044,x],[.25,.05,.054,x],[.38,.058,.062,x],[.48,.052,.056,x],[.56,.062,.066,x],[.7,.074,.078,x],[.84,.086,.09,x*1.05],[.95,.094,.094,x*1.08]];
    if(!pant||pantEnd>.5) B.add(loft(R,10),{col:skin,rg:'skin',limb,wFn:wLeg});
    if(pant){ const S=R.filter(r=>r[0]>=pantEnd-.001).map(([y,rx,rz,cx])=>[y,rx*1.22+.008,rz*1.22+.008,cx]); if(S[0][0]>pantEnd) S.unshift([pantEnd,S[0][1],S[0][2],x]);
      B.add(loft(S,12),{col:pant,tint:pantTint,limb,rg:pantRg,wFn:wLeg,uvFn:(X,Y,Z,u,v)=>[(s>0?.5:0)+u*.5,v]}); }
    if(shoeKind==='sandal'||bare){ const f=new T.SphereGeometry(1,10,6); f.scale(.042,.026,.11); f.translate(x,.035,.045); B.add(f,{col:skin,rg:'skin',limb,wFn:()=>[1,1]});
      if(!bare){ const so=new T.BoxGeometry(.09,.016,.24); so.translate(x,.008,.045); B.add(so,{col:shoe||'#6d4c33',rg:'sandal',limb,wFn:()=>[1,1]}); const st=new T.BoxGeometry(.092,.02,.03); st.translate(x,.04,.08); B.add(st,{col:shoe||'#6d4c33',rg:'sandal',limb,wFn:()=>[1,1]}); } }
    else { const sh=loft([[0,.05,.13,x,.045],[.045,.052,.125,x,.04],[.085,.045,.09,x,.0]],12,{capTop:true}); B.add(sh,{col:shoe||(shoeKind==='sneaker'?'#f2f2f2':'#3a2a20'),rg:shoeKind==='sneaker'?'sneaker':'shoe',limb,wFn:()=>[1,1]}); } } }
function skirt(B,{y0,y1,r0,r1,col,tint,rg,rz=.9,seg=20,front=0}){ const R=[]; const n=6; for(let k=0;k<=n;k++){ const t=k/n, y=y1+(y0-y1)*t, r=r1+(r0-r1)*Math.pow(t,.8); R.push([y,r,r*rz,0,front*t]); }
  B.add(loft(R,seg),{col,tint,rg,uvFn:(x,y,z,u,v)=>[u,v],cloth:(x,y)=>Math.pow(Math.max(0,(y0-y)/(y0-y1)),1.2)}); }
// ---------- the people
const SKIN=['#9a6446','#a8714c','#8d5a3b','#b57e58','#7f4e33','#c08a62','#a06c4c','#87553a'];
function build(kind,o={}){ const B=new GB(); atlas();
  const female=['salwar','sari','burqa','rider'].includes(kind), skin=o.skin||pick(SKIN), shirtFixed=o.shirt, sCol=shirtFixed||'#ffffff', sT=shirtFixed?0:1;
  const low=o.low||pick(['#2b2f3a','#3b3b3b','#4a3b2a','#2d4f8c','#3e4a3a']);
  const fi=faceIndex(kind,o); head(B,skin,fi,o,female);
  // remap the face uv to the chosen face tile
  { const k0=B.u.length-2*(0); }
  hair(B,kind,o,female);
  let topRg='shirt', sleeve='short', tuck=false, pantRg='jeans', pant=low, pantTint=0, shoeKind='shoe', bottom=.84, skirtOpt=null, tunic=null;
  switch(kind){
    case 'pants': { const v=o.look??(Math.random()*5|0);
      if(v===0){ topRg='denim'; sleeve='rolled'; tuck=true; pantRg='cargo'; }
      else if(v===1){ topRg='tee'; sleeve='short'; pantRg='jeans'; pant=o.low||pick(['#3b5a8a','#2b3f66','#46608f']); }
      else if(v===2){ topRg='check'; sleeve=Math.random()<.5?'rolled':'long'; tuck=Math.random()<.5; pantRg='chinos'; pant=o.low||pick(['#b39b74','#8d7b5a','#5d5348','#3f4a5a']); }
      else if(v===3){ topRg='floral'; sleeve='long'; pantRg='chinos'; pant=o.low||pick(['#4a4a4a','#5d5348','#2b2f3a']); }
      else { topRg='shirt'; sleeve=Math.random()<.5?'rolled':'short'; pantRg='jeans'; } break; }
    case 'student': topRg=Math.random()<.55?'tee':'check'; sleeve=topRg==='tee'?'short':'rolled'; pantRg='jeans'; pant=o.low||pick(['#3b5a8a','#2b3f66','#1d1d22']); shoeKind='sneaker'; break;
    case 'worker': topRg='kurta'; sleeve='rolled'; pantRg='cargo'; pant=o.low||pick(['#8a6e4b','#6b5a45','#4a4238']); shoeKind='sandal'; tunic={rg:'kurta',len:.36}; break;
    case 'office': topRg='office'; sleeve='long'; tuck=true; pantRg='cargo'; pant=o.low||pick(['#55585e','#3a3d44','#2b2f3a']); break;
    case 'sergeant': topRg='shirt'; sleeve='long'; tuck=true; pantRg='cargo'; pant=o.low||'#1f2c46'; break;
    case 'snatcher': topRg='hoodie'; sleeve='long'; pantRg='jeans'; pant='#1d1d22'; break;
    case 'lungi': case 'puller': case 'player': case 'vendor': topRg=kind==='vendor'?'fotua':'shirt'; sleeve=kind==='puller'?'short':kind==='vendor'?'rolled':'short'; pant=null; shoeKind='sandal'; skirtOpt='lungi'; break;
    case 'panjabi': case 'elder': topRg='panjabi'; sleeve=Math.random()<.35?'rolled':'long'; pantRg='pajama'; pant=o.low&&kind==='panjabi'&&Math.random()<.4?o.low:'#f4f2ec'; shoeKind='sandal'; tunic={rg:'panjabi',len:kind==='elder'?.5:.42+Math.random()*.1}; break;
    case 'salwar': topRg='kameez'; sleeve='three'; pantRg='pajama'; pant=o.low||pick(['#f2f2f2','#efe9dc','#e6e6ee']); shoeKind='sandal'; tunic={rg:'kameez',len:.42}; break;
    case 'sari': topRg='tee'; sleeve='short'; pant=null; shoeKind='sandal'; skirtOpt='sari'; break;
    case 'burqa': topRg='robe'; sleeve='long'; pant=null; shoeKind='shoe'; skirtOpt='burqa'; break;
    case 'rider': topRg='hoodie'; sleeve='long'; pantRg='jeans'; pant=o.low||'#263238'; break;
  }
  if(sleeve==='three') sleeve='rolled';
  const top=kind==='sari'?(o.blouse||pick(['#7d1f3a','#1f3a7d','#3a7d1f','#b8860b'])):sCol, topT=kind==='sari'?0:sT;
  torso(B,kind,female,top,topT,topRg,tuck?.92:bottom);
  arms(B,o,{sleeve,slCol:top,slTint:topT,slRg:topRg==='kameez'?'kameez':topRg,skin,umb:o.umbrella});
  legs(B,{skin,pant,pantTint,pantRg,shoe:o.shoe,shoeKind,bare:kind==='puller'&&!o.shoe&&Math.random()<.4});
  if(tuck||kind==='sergeant'){ const belt=loft([[.93,.168,.122],[.965,.17,.124]],18); B.add(belt,{col:'#3b2618',rg:'plain'}); const bk=new T.BoxGeometry(.045,.03,.01); bk.translate(0,.947,.126); B.add(bk,{col:'#bdbdbd'}); }
  if(pant&&!tunic){ const hip=loft([[.84,.17,.122],[.92,.168,.121],[.97,.165,.12]],18); B.add(hip,{col:pant,tint:pantTint,rg:pantRg,uvFn:(x,y,z,u,v)=>[u,.98]}); }
  if(skirtOpt==='lungi'){ const [c1]=o.lungi||pick(LUNGI); skirt(B,{y0:.97,y1:kind==='puller'?.34:.1,r0:.175,r1:kind==='puller'?.2:.215,col:c1,tint:0,rg:'lungi'}); const kn=new T.BoxGeometry(.09,.06,.04); kn.translate(0,.93,.172); B.add(kn,{col:c1,rg:'lungi'}); }
  if(skirtOpt==='sari'){ const c=sCol; skirt(B,{y0:1.0,y1:.03,r0:.17,r1:.25,col:c,tint:sT,rg:'sari'}); // pallu: a draped band from the left shoulder across the front
    const pal=ribbon([[-.16,1.43,.02],[-.05,1.33,.125],[.08,1.15,.142],[.17,.98,.135]],.2); B.add(pal,{col:c,tint:sT,rg:'sari',cloth:(x,y)=>.15+.5*Math.max(0,(1.3-y)/.32)}); }
  if(skirtOpt==='burqa'){ const c=o.robe||'#ffffff'; skirt(B,{y0:1.42,y1:.04,r0:.19,r1:.29,col:c,tint:1,rg:'robe',rz:.82});
    const hj=new T.SphereGeometry(1,16,12,Math.PI/2+.85,Math.PI*2-1.7,0,Math.PI*.8); hj.scale(.118,.135,.122); hj.rotateX(-.1); hj.translate(0,1.565,-.012); B.add(hj,{col:c,tint:1,rg:'robe',headPart:true});
    const dr=loft([[1.3,.2,.15],[1.45,.13,.12],[1.52,.11,.11]],16); B.add(dr,{col:c,tint:1,rg:'robe'}); }
  if(tunic){ skirt(B,{y0:.92,y1:.9-tunic.len,r0:.178,r1:.235,col:sCol,tint:sT,rg:tunic.rg}); }
  if(kind==='salwar'){ const or=o.orna||pick(['#b990d9','#ffd23c','#ffffff','#2ecc71','#ff7675','#74b9ff']);
    const d=ribbon([[.16,1.44,-.02],[.08,1.33,.128],[-.06,1.15,.14],[-.17,.97,.125],[-.2,.8,.09]],.13); B.add(d,{col:or,rg:'plain',cloth:(x,y)=>.1+.9*Math.max(0,(1.35-y)/.55)});
    const d2=ribbon([[.17,1.44,-.03],[.18,1.2,-.12],[.19,.92,-.13]],.15); B.add(d2,{col:or,rg:'plain',cloth:(x,y)=>Math.max(0,(1.4-y)/.48)}); }
  // collar
  if(['shirt','denim','office','fotua','check','floral'].includes(topRg)&&kind!=='sari'){ const cl=loft([[1.44,.07,.066],[1.49,.062,.06]],14); B.add(cl,{col:top,tint:topT,rg:topRg,uvFn:(x,y,z,u,v)=>[u,.01]}); }
  if(kind==='office'){ const tie=ribbon([[0,1.455,.075],[0,1.33,.13],[0,1.15,.13]],.055); B.add(tie,{col:'#ffffff',rg:'tie',cloth:(x,y)=>.35*Math.max(0,(1.42-y)/.27)}); const kn=new T.BoxGeometry(.04,.035,.02); kn.translate(0,1.445,.085); B.add(kn,{col:'#5a2a7a',rg:'plain'}); }
  if(kind==='sergeant'){ const v=loft([[.96,.18,.135],[1.15,.18,.132],[1.25,.2,.14],[1.35,.214,.137],[1.41,.2,.12]],18); B.add(v,{col:'#ffffff',rg:'vest',uvFn:(x,y,z,u,v)=>[u,v]});
    const cp=new T.CylinderGeometry(.106,.1,.06,16); cp.translate(0,1.66,-.005); B.add(cp,{col:o.capCol||'#1f2c46',rg:'cap',headPart:true}); const vz=new T.BoxGeometry(.15,.012,.08); vz.translate(0,1.638,.1); B.add(vz,{col:'#111',rg:'plain',headPart:true});
    const tp=new T.CylinderGeometry(.118,.106,.025,16); tp.translate(0,1.7,0); B.add(tp,{col:'#f4f4f4',headPart:true}); }
  if(kind==='puller'||o.gamcha){ const gm=loft([[1.42,.09,.08],[1.47,.085,.075]],14); B.add(gm,{col:'#ffffff',rg:'gamcha'}); const end=ribbon([[.06,1.44,.07],[.08,1.3,.13],[.09,1.12,.135]],.07); B.add(end,{col:'#ffffff',rg:'gamcha',cloth:(x,y)=>Math.max(0,(1.42-y)/.3)}); }
  if(kind==='elder'){ const vest=loft([[.98,.178,.13],[1.2,.18,.13],[1.35,.205,.133],[1.42,.18,.11]],18); B.add(vest,{col:o.vest||'#1f4d3a',rg:'plain'}); const tp=new T.SphereGeometry(1,14,6,0,Math.PI*2,0,Math.PI*.5); tp.scale(.1,.06,.108); tp.translate(0,1.628,-.004); B.add(tp,{col:o.tupi||'#f4f4f4',rg:'cap',headPart:true}); }
  if(o.cap&&(kind==='panjabi'||kind==='elder')&&!o.tupi){ const tp=new T.SphereGeometry(1,20,8,0,Math.PI*2,0,Math.PI*.3); tp.rotateX(-.3); B.add(shape(tp,false,1.07),{col:o.cap,rg:'knit',headPart:true}); }
  else if(o.cap&&kind!=='sergeant'){ const tp=new T.CylinderGeometry(.104,.1,.045,14); tp.translate(0,1.656,-.004); B.add(tp,{col:o.cap,rg:'cap',headPart:true}); if(o.visor){ const vz=new T.BoxGeometry(.13,.012,.08); vz.translate(0,1.64,.11); B.add(vz,{col:o.cap,headPart:true}); } }
  if(o.helmet){ const hm=new T.SphereGeometry(1,16,10,0,Math.PI*2,0,Math.PI*.6); hm.scale(.13,.13,.138); hm.translate(0,1.575,0); B.add(hm,{col:o.helmet,headPart:true}); }
  if(kind==='student'||o.backpack){ const bp=loft([[.98,.14,.06,0,-.19],[1.12,.15,.075,0,-.2],[1.3,.145,.07,0,-.19],[1.38,.12,.05,0,-.17]],14,{capTop:true,capBot:true}); B.add(bp,{col:o.bagCol||pick(['#1f3a7d','#222','#7d1f3a','#2e7d32','#555']),rg:'bag'});
    for(const sx of [-.09,.09]) B.add(ribbon([[sx,1.42,-.06],[sx*1.1,1.44,.05],[sx*1.15,1.3,.125],[sx*1.2,1.12,.12]],.035),{col:'#222'}); }
  if(kind==='worker'||o.gamchaNeck){ B.add(loft([[1.4,.1,.09],[1.46,.09,.08]],14),{col:'#ffffff',rg:'gamcha'}); for(const sx of [-.07,.07]) B.add(ribbon([[sx,1.44,.07],[sx*1.2,1.32,.135],[sx*1.3,1.15,.14]],.075),{col:'#ffffff',rg:'gamcha',cloth:(x,y)=>Math.max(0,(1.42-y)/.3)});
    if(Math.random()<.5){ const hh=new T.SphereGeometry(1,18,8,0,Math.PI*2,0,Math.PI*.5); hh.rotateX(-.3); B.add(shape(hh,false,1.1),{col:pick(['#9e9a8f','#d4c9a8','#fbc02d']),rg:'knit',headPart:true}); } }
  if(o.scarf){ B.add(loft([[1.4,.1,.092],[1.47,.088,.08]],14),{col:'#ffffff',rg:'scarf'}); B.add(ribbon([[.07,1.44,.07],[.1,1.3,.14],[.11,1.05,.15]],.09),{col:'#ffffff',rg:'scarf',cloth:(x,y)=>Math.max(0,(1.4-y)/.35)}); }
  if(o.tupi){ const tp=new T.SphereGeometry(1,20,8,0,Math.PI*2,0,Math.PI*.3); tp.rotateX(-.3); B.add(shape(tp,false,1.07),{col:o.tupi,rg:'knit',headPart:true}); }
  if(kind==='player'){ const bag=new T.BoxGeometry(.34,.42,.15); bag.translate(0,1.16,-.19); B.add(bag,{col:'#7a4b2a'}); }
  if(kind==='rider'){ const box=new T.BoxGeometry(.4,.42,.3); box.translate(0,1.17,-.22); B.add(box,{col:'#e91e63'}); }
  if(o.bag){ const bag=new T.BoxGeometry(.06,.24,.2); bag.translate(-.2,.98,0); B.add(bag,{col:o.bag}); }
    return B.geo(); }
// a thin band through points (for sari pallu, dupatta, tie, gamcha end)
function ribbon(pts,w){ const P=[], U=[], I=[]; const V=pts.map(p=>new T.Vector3(...p)); for(let k=0;k<V.length;k++){ const a=V[Math.max(0,k-1)], b=V[Math.min(V.length-1,k+1)], t=b.clone().sub(a).normalize();
    const out=new T.Vector3(V[k].x,0,V[k].z).normalize(); const side=new T.Vector3().crossVectors(t,out).normalize().multiplyScalar(w/2); P.push(V[k].x+side.x,V[k].y+side.y,V[k].z+side.z,V[k].x-side.x,V[k].y-side.y,V[k].z-side.z); U.push(0,1-k/(V.length-1),1,1-k/(V.length-1));
    if(k){ const q=k*2-2; I.push(q,q+2,q+1,q+1,q+2,q+3,q,q+1,q+2,q+1,q+3,q+2); } }
  const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(P,3)); g.setAttribute('uv',new T.Float32BufferAttribute(U,2)); g.setIndex(I); g.computeVertexNormals(); return g; }
// ---------- material: atlas texture, tint flag in alpha, smooth joints (aW)
const U={uTime:{value:0},uWet:{value:0},uWind:{value:new T.Vector2(.3,.1)}};
const MOTION=`
 float hid=float(gl_InstanceID), hr1=fract(sin(hid*78.233+11.7)*43758.5453), hr2=fract(sin(hid*12.9898+4.1)*24634.6345), seed=hr1*6.2831;
 float bH=gl_InstanceID==0?1.0:.94+.11*hr1, bW=gl_InstanceID==0?1.0:.92+.18*hr2;
 float still=1.-smoothstep(.08,.25,am);
 if(aLimb<.5){
  if(aW.x>1.5){ // head: looks around (more when standing), a small nod with each step
   float look=(.12+.5*still)*sin(uTime*.37+seed)*sin(uTime*.13+seed*1.7), nod=.05*still*sin(uTime*.5+seed)+.03*am*cos(ph*2.);
   vec3 q=animP-vec3(0.,1.49,0.); q=rotX(q,nod); float cl=cos(look), sl=sin(look); q.xz=vec2(q.x*cl-q.z*sl,q.x*sl+q.z*cl); animP=q+vec3(0.,1.49,0.);
   animN=rotX(animN,nod); animN.xz=vec2(animN.x*cl-animN.z*sl,animN.x*sl+animN.z*cl); }
  else if(aW.y>0.){ // cloth: the hem follows the legs, sways with the stride, and flutters in the wind
   // skinned to the legs like the legs themselves (knee, then hip), blended left/right, so legs never poke through lungi, sari or tunic — walking or sitting
   float c=aW.y, side=smoothstep(-.07,.07,position.x), hw=1.-smoothstep(.84,.99,position.y), kw=1.-smoothstep(.43,.53,position.y);
   vec3 hl=vec3(.09,.9,0.), hr=vec3(-.09,.9,0.), kl=vec3(.09,.48,0.), kr=vec3(-.09,.48,0.);
   vec3 pl=rotX(position-kl,knL*kw)+kl; pl=rotX(pl-hl,thL*hw)+hl;
   vec3 pr=rotX(position-kr,knR*kw)+kr; pr=rotX(pr-hr,thR*hw)+hr;
   vec3 d=mix(pr,pl,side)-position;
   d.x+=sin(ph)*am*.02*c;
   vec2 wo=(transpose(mat3(instanceMatrix))*vec3(uWind.x,0.,uWind.y)).xz; float wl=length(uWind);
   float fl=sin(uTime*(2.1+hr2)+position.y*7.+position.x*9.)*.6+sin(uTime*5.3+position.y*13.+seed)*.4;
   d.xz+=wo*c*c*(.05+.035*fl);
   d+=c*c*(.004+.012*am+.01*wl)*vec3(sin(uTime*6.7+position.y*21.+seed),0.,cos(uTime*5.9+position.x*17.+seed));
   animP+=d; }
  else { float ch=smoothstep(1.05,1.25,position.y)*(1.-smoothstep(1.38,1.46,position.y)); animP.z*=1.+ch*.02*sin(uTime*1.7+seed); animP.x*=1.+ch*.008*sin(uTime*1.7+seed); }
 }
`;
function upgradeMaterial(mat){ mat.map=atlas(); mat.roughness=.72; const prev=mat.onBeforeCompile;
  mat.onBeforeCompile=sh=>{ prev(sh); Object.assign(sh.uniforms,U);
    sh.vertexShader=sh.vertexShader.replace('attribute float aLimb;','uniform float uTime; uniform vec2 uWind; attribute float aLimb; attribute vec2 aW;')
      .replace(' float up=',MOTION+' float hipW=((aLimb>2.5&&aLimb<4.5)||aLimb>6.5)?1.0:(aLimb<0.5?1.0-smoothstep(0.82,0.98,position.y):0.0);\n float up=')
      .replace('float tw=sin(ph)*am*.14*up;','float tw=sin(ph)*am*.14*(up-.75*hipW);')
      .replace('objectNormal=animN;','objectNormal=normalize(animN/vec3(bW,bH,bW));')
      .replace('transformed=animP;','transformed=animP*vec3(bW,bH,bW);')
      .replace('float bnd=aLimb<5.5?elbL:aLimb<6.5?elbR:aLimb<7.5?knL:knR;','float bnd=(aLimb<5.5?elbL:aLimb<6.5?elbR:aLimb<7.5?knL:knR)*aW.x;')
      .replace("animP=rotX(animP-aPivot,ang)+aPivot; animN=rotX(animN,ang); }","ang*=aW.y; animP=rotX(animP-aPivot,ang)+aPivot; animN=rotX(animN,ang); }");
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uWet;')
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.32,uWet*.75);')
      .replace('#include <map_fragment>','float pTint=1.0;\n#ifdef USE_MAP\n vec4 ptx=texture2D(map,vMapUv); diffuseColor.rgb*=ptx.rgb; pTint=step(.75,ptx.a);\n#endif')
      .replace('#include <color_fragment>','#if defined( USE_COLOR )\n diffuseColor.rgb*=mix(vec3(1.0),vColor.rgb,pTint);\n#endif\n diffuseColor.rgb*=1.-.32*uWet*pTint;'); };
  mat.customProgramCacheKey=()=>'people4'; mat.needsUpdate=true; }
const KNOWN=new Set(['pants','office','sergeant','snatcher','lungi','puller','player','vendor','panjabi','elder','salwar','sari','burqa','rider','student','worker']);
function lineup(x,z,h,kinds){ const out=[]; kinds=kinds||['pants','salwar','puller','sergeant','vendor','office','student','worker','sari','burqa','panjabi','elder'];
  kinds.forEach((k,i)=>{ const im=makeCrowdMesh(build(k,k==='pants'?{look:0}:k==='panjabi'?{beard:true,scarf:true,tupi:'#8d8a80'}:{}),1); const t=new T.Color(k==='pants'?'#3f6ea3':k==='salwar'?'#8fd3cf':k==='office'?'#cfe3f7':k==='burqa'?'#1d2a3a':k==='sari'?'#7b1f2a':k==='worker'?'#4f6f8f':k==='student'?'#7a4cb0':k==='panjabi'?'#6b7a4a':'#e8e0cc');
    im.geometry.attributes.iTint.setXYZ(0,t.r,t.g,t.b); im.geometry.attributes.iTint.needsUpdate=true; const off=(i-(kinds.length-1)/2)*.75;
    const m=new T.Matrix4().compose(new T.Vector3(x+Math.cos(h)*off,.02,z-Math.sin(h)*off),new T.Quaternion().setFromEuler(new T.Euler(0,h,0)),new T.Vector3(1,1,1)); im.setMatrixAt(0,m); im.instanceMatrix.needsUpdate=true;
    im.geometry.attributes.iAnim.setXYZW(0,0,0,0,0); im.geometry.attributes.iAnim.needsUpdate=true; out.push(im); }); return out; }
// walk cadence that keeps the planted foot still: a stance sweeps the foot 2·L·sin(θ) while the body moves that far
const cad=am=>Math.PI/(1.86*Math.sin(.85*Math.max(.12,am)));
let wetV=0;
(function loop(){ const t=performance.now()/1000; U.uTime.value=t; try{ const r=typeof rainLevel!=='undefined'?rainLevel:0; wetV+=(Math.min(1,r*1.3)-wetV)*(r>wetV?.004:.0008); U.uWet.value=wetV;
  const w=.25+r*.9+.15*Math.sin(t*.21); U.uWind.value.set(Math.cos(t*.031)*w,Math.sin(t*.027)*w); }catch(e){} requestAnimationFrame(loop); })();
return {build,upgradeMaterial,KNOWN,atlas,RG,lineup,cad,U};
})();
// the game's people now come from PEOPLE.build (unknown kinds keep the old blocky model, with full joint weights)
{ const oldGeo=animatedPersonGeo;
  animatedPersonGeo=(kind,o={})=>{ if(PEOPLE.KNOWN.has(kind)) return PEOPLE.build(kind,o);
    const g=oldGeo(kind,o); const n=g.attributes.position.count, L=g.attributes.aLimb, w=new Float32Array(n*2); for(let k=0;k<n;k++){ const v=L&&L.getX(k)>.5?1:0; w[k*2]=v; w[k*2+1]=v; } g.setAttribute('aW',new THREE.Float32BufferAttribute(w,2));
    if(!g.attributes.uv) g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(n*2).fill(.01),2)); else { const U=g.attributes.uv; for(let k=0;k<n;k++) U.setXY(k,.01,.995); }
    if(g.attributes.color&&g.attributes.color.itemSize===4){ const C=g.attributes.color, c3=new Float32Array(n*3); for(let k=0;k<n;k++){ c3[k*3]=C.getX(k); c3[k*3+1]=C.getY(k); c3[k*3+2]=C.getZ(k); } g.setAttribute('color',new THREE.Float32BufferAttribute(c3,3)); }
    return g; };
  PEOPLE.upgradeMaterial(pedMat); }
