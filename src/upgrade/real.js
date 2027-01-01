// ================= REAL graphics: HDR-style sky + clouds, image-based light from the live sky, height fog with sun glow,
// normal/roughness maps, water shader, wet roads with rain ripples, contact AO, filmic colour grade, rain particles and
// (ultra) planar reflections, SSAO, god rays, bloom, motion blur. Three styles: basic (original), real (mobile-safe), ultra.
const REALX=(()=>{
const T=THREE, SC=T.ShaderChunk;
const R={mode:'basic',last:performance.now(),time:0,wet:0,lite:false,lowT:0,hemiBase:1,hemiSet:-1,fpsDropNoted:false,nearWater:false,nwT:0};
const ORIG={tm:SC.tonemapping_pars_fragment,fog:SC.fog_fragment,ao:SC.aomap_fragment};

// ---------- colour grade (shared by the tone-mapping chunk and the ultra composite)
const GRADE=`
vec3 realACES( vec3 c ){
	const mat3 I = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 );
	const mat3 O = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 );
	c = I * c; vec3 a = c * ( c + 0.0245786 ) - 0.000090537; vec3 b = c * ( 0.983729 * c + 0.4329510 ) + 0.238081;
	return clamp( O * ( a / b ), 0.0, 1.0 );
}
vec3 realGrade( vec3 c ){
	c = realACES( c );
	float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c = mix( vec3( l ), c, 1.10 );
	c = clamp( c, 0.0, 1.0 ); c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.22 );
	l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
	c += vec3( -0.012, 0.002, 0.016 ) * ( 1.0 - l ) * ( 1.0 - l ) + vec3( 0.020, 0.008, -0.014 ) * l * l;
	return clamp( c, 0.0, 1.0 );
}
`;
const TM_REAL=ORIG.tm.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',GRADE+'\nvec3 CustomToneMapping( vec3 color ) { return realGrade( color * toneMappingExposure / 0.6 ); }');
// fog: keep the game's exp² fog, add ground haze that thins with height and a warm glow towards the sun (lit materials only)
const FOG_REAL=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	vec3 fogC = fogColor;
	#if defined( RE_Direct ) && ( NUM_DIR_LIGHTS > 0 ) && defined( FOG_EXP2 )
	{
		vec3 rvV = - vViewPosition; float rDist = length( rvV ); vec3 rdV = rvV / max( rDist, 0.001 );
		vec3 rdW = rdV * mat3( viewMatrix );
		float rhf = 0.03, rY = rdW.y, re0 = exp( - rhf * max( cameraPosition.y, 0.0 ) );
		float rInt = abs( rY ) > 0.002 ? re0 * ( 1.0 - exp( - rhf * rY * rDist ) ) / ( rhf * rY ) : re0 * rDist;
		fogFactor = max( fogFactor, ( 1.0 - exp( - fogDensity * 1.5 * rInt ) ) * 0.62 );
		float rMu = max( dot( rdV, directionalLights[ 0 ].direction ), 0.0 );
		fogC += directionalLights[ 0 ].color * ( pow( rMu, 5.0 ) * 0.09 + pow( rMu, 40.0 ) * 0.20 );
	}
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
#endif`;
// contact AO: walls, cars and people darken near the ground (cheap, every lit material)
const AO_REAL=ORIG.ao+`
#if defined( RE_Direct )
{
	vec3 rWp = cameraPosition + ( - vViewPosition ) * mat3( viewMatrix );
	vec3 rNw = normal * mat3( viewMatrix );
	float rAo = 1.0 - ( 1.0 - smoothstep( 0.0, 2.6, rWp.y ) ) * 0.5 * ( 1.0 - abs( rNw.y ) );
	reflectedLight.indirectDiffuse *= rAo;
	reflectedLight.indirectSpecular *= mix( 1.0, rAo, 0.5 );
	reflectedLight.directDiffuse *= mix( 1.0, rAo, 0.3 );
}
#endif`;
function applyChunks(on){ SC.tonemapping_pars_fragment=on?TM_REAL:ORIG.tm; SC.fog_fragment=on?FOG_REAL:ORIG.fog; SC.aomap_fragment=on?AO_REAL:ORIG.ao; }

// ---------- noise helpers used by sky / water / wet roads
const NOISE=`
float rh( vec2 p ){ p = fract( p * vec2( 233.34, 851.73 ) ); p += dot( p, p + 23.45 ); return fract( p.x * p.y ); }
float rn( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( rh( i ), rh( i + vec2( 1.0, 0.0 ) ), f.x ), mix( rh( i + vec2( 0.0, 1.0 ) ), rh( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
vec2 rRipple( vec2 p, float t ){
	vec2 c = floor( p ); vec2 f = fract( p ) - 0.5;
	float h = rh( c ); float ph = fract( t * 1.3 + h );
	vec2 o = ( vec2( rh( c + 1.7 ), rh( c + 4.3 ) ) - 0.5 ) * 0.5;
	vec2 dv = f - o; float r = length( dv ); float k = ( r - ph * 0.45 ) / 0.07;
	float a = exp( - k * k ) * ( 1.0 - ph ) * sin( k * 3.14159 );
	return r > 0.0001 ? dv / r * a : vec2( 0.0 );
}
`;

// ---------- sky with clouds (the game's colours drive it, so weather/evening/lightning keep working)
const SKY0=skyMat.fragmentShader;
const SKY1=`uniform vec3 top, bot, sunDir; uniform float sunAmt, uTime, uCloud, uRain, uEve; uniform vec3 uGround; varying vec3 vW;
${NOISE}
float fbm( vec2 p ){ float s = 0.0, a = 0.5; for( int i = 0; i < OCT; i ++ ){ s += a * rn( p ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p + vec2( 3.1, 1.7 ); a *= 0.5; } return s; }
void main(){
	vec3 d = normalize( vW ); float mu = dot( d, sunDir );
	vec3 c = mix( bot, top, pow( clamp( d.y * 1.5 + 0.04, 0.0, 1.0 ), 0.62 ) );
	vec3 sunC = mix( vec3( 1.0, 0.93, 0.82 ), vec3( 1.0, 0.6, 0.3 ), uEve );
	c += sunC * ( pow( max( mu, 0.0 ), 6.0 ) * 0.28 + pow( max( mu, 0.0 ), 60.0 ) * 0.5 ) * sunAmt;
	c += sunC * smoothstep( 0.99955, 0.99975, mu ) * 14.0 * sunAmt;
	if( d.y > -0.05 ){
		float py = max( d.y, 0.0 ) + 0.06; vec2 uv = d.xz / py * 0.55 + uTime * vec2( 0.010, 0.0035 );
		float n = fbm( uv ) + fbm( uv * 2.7 + vec2( uTime * 0.02, 0.0 ) ) * 0.18;
		float cov = mix( 0.66, 0.05, uCloud );
		float dens = smoothstep( cov, cov + mix( 0.26, 0.5, uCloud ), n );
		float ls = fbm( uv + sunDir.xz * 0.06 );
		float lit = clamp( 0.5 + ( n - ls ) * 3.0, 0.0, 1.0 );
		vec3 amb = mix( bot, top, 0.45 ) * 1.05;
		vec3 cc = mix( amb * 0.62, amb * 1.05 + sunC * sunAmt * 0.9, lit );
		cc = mix( cc, amb * 0.5, uRain * 0.6 );
		cc += sunC * pow( max( mu, 0.0 ), 10.0 ) * sunAmt * 0.6 * ( 1.0 - dens * 0.6 );
		c = mix( c, cc, dens * smoothstep( -0.01, 0.16, d.y ) * 0.96 );
	}
	#ifdef ENV
		c = mix( c, uGround, smoothstep( 0.0, -0.12, d.y ) );
	#else
		if( d.y < 0.0 ) c = mix( c, bot * 0.55, smoothstep( 0.0, -0.25, d.y ) );
	#endif
	gl_FragColor = vec4( c, 1.0 );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`;
Object.assign(skyMat.uniforms,{uTime:{value:0},uCloud:{value:0},uRain:{value:0},uEve:{value:0},uGround:{value:new T.Color(0x2a2620)}});
const envSkyMat=new T.ShaderMaterial({uniforms:skyMat.uniforms,vertexShader:skyMat.vertexShader,fragmentShader:SKY1,defines:{OCT:3,ENV:1},side:T.BackSide,depthWrite:false,fog:false});
const envScene=new T.Scene(); envScene.add(new T.Mesh(new T.SphereGeometry(50,32,16),envSkyMat));
let pmrem=null, envRT=null, envT=0, envSig=-99; const ENV0=scene.environment;
function envUpdate(dt){
  envT-=dt; const sig=Math.max(cloudLevel,rainLevel*.9)*3.1+rainLevel*5.3+eve*7.7+(flashT>0?9:0);
  if(envT>0&&Math.abs(sig-envSig)<.09) return;
  envT=IS_TOUCH?10:3.5; envSig=sig; if(!pmrem) pmrem=new T.PMREMGenerator(renderer);
  const rt=pmrem.fromScene(envScene,0,.1,200); const old=envRT; envRT=rt; scene.environment=rt.texture; if(old) old.dispose();
}

// ---------- shared uniforms for water / wet roads
const DUMMY=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1); DUMMY.needsUpdate=true;
const U={uTime:{value:0},uWet:{value:0},uRain:{value:0},uRefl:{value:DUMMY},uReflMat:{value:new T.Matrix4()},uReflOn:{value:0},uReflH:{value:0}};
const UDECL=`uniform float uTime, uWet, uRain, uReflOn, uReflH; uniform sampler2D uRefl; uniform mat4 uReflMat;\n${NOISE}\n`;
const hooked=[];
function hookMat(mat,tag,fn){
  if(!mat||mat.userData.realTag) return; mat.userData.realTag=tag;
  const prev=mat.onBeforeCompile, k0=prev?prev.toString().length+':'+tag:tag;
  mat.onBeforeCompile=function(sh,r){ if(prev) prev.call(this,sh,r); if(R.mode==='basic') return; Object.assign(sh.uniforms,U); sh.fragmentShader=sh.fragmentShader.replace('void main() {',UDECL+'void main() {'); fn(sh); };
  mat.customProgramCacheKey=()=>k0+'|'+(R.mode==='basic'?'B':'R'); hooked.push(mat);
}
const WET={
  map:`#include <map_fragment>
	vec3 rW = cameraPosition + ( - vViewPosition ) * mat3( viewMatrix );
	float rWet = uWet * step( rW.y, 1.2 );
	float rPud = smoothstep( 0.5, 0.74, rn( rW.xz * 0.07 ) * 0.7 + rn( rW.xz * 0.23 + 7.1 ) * 0.3 ) * rWet * PUD;
	diffuseColor.rgb *= mix( 1.0, 0.6, rWet ) * mix( 1.0, 0.72, rPud );`,
  rough:`#include <roughnessmap_fragment>
	roughnessFactor = mix( roughnessFactor, mix( 0.3, 0.04, rPud ), rWet );`,
  normal:`#include <normal_fragment_maps>
	if( rPud > 0.01 ){
		vec3 rUp = normalize( mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ) );
		normal = normalize( mix( normal, rUp, min( 1.0, rPud * 1.3 ) ) );
		if( uRain > 0.01 ){
			vec2 rp = rRipple( rW.xz * 1.7, uTime ) + rRipple( rW.xz * 2.3 + 3.7, uTime * 1.13 + 0.5 );
			vec3 rnW = normalize( vec3( - rp.x * 0.55, 1.0, - rp.y * 0.55 ) );
			normal = normalize( mix( normal, mat3( viewMatrix ) * rnW, min( 1.0, rPud * 1.5 ) * uRain ) );
		}
	}`,
  refl:`if( uReflOn > 0.5 && rWet > 0.01 ){
		vec4 rpc = uReflMat * vec4( rW.x, uReflH, rW.z, 1.0 );
		vec2 ruv = rpc.xy / rpc.w + normal.xy * 0.025;
		vec3 rc = textureLod( uRefl, ruv, roughnessFactor * 6.0 ).rgb;
		float rF = 0.04 + 0.96 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 5.0 );
		outgoingLight = mix( outgoingLight, rc, saturate( rF * 1.4 ) * mix( 0.2, 0.95, rPud / max( rWet, 0.001 ) ) * rWet );
	}
	#include <opaque_fragment>`};
function wetHook(pud){ return sh=>{ sh.fragmentShader=sh.fragmentShader.replace('void main() {','#define PUD '+pud.toFixed(2)+'\nvoid main() {')
  .replace('#include <map_fragment>',WET.map).replace('#include <roughnessmap_fragment>',WET.rough).replace('#include <normal_fragment_maps>',WET.normal).replace('#include <opaque_fragment>',WET.refl); }; }
const WATER={
  normal:`vec3 rW = cameraPosition + ( - vViewPosition ) * mat3( viewMatrix );
	vec2 rq1 = rW.xz * 0.11 + uTime * vec2( 0.021, 0.013 ) * WSPD, rq2 = rW.xz * 0.27 - uTime * vec2( 0.017, 0.029 ) * WSPD;
	vec2 rsl = ( texture2D( normalMap, rq1 ).xy * 2.0 - 1.0 + texture2D( normalMap, rq2 ).xy * 2.0 - 1.0 ) * WAVE;
	if( uRain > 0.01 ) rsl += ( rRipple( rW.xz * 1.8, uTime ) + rRipple( rW.xz * 2.3 + 5.1, uTime * 1.2 + 0.3 ) ) * 0.8 * uRain;
	normal = normalize( mat3( viewMatrix ) * normalize( vec3( rsl.x, 1.0, rsl.y ) ) );`,
  out:`float rF = 0.02 + 0.98 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 5.0 );
	#ifdef FLOOD
		diffuseColor.a = mix( diffuseColor.a * 0.85, min( 1.0, diffuseColor.a + 0.35 ), rF );
	#endif
	if( uReflOn > 0.5 ){
		vec4 rpc = uReflMat * vec4( rW.x, uReflH, rW.z, 1.0 );
		vec3 rc = textureLod( uRefl, rpc.xy / rpc.w + normal.xy * 0.045, 1.0 ).rgb;
		outgoingLight = mix( outgoingLight, rc, saturate( rF * 1.1 + 0.12 ) );
	}
	#include <opaque_fragment>`};
function waterHook(flood){ return sh=>{ sh.fragmentShader=sh.fragmentShader.replace('void main() {',(flood?'#define FLOOD\n#define WSPD 0.6\n#define WAVE 0.10\n':'#define WSPD 1.0\n#define WAVE 0.16\n')+'void main() {')
  .replace('#include <normal_fragment_maps>',WATER.normal).replace('#include <opaque_fragment>',WATER.out); }; }

// ---------- normal + roughness maps made from the game's painted textures (windows recess and catch the sky)
const MAPC=new Map(), mapped=[];
function texMaps(mat,opt){
  const map=mat.map; if(!map||!map.image||!map.image.getContext) return;
  const key=map.uuid+'|'+mat.roughness+'|'+mat.metalness+'|'+opt.glass; let c=MAPC.get(key);
  if(!c){
    const img=map.image, w=img.width, h=img.height; let src; try{ src=img.getContext('2d').getImageData(0,0,w,h).data; }catch(e){ return; }
    const L=new Float32Array(w*h); for(let i=0;i<w*h;i++) L[i]=(src[i*4]*.299+src[i*4+1]*.587+src[i*4+2]*.114)/255;
    const mk=()=>{ const cv=document.createElement('canvas'); cv.width=w; cv.height=h; return cv; };
    const nc=mk(), rc=mk(), nx=nc.getContext('2d'), rx=rc.getContext('2d'), nd=nx.createImageData(w,h), rd=rx.createImageData(w,h), S=opt.str;
    for(let y=0;y<h;y++){ const y0=((y-1+h)%h)*w, y1=y*w, y2=((y+1)%h)*w;
      for(let x=0;x<w;x++){ const x0=(x-1+w)%w, x2=(x+1)%w, i=y1+x;
        const gx=(L[y0+x2]+2*L[y1+x2]+L[y2+x2])-(L[y0+x0]+2*L[y1+x0]+L[y2+x0]);
        const gy=(L[y2+x0]+2*L[y2+x]+L[y2+x2])-(L[y0+x0]+2*L[y0+x]+L[y0+x2]);
        let ax=-gx*S*.25, ay=gy*S*.25, az=1; const l=Math.hypot(ax,ay,az); ax/=l; ay/=l; az/=l;
        nd.data[i*4]=(ax*.5+.5)*255; nd.data[i*4+1]=(ay*.5+.5)*255; nd.data[i*4+2]=(az*.5+.5)*255; nd.data[i*4+3]=255;
        const gl=opt.glass?Math.min(1,Math.max(0,(.27-L[i])/.13)):0;
        const rough=Math.min(1,Math.max(.03,mat.roughness*(1-gl)+.12*gl+(L[i]-.5)*.08)), metal=Math.min(1,mat.metalness*(1-gl)+.5*gl);
        rd.data[i*4]=255; rd.data[i*4+1]=rough*255; rd.data[i*4+2]=metal*255; rd.data[i*4+3]=255; } }
    nx.putImageData(nd,0,0); rx.putImageData(rd,0,0);
    const tx=cv=>{ const t=new T.CanvasTexture(cv); t.wrapS=map.wrapS; t.wrapT=map.wrapT; t.repeat.copy(map.repeat); t.offset.copy(map.offset); t.anisotropy=map.anisotropy; return t; };
    c={n:tx(nc),r:opt.rough?tx(rc):null}; MAPC.set(key,c);
  }
  mapped.push({mat,o:{normalMap:mat.normalMap,normalScale:mat.normalScale.clone(),roughnessMap:mat.roughnessMap,metalnessMap:mat.metalnessMap,roughness:mat.roughness,metalness:mat.metalness},c,ns:opt.ns});
}
function applyMaps(on){
  for(const m of mapped){ const mat=m.mat;
    if(on){ mat.normalMap=m.c.n; mat.normalScale.set(m.ns,m.ns); if(m.c.r){ mat.roughnessMap=m.c.r; mat.metalnessMap=m.c.r; mat.roughness=1; mat.metalness=1; } }
    else Object.assign(mat,{normalMap:m.o.normalMap,roughnessMap:m.o.roughnessMap,metalnessMap:m.o.metalnessMap,roughness:m.o.roughness,metalness:m.o.metalness}), mat.normalScale.copy(m.o.normalScale);
    mat.needsUpdate=true; }
}

// ---------- particles: rain splashes (GPU, no CPU cost) + spray from wheels
const SPL_N=IS_TOUCH?320:1100;
const splash=(()=>{ const g=new T.BufferGeometry(), a=new Float32Array(SPL_N*3);
  for(let i=0;i<SPL_N;i++){ a[i*3]=Math.random(); a[i*3+1]=Math.random(); a[i*3+2]=Math.random(); }
  g.setAttribute('position',new T.BufferAttribute(a,3));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uTime:U.uTime,uCam:{value:new T.Vector3()},uY:{value:0},uCol:{value:new T.Color()},uScale:{value:1}},
    vertexShader:`uniform float uTime, uY, uScale; uniform vec3 uCam; varying float vA; varying float vF;
    void main(){ vec3 s = position; float t = uTime / 0.34 + s.z * 7.0; float k = floor( t ), f = fract( t );
      vec2 h = fract( sin( vec2( k * 12.9898 + s.x * 78.233, k * 39.346 + s.y * 11.135 ) ) * 43758.5453 );
      vec2 off = ( h * 2.0 - 1.0 ) * 22.0; vec3 p = vec3( uCam.x + off.x, uY + 0.02, uCam.z + off.y );
      vA = ( 1.0 - f ) * smoothstep( 0.0, 0.12, f ) * smoothstep( 22.0, 10.0, length( off ) ); vF = f;
      vec4 mv = viewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * mv; gl_PointSize = ( 14.0 + f * 34.0 ) * uScale / max( 1.0, - mv.z ); }`,
    fragmentShader:`uniform vec3 uCol; varying float vA; varying float vF;
    void main(){ vec2 q = gl_PointCoord - 0.5; q.y *= 1.7; float r = length( q );
      float ring = smoothstep( 0.5, 0.36, r ) * smoothstep( 0.18 + vF * 0.18, 0.3 + vF * 0.15, r );
      float drop = smoothstep( 0.1, 0.0, length( q - vec2( 0.0, -0.12 - vF * 0.2 ) ) ) * ( 1.0 - vF );
      float a = ( ring * 0.7 + drop ) * vA; if( a < 0.02 ) discard; gl_FragColor = vec4( uCol, a * 0.75 ); }`});
  const p=new T.Points(g,m); p.frustumCulled=false; p.renderOrder=3; p.visible=false; scene.add(p); return p; })();
const SPR_N=IS_TOUCH?260:700;
const spray=(()=>{ const g=new T.BufferGeometry(); const pos=new Float32Array(SPR_N*3), al=new Float32Array(SPR_N);
  g.setAttribute('position',new T.BufferAttribute(pos,3)); g.setAttribute('alpha',new T.BufferAttribute(al,1));
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uCol:{value:new T.Color()},uScale:{value:1}},
    vertexShader:`attribute float alpha; uniform float uScale; varying float vA; void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mv; gl_PointSize = ( 30.0 + ( 1.0 - alpha ) * 60.0 ) * uScale / max( 1.0, - mv.z ); }`,
    fragmentShader:`uniform vec3 uCol; varying float vA; void main(){ float r = length( gl_PointCoord - 0.5 ); float a = smoothstep( 0.5, 0.0, r ) * vA * 0.42; if( a < 0.01 ) discard; gl_FragColor = vec4( uCol, a ); }`});
  const p=new T.Points(g,m); p.frustumCulled=false; p.renderOrder=3; p.visible=false; scene.add(p);
  p.userData={vel:new Float32Array(SPR_N*3),life:new Float32Array(SPR_N),i:0}; return p; })();
function sprayTick(dt){
  const P=spray.geometry.attributes.position.array, A=spray.geometry.attributes.alpha.array, D=spray.userData, V=D.vel, Lf=D.life;
  const wet=Math.max(R.wet,water.level>.02?1:0), wl=water.level, cx=camera.position.x, cz=camera.position.z;
  if(wet>.15) for(const v of vehicles){ const sp=Math.abs(v.spd||0); if(sp<4||!v.mesh||!v.mesh.visible||Math.abs(v.x-cx)>45||Math.abs(v.z-cz)>45||(v.mesh.position.y>1.5)) continue;
    const n=Math.min(IS_TOUCH?2:4,Math.floor(sp*.18*wet*(1+wl*3)*dt*60)), fx=Math.sin(v.h), fz=Math.cos(v.h), rear=(v.circ?Math.min(...v.circ):-1.2)-(v.cr||.8)*.4, sgn=Math.sign(v.spd||1);
    for(let k=0;k<n;k++){ const i=D.i; D.i=(D.i+1)%SPR_N; const side=(k%2?1:-1)*(v.cr||.8)*.75;
      P[i*3]=v.x+fx*rear+fz*side; P[i*3+1]=wl+.15; P[i*3+2]=v.z+fz*rear-fx*side;
      const b=-sgn*sp*.16; V[i*3]=fx*b+(Math.random()-.5)*1.6+fz*side*.8; V[i*3+1]=1.2+Math.random()*2.2+wl*4; V[i*3+2]=fz*b+(Math.random()-.5)*1.6-fx*side*.8; Lf[i]=.55+Math.random()*.35; } }
  let live=0;
  for(let i=0;i<SPR_N;i++){ if(Lf[i]<=0){ A[i]=0; continue; } live++; Lf[i]-=dt; V[i*3+1]-=9.8*dt; P[i*3]+=V[i*3]*dt; P[i*3+1]=Math.max(wl,P[i*3+1]+V[i*3+1]*dt); P[i*3+2]+=V[i*3+2]*dt; A[i]=Math.max(0,Lf[i]/.9); }
  spray.visible=live>0; if(live){ spray.geometry.attributes.position.needsUpdate=true; spray.geometry.attributes.alpha.needsUpdate=true; }
}

// ---------- ultra: post-processing + planar reflection
const FSQ=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
const fsq=(frag,uniforms,defines)=>new T.ShaderMaterial({vertexShader:FSQ,fragmentShader:frag,uniforms,defines:defines||{},depthTest:false,depthWrite:false,toneMapped:false});
const quad=new T.Mesh(new T.PlaneGeometry(2,2)); quad.frustumCulled=false; const qScene=new T.Scene(); qScene.add(quad); const qCam=new T.Camera();
function pass(mat,rt){ quad.material=mat; renderer.setRenderTarget(rt); renderer.render(qScene,qCam); }
const PP={w:0,h:0}, _sz=new T.Vector2();
const MSAA=IS_TOUCH?0:4;
function mkRT(w,h,o){ return new T.WebGLRenderTarget(Math.max(1,w|0),Math.max(1,h|0),Object.assign({type:T.HalfFloatType,depthBuffer:false},o||{})); }
function ensureRT(){
  renderer.getDrawingBufferSize(_sz); const w=_sz.x, h=_sz.y; if(PP.w===w&&PP.h===h) return; PP.w=w; PP.h=h;
  for(const k of ['scene','ao','ao2','g1','g2','refl','b0','b1','b2','b3','u0','u1','u2']) if(PP[k]) PP[k].dispose();
  const dt=new T.DepthTexture(w,h); dt.type=T.UnsignedIntType;
  PP.scene=mkRT(w,h,{depthBuffer:true,depthTexture:dt,samples:MSAA});
  PP.ao=mkRT(w/2,h/2,{type:T.UnsignedByteType}); PP.ao2=mkRT(w/2,h/2,{type:T.UnsignedByteType});
  PP.g1=mkRT(w/4,h/4,{type:T.UnsignedByteType}); PP.g2=mkRT(w/4,h/4,{type:T.UnsignedByteType});
  PP.refl=mkRT(w/2,h/2,{depthBuffer:true,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  PP.b0=mkRT(w/2,h/2); PP.b1=mkRT(w/4,h/4); PP.b2=mkRT(w/8,h/8); PP.b3=mkRT(w/16,h/16); PP.u0=mkRT(w/2,h/2); PP.u1=mkRT(w/4,h/4); PP.u2=mkRT(w/8,h/8);
}
const M={};
M.ao=fsq(`#include <packing>
uniform sampler2D tDepth; uniform vec2 uRes; uniform mat4 uInvProj; uniform float uP11, uRad; varying vec2 vUv;
vec3 vp( vec2 uv ){ float d = texture2D( tDepth, uv ).x; vec4 c = uInvProj * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); return c.xyz / c.w; }
float hh( vec2 p ){ return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
void main(){
	float d = texture2D( tDepth, vUv ).x; if( d > 0.99999 ){ gl_FragColor = vec4( 1.0 ); return; }
	vec3 p = vp( vUv ); vec2 px = 1.0 / uRes;
	vec3 pr = vp( vUv + vec2( px.x, 0.0 ) ), pl = vp( vUv - vec2( px.x, 0.0 ) ), pu = vp( vUv + vec2( 0.0, px.y ) ), pd = vp( vUv - vec2( 0.0, px.y ) );
	vec3 dx = abs( pr.z - p.z ) < abs( pl.z - p.z ) ? pr - p : p - pl; vec3 dy = abs( pu.z - p.z ) < abs( pd.z - p.z ) ? pu - p : p - pd;
	vec3 n = normalize( cross( dx, dy ) );
	float sr = uRad * uP11 * 0.5 / max( 0.5, - p.z ); sr = min( sr, 0.12 );
	float a0 = hh( vUv * uRes ) * 6.2832, occ = 0.0;
	for( int i = 0; i < 12; i ++ ){
		float fi = ( float( i ) + 0.5 ) / 12.0; float a = a0 + float( i ) * 2.39996;
		vec2 suv = vUv + vec2( cos( a ) * uRes.y / uRes.x, sin( a ) ) * sqrt( fi ) * sr;
		vec3 v = vp( suv ) - p; float l = length( v );
		occ += max( 0.0, dot( v / max( l, 0.001 ), n ) - 0.12 ) * smoothstep( uRad * 1.6, uRad * 0.3, l );
	}
	gl_FragColor = vec4( vec3( clamp( 1.0 - occ / 12.0 * 1.6, 0.0, 1.0 ) ), 1.0 );
}`,{tDepth:{value:null},uRes:{value:new T.Vector2()},uInvProj:{value:new T.Matrix4()},uP11:{value:1},uRad:{value:1.4}});
const BLUR=`#include <packing>
uniform sampler2D tIn, tDepth; uniform vec2 uDir; uniform float uNear, uFar; varying vec2 vUv;
float lz( vec2 uv ){ return - perspectiveDepthToViewZ( texture2D( tDepth, uv ).x, uNear, uFar ); }
void main(){ float z0 = lz( vUv ), s = 0.0, w = 0.0;
	for( int i = -3; i <= 3; i ++ ){ vec2 uv = vUv + uDir * float( i ); float ww = exp( - float( i * i ) * 0.18 ) * exp( - abs( lz( uv ) - z0 ) / ( 0.03 * z0 + 0.05 ) ); s += texture2D( tIn, uv ).r * ww; w += ww; }
	gl_FragColor = vec4( vec3( s / w ), 1.0 ); }`;
M.blurH=fsq(BLUR,{tIn:{value:null},tDepth:{value:null},uDir:{value:new T.Vector2()},uNear:{value:.2},uFar:{value:800}});
M.blurV=fsq(BLUR,{tIn:{value:null},tDepth:{value:null},uDir:{value:new T.Vector2()},uNear:{value:.2},uFar:{value:800}});
M.god1=fsq(`uniform sampler2D tDepth, tColor; uniform vec2 uSun; uniform float uAsp; varying vec2 vUv;
void main(){ float sky = step( 0.99999, texture2D( tDepth, vUv ).x ); vec2 dv = ( vUv - uSun ) * vec2( uAsp, 1.0 ); float g = max( 0.0, 1.0 - length( dv ) * 1.5 );
	float lum = min( dot( texture2D( tColor, vUv ).rgb, vec3( 0.3, 0.59, 0.11 ) ), 4.0 ); gl_FragColor = vec4( sky * g * g * lum * 0.5, 0.0, 0.0, 1.0 ); }`,{tDepth:{value:null},tColor:{value:null},uSun:{value:new T.Vector2()},uAsp:{value:1}});
M.god2=fsq(`uniform sampler2D tIn; uniform vec2 uSun; varying vec2 vUv;
void main(){ vec2 dl = ( vUv - uSun ) / 48.0 * 0.92; vec2 uv = vUv; float dec = 1.0, s = 0.0; for( int i = 0; i < 48; i ++ ){ uv -= dl; s += texture2D( tIn, uv ).r * dec; dec *= 0.962; } gl_FragColor = vec4( s / 48.0 * 1.7, 0.0, 0.0, 1.0 ); }`,{tIn:{value:null},uSun:{value:new T.Vector2()}});
M.pre=fsq(`uniform sampler2D tIn; uniform vec2 uPx; varying vec2 vUv;
void main(){ vec3 c = ( texture2D( tIn, vUv + uPx * vec2( -0.5, -0.5 ) ).rgb + texture2D( tIn, vUv + uPx * vec2( 0.5, -0.5 ) ).rgb + texture2D( tIn, vUv + uPx * vec2( -0.5, 0.5 ) ).rgb + texture2D( tIn, vUv + uPx * vec2( 0.5, 0.5 ) ).rgb ) * 0.25;
	float l = max( c.r, max( c.g, c.b ) ); float k = clamp( ( l - 0.9 ) / 1.2, 0.0, 1.0 ); gl_FragColor = vec4( min( c * k * k, vec3( 20.0 ) ), 1.0 ); }`,{tIn:{value:null},uPx:{value:new T.Vector2()}});
M.down=fsq(`uniform sampler2D tIn; uniform vec2 uPx; varying vec2 vUv;
void main(){ vec3 s = texture2D( tIn, vUv ).rgb * 4.0; s += texture2D( tIn, vUv - uPx ).rgb + texture2D( tIn, vUv + uPx ).rgb + texture2D( tIn, vUv + vec2( uPx.x, -uPx.y ) ).rgb + texture2D( tIn, vUv - vec2( uPx.x, -uPx.y ) ).rgb; gl_FragColor = vec4( s / 8.0, 1.0 ); }`,{tIn:{value:null},uPx:{value:new T.Vector2()}});
M.up=fsq(`uniform sampler2D tIn, tCur; uniform vec2 uPx; varying vec2 vUv;
void main(){ vec3 s = vec3( 0.0 ); vec2 o = uPx;
	s += texture2D( tIn, vUv + vec2( -o.x * 2.0, 0.0 ) ).rgb + texture2D( tIn, vUv + vec2( o.x * 2.0, 0.0 ) ).rgb + texture2D( tIn, vUv + vec2( 0.0, -o.y * 2.0 ) ).rgb + texture2D( tIn, vUv + vec2( 0.0, o.y * 2.0 ) ).rgb;
	s += ( texture2D( tIn, vUv + vec2( -o.x, o.y ) ).rgb + texture2D( tIn, vUv + vec2( o.x, o.y ) ).rgb + texture2D( tIn, vUv + vec2( -o.x, -o.y ) ).rgb + texture2D( tIn, vUv + vec2( o.x, -o.y ) ).rgb ) * 2.0;
	gl_FragColor = vec4( s / 12.0 + texture2D( tCur, vUv ).rgb, 1.0 ); }`,{tIn:{value:null},tCur:{value:null},uPx:{value:new T.Vector2()}});
M.comp=fsq(`#include <packing>
uniform sampler2D tColor, tDepth, tAO, tBloom, tGod; uniform vec2 uRes; uniform float uAO, uBloom, uGod, uMB, uTime, uVig, uGrain, uCA, uSat, uWarm, uExp, uNear, uFar;
uniform vec3 uGodCol; uniform mat4 uInvVP, uPrevVP; varying vec2 vUv;
${GRADE}
float hh( vec2 p ){ return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
void main(){
	vec2 uv = vUv; vec3 c;
	if( uMB > 0.001 ){
		float d = texture2D( tDepth, uv ).x;
		vec4 wp = uInvVP * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ); wp /= wp.w;
		vec4 pp = uPrevVP * wp; vec2 vel = ( uv - ( pp.xy / pp.w * 0.5 + 0.5 ) ) * uMB;
		vel *= smoothstep( 7.0, 20.0, - perspectiveDepthToViewZ( d, uNear, uFar ) ) + step( 0.99999, d );
		float L = length( vel ); if( L > 0.035 ) vel *= 0.035 / L;
		c = vec3( 0.0 ); for( int i = 0; i < 8; i ++ ) c += texture2D( tColor, uv + vel * ( float( i ) / 7.0 - 0.5 ) ).rgb; c /= 8.0;
	} else { vec2 ca = ( uv - 0.5 ) * uCA; c = vec3( texture2D( tColor, uv - ca ).r, texture2D( tColor, uv ).g, texture2D( tColor, uv + ca ).b ); }
	c *= mix( 1.0, texture2D( tAO, uv ).r, uAO );
	c += texture2D( tBloom, uv ).rgb * uBloom + texture2D( tGod, uv ).r * uGodCol * uGod;
	c = realGrade( c * uExp );
	float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); c = mix( vec3( l ), c, uSat ); c *= vec3( 1.0 + uWarm * 0.06, 1.0, 1.0 - uWarm * 0.06 );
	vec2 v = uv - 0.5; c *= 1.0 - dot( v, v ) * uVig;
	c = clamp( c, 0.0, 1.0 ); c = mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
	c += ( hh( uv * uRes + fract( uTime ) * 91.7 ) - 0.5 ) * uGrain;
	gl_FragColor = vec4( c, 1.0 );
}`,{tColor:{value:null},tDepth:{value:null},tAO:{value:null},tBloom:{value:null},tGod:{value:null},uRes:{value:new T.Vector2()},uAO:{value:.85},uBloom:{value:.32},uGod:{value:0},uMB:{value:0},uTime:{value:0},uVig:{value:.55},uGrain:{value:.018},uCA:{value:.0022},uSat:{value:1},uWarm:{value:0},uExp:{value:1.1/.6},uNear:{value:.2},uFar:{value:800},uGodCol:{value:new T.Color()},uInvVP:{value:new T.Matrix4()},uPrevVP:{value:new T.Matrix4()}});
const WHITE=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1); WHITE.needsUpdate=true;
const BLACK=DUMMY;

// planar reflection (mirrored camera with an oblique near plane, as in three's Reflector)
const rv={cam:new T.PerspectiveCamera(),plane:new T.Plane(),n:new T.Vector3(0,1,0),rp:new T.Vector3(),cp:new T.Vector3(),rot:new T.Matrix4(),look:new T.Vector3(),clip:new T.Vector4(),view:new T.Vector3(),tgt:new T.Vector3(),q:new T.Vector4()};
function renderReflection(h){
  const {cam,plane,n,rp,cp,rot,look,clip,view,tgt,q}=rv; rp.set(0,h,0); cp.setFromMatrixPosition(camera.matrixWorld);
  view.subVectors(rp,cp); if(view.dot(n)>0) return false;
  view.reflect(n).negate().add(rp); rot.extractRotation(camera.matrixWorld);
  look.set(0,0,-1).applyMatrix4(rot).add(cp); tgt.subVectors(rp,look).reflect(n).negate().add(rp);
  cam.position.copy(view); cam.up.set(0,1,0).applyMatrix4(rot).reflect(n); cam.lookAt(tgt); cam.far=Math.min(camera.far,420); cam.updateMatrixWorld();
  cam.projectionMatrix.copy(camera.projectionMatrix);
  const tm=U.uReflMat.value; tm.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1); tm.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  plane.setFromNormalAndCoplanarPoint(n,rp).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
  const e=cam.projectionMatrix.elements; q.x=(Math.sign(clip.x)+e[8])/e[0]; q.y=(Math.sign(clip.y)+e[9])/e[5]; q.z=-1; q.w=(1+e[10])/e[14];
  clip.multiplyScalar(2/clip.dot(q)); e[2]=clip.x; e[6]=clip.y; e[10]=clip.z+1-.003; e[14]=clip.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  const vis=[rain.visible,splash.visible,spray.visible,waterMesh.visible,MATS.water&&MATS.water.visible], skyPos=sky.position.clone();
  rain.visible=splash.visible=spray.visible=waterMesh.visible=false; if(MATS.water) MATS.water.visible=false; sky.position.copy(cam.position);
  const au=renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate=false;
  renderer.setRenderTarget(PP.refl); renderer.render(scene,cam);
  renderer.shadowMap.autoUpdate=au; [rain.visible,splash.visible,spray.visible,waterMesh.visible]=vis; if(MATS.water) MATS.water.visible=vis[4]; sky.position.copy(skyPos);
  U.uReflH.value=h; return true;
}
const _vp=new T.Matrix4(), _ivp=new T.Matrix4(), _prev=new T.Matrix4(), _sp=new T.Vector3(); let prevOk=false;
function drawUltra(dt){
  ensureRT(); const w=PP.w, h=PP.h;
  U.uReflOn.value=0; U.uRefl.value=DUMMY;
  const wantR=!R.lite&&(R.wet>.05||water.level>.01||R.nearWater);
  if(wantR){ camera.updateMatrixWorld(); if(renderReflection(water.level>.01?water.level:.01)){ U.uRefl.value=PP.refl.texture; U.uReflOn.value=1; } }
  renderer.setRenderTarget(PP.scene); renderer.render(scene, camera);
  const C=M.comp.uniforms, dtex=PP.scene.depthTexture;
  // ambient occlusion
  if(!R.lite){ const a=M.ao.uniforms; a.tDepth.value=dtex; a.uRes.value.set(w/2,h/2); a.uInvProj.value.copy(camera.projectionMatrixInverse); a.uP11.value=camera.projectionMatrix.elements[5]; pass(M.ao,PP.ao);
    for(const [m,src,dst,dx,dy] of [[M.blurH,PP.ao,PP.ao2,2/w,0],[M.blurV,PP.ao2,PP.ao,0,2/h]]){ const u=m.uniforms; u.tIn.value=src.texture; u.tDepth.value=dtex; u.uDir.value.set(dx,dy); u.uNear.value=camera.near; u.uFar.value=camera.far; pass(m,dst); }
    C.tAO.value=PP.ao.texture; C.uAO.value=.85; } else { C.tAO.value=WHITE; C.uAO.value=0; }
  // god rays
  const sa=skyMat.uniforms.sunAmt.value; _sp.copy(skyMat.uniforms.sunDir.value).multiplyScalar(500).add(camera.position).project(camera);
  const onScr=_sp.z<1&&Math.abs(_sp.x)<1.4&&Math.abs(_sp.y)<1.4, fwd=camera.getWorldDirection(rv.look).dot(skyMat.uniforms.sunDir.value);
  if(sa>.04&&onScr&&fwd>0){ const su=(_sp.x+1)/2, sv=(_sp.y+1)/2; const g=M.god1.uniforms; g.tDepth.value=dtex; g.tColor.value=PP.scene.texture; g.uSun.value.set(su,sv); g.uAsp.value=w/h; pass(M.god1,PP.g1);
    M.god2.uniforms.tIn.value=PP.g1.texture; M.god2.uniforms.uSun.value.set(su,sv); pass(M.god2,PP.g2); C.tGod.value=PP.g2.texture; C.uGod.value=sa*.55*Math.min(1,fwd*2);
    C.uGodCol.value.setRGB(1,.86-eve*.2,.66-eve*.3); } else { C.tGod.value=BLACK; C.uGod.value=0; }
  // bloom (dual filter)
  M.pre.uniforms.tIn.value=PP.scene.texture; M.pre.uniforms.uPx.value.set(1/w,1/h); pass(M.pre,PP.b0);
  for(const [s,d] of [[PP.b0,PP.b1],[PP.b1,PP.b2],[PP.b2,PP.b3]]){ M.down.uniforms.tIn.value=s.texture; M.down.uniforms.uPx.value.set(1/s.width,1/s.height); pass(M.down,d); }
  for(const [lo,cur,d] of [[PP.b3,PP.b2,PP.u2],[PP.u2,PP.b1,PP.u1],[PP.u1,PP.b0,PP.u0]]){ M.up.uniforms.tIn.value=lo.texture; M.up.uniforms.tCur.value=cur.texture; M.up.uniforms.uPx.value.set(1/lo.width,1/lo.height); pass(M.up,d); }
  // composite
  _vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse); _ivp.copy(_vp).invert();
  const spd=player.inVeh?Math.abs(player.inVeh.spd||0):0;
  C.tColor.value=PP.scene.texture; C.tDepth.value=dtex; C.tBloom.value=PP.u0.texture; C.uRes.value.set(w,h); C.uTime.value=R.time;
  C.uMB.value=prevOk&&!settings.reduce?Math.min(1,Math.max(0,(spd-14)/22))*.9:0; C.uInvVP.value.copy(_ivp); C.uPrevVP.value.copy(_prev); C.uNear.value=camera.near; C.uFar.value=camera.far;
  C.uBloom.value=.26+eve*.18; C.uSat.value=1-rainLevel*.12; C.uWarm.value=eve*(1-Math.max(cloudLevel,rainLevel))*1.2-rainLevel*.5; C.uExp.value=renderer.toneMappingExposure/.6;
  renderer.setRenderTarget(null); pass(M.comp,null);
  _prev.copy(_vp); prevOk=true;
}

// ---------- shadows: snap to texels so they don't shimmer while driving
const _lx=new T.Vector3(), _ly=new T.Vector3(), _lz=new T.Vector3(), _off=new T.Vector3();
function snapShadow(){ if(!sun.castShadow) return; const c=sun.shadow.camera, size=(c.right-c.left)/sun.shadow.mapSize.x;
  _lz.subVectors(sun.position,sun.target.position).normalize(); _lx.set(0,1,0).cross(_lz); if(_lx.lengthSq()<1e-6) return; _lx.normalize(); _ly.copy(_lz).cross(_lx);
  const t=sun.target.position, px=t.dot(_lx), py=t.dot(_ly); _off.copy(_lx).multiplyScalar(Math.round(px/size)*size-px).addScaledVector(_ly,Math.round(py/size)*size-py);
  sun.position.add(_off); sun.target.position.add(_off); }
function setShadowRes(n){ if(sun.shadow.mapSize.x===n) return; sun.shadow.mapSize.set(n,n); if(sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map=null; } }

// ---------- per-frame
function tick(){
  const now=performance.now(); let dt=Math.min(.1,(now-R.last)/1000); R.last=now; if(!(dt>0)) dt=.016;
  const live=!(state.started&&state.paused); if(live) R.time+=dt;
  U.uTime.value=R.time; const su=skyMat.uniforms; su.uTime.value=R.time; su.uCloud.value=Math.max(cloudLevel,rainLevel*.9); su.uRain.value=rainLevel; su.uEve.value=eve;
  su.uGround.value.copy(hemi.groundColor).multiplyScalar(.35+.3*(1-eve));
  const wt=Math.max(Math.min(1,rainLevel*1.3),water.level>.01?1:0); R.wet+=(wt-R.wet)*Math.min(1,dt*(wt>R.wet?.6:.02)); U.uWet.value=R.wet; U.uRain.value=rainLevel;
  if(hemi.intensity!==R.hemiSet) R.hemiBase=hemi.intensity; hemi.intensity=R.hemiBase*.8; R.hemiSet=hemi.intensity;
  envUpdate(dt);
  const fc=scene.fog.color; rain.material.color.copy(fc).multiplyScalar(1.3).addScalar(.05); rain.material.opacity=.28+.3*rainLevel;
  const pr=renderer.getPixelRatio()*innerHeight/2;
  splash.visible=rainLevel>.08; if(splash.visible){ const m=splash.material.uniforms; m.uCam.value.copy(camera.position); m.uY.value=water.level; m.uCol.value.copy(fc).multiplyScalar(1.5).addScalar(.1); m.uScale.value=pr/360;
    splash.geometry.setDrawRange(0,Math.floor(SPL_N*Math.min(1,rainLevel*1.1))); }
  spray.material.uniforms.uCol.value.copy(fc).multiplyScalar(1.4).addScalar(.12); spray.material.uniforms.uScale.value=pr/360; if(live) sprayTick(dt);
  if(live&&(R.nwT-=dt)<0){ R.nwT=1; const ci=Math.floor((camera.position.x-ORIGIN)/CELL), cj=Math.floor((camera.position.z-ORIGIN)/CELL); let nw=false;
    for(let a=-1;a<=1&&!nw;a++) for(let b=-1;b<=1;b++){ const c=cellAt(Math.max(0,Math.min(N-1,ci+a)),Math.max(0,Math.min(N-1,cj+b))); if(c==='R'||c==='L'){ nw=true; break; } } R.nearWater=nw; }
  snapShadow();
  // ultra too heavy for this machine? step down once instead of stuttering
  if(R.mode==='ultra'&&state.started&&!state.paused){ if(PERF.fps<26) R.lowT+=dt; else R.lowT=Math.max(0,R.lowT-dt*.5);
    if(R.lowT>8){ R.lowT=0; if(!R.lite){ R.lite=true; } else { set('real',true); toast('⚙️ FPS কম — গ্রাফিক্স "রিয়েল" মোডে নামানো হলো (সেটিংসে বদলানো যায়)',5); } } }
  return dt;
}
function draw(){
  if(window.__camHook) window.__camHook(camera);
  if(R.mode==='basic'){ renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
  const dt=tick();
  if(R.mode==='ultra') drawUltra(dt); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
}
function set(m,session){
  m=['basic','real','ultra'].includes(m)?m:'real'; const was=R.mode; R.mode=m; if(!session) R.lite=false;
  applyChunks(m!=='basic');
  renderer.toneMapping=m==='basic'?T.ACESFilmicToneMapping:T.CustomToneMapping; renderer.toneMappingExposure=m==='basic'?1.1:1.24;
  skyMat.fragmentShader=m==='basic'?SKY0:SKY1; skyMat.defines=m==='basic'?{}:{OCT:IS_TOUCH?4:5}; skyMat.needsUpdate=true;
  applyMaps(m!=='basic'); for(const mat of hooked) mat.needsUpdate=true;
  if(m==='basic'){ scene.environment=ENV0; if(envRT){ envRT.dispose(); envRT=null; } splash.visible=spray.visible=false; if(R.hemiSet>=0) hemi.intensity=R.hemiBase; R.hemiSet=-1;
    rain.material.color.set(0xb4bec8); rain.material.opacity=.5; } else envSig=-99;
  setShadowRes(m==='ultra'?4096:2048); if(m==='ultra'){ sun.shadow.normalBias=.02; } else sun.shadow.normalBias=.03;
  document.body.classList.toggle('gfxreal',m==='real'); prevOk=false;
  if(typeof needRender!=='undefined') needRender=true;
  if(was!==m) scene.traverse(o=>{ if(o.material) (Array.isArray(o.material)?o.material:[o.material]).forEach(x=>{ if(x.isMeshStandardMaterial||x.isMeshLambertMaterial||x.isMeshPhongMaterial) x.needsUpdate=true; }); });
}
function init(){
  const FAC=['apt','balcony','tile','colonial','brick','market','factory','glass'];
  for(const k of FAC) if(MATS[k]) texMaps(MATS[k],{str:2.4,ns:.9,rough:true,glass:true});
  for(const m of facadeMats) if(!FAC.some(k=>MATS[k]===m)) texMaps(m,{str:2.4,ns:.9,rough:true,glass:true});
  if(MATS.slab) texMaps(MATS.slab,{str:1.6,ns:.7,rough:true,glass:false});
  if(MATS.road) texMaps(MATS.road,{str:1.4,ns:.55,rough:false,glass:false});
  for(const k of ['grass','field','forest','sand']) if(MATS[k]) texMaps(MATS[k],{str:1.2,ns:.6,rough:false,glass:false});
  hookMat(MATS.road,'wetroad',wetHook(1)); hookMat(MATS.slab,'wetslab',wetHook(.35));
  hookMat(waterMat,'flood',waterHook(true)); hookMat(MATS.water,'river',waterHook(false));
  set(settings.gfx||'real');
}
applyChunks(((typeof settings!=='undefined')&&settings.gfx)!=='basic');
return {init,draw,set,R,U};
})();
function drawFrame(){ REALX.draw(); }
function realInit(){ REALX.init(); }
function setGfx(m){ REALX.set(m); }
