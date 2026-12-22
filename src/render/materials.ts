import * as THREE from 'three';
import { seeded } from '../core/math';

/**
 * Види поверхонь. Номер лежить в атрибуті вершин aKind, тож один матеріал (і один draw call)
 * малює цеглу, асфальт, сталь і тканину водночас. Візерунок рахує шейдер, файлів текстур немає.
 */
export const K = {
  plain: 0, brick: 1, asphalt: 2, paving: 3, enamel: 4, steel: 5, wood: 6, marble: 7, concrete: 8, cloth: 9,
  glass: 10, gold: 11, rock: 12, rust: 13, tile: 14, rustic: 15, plaster: 16, skin: 17, leather: 18, hair: 19,
  hide: 20, bone: 21, rubber: 22, eye: 23, roof: 24, armor: 25, mail: 26, paint: 27,
} as const;
export type Kind = keyof typeof K;

/** Безшовний шум: R - плями, G - зерно, B - тріщини, A - дрібні плями. */
export const noiseMap = (() => {
  const N = 256, data = new Uint8Array(N * N * 4), r = seeded(41);
  const layer = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, () => r());
    return (x: number, y: number) => {
      const u = (x / N) * cells, v = (y / N) * cells, i = Math.floor(u), j = Math.floor(v);
      let a = u - i, b = v - j;
      a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const at = (p: number, q: number) => g[(q % cells) * cells + (p % cells)];
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const big = [4, 8, 16, 32].map(layer), small = [24, 48, 96].map(layer), ridge = [6, 13, 29].map(layer);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    const f = big[0](x, y) * 0.5 + big[1](x, y) * 0.27 + big[2](x, y) * 0.15 + big[3](x, y) * 0.08;
    const s = small[0](x, y) * 0.5 + small[1](x, y) * 0.3 + small[2](x, y) * 0.2;
    const c = Math.min(...ridge.map((n, i) => Math.abs(n(x, y) - 0.5) * (1.6 + i * 0.9)));
    data[o] = 255 * Math.min(1, Math.max(0, (f - 0.5) * 1.7 + 0.5));
    data[o + 1] = 255 * r();
    data[o + 2] = 255 * Math.min(1, c * 4);
    data[o + 3] = 255 * Math.min(1, Math.max(0, (s - 0.5) * 1.6 + 0.5));
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
})();

const SURF = /* glsl */ `
uniform sampler2D uNoise; uniform float uBump;
flat varying float vKind; varying vec3 vSP; varying vec3 vSN;
float sR, sM, sH;
vec2 sPlane(vec3 p, vec3 a){ return a.y>.62&&a.y>max(a.x,a.z)*.9 ? p.xz : (a.x>a.z ? p.zy : p.xy); }
float sh1(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*4375.85); }
/** Плитка із швом: xy - номер, повертає 0 у шві. w - розмір пікселя. */
float sTile(vec2 uv, vec2 size, float shift, float gap, float w, out vec2 id){
  vec2 q=uv/size; q.x+=mod(floor(q.y),2.)*shift; id=floor(q);
  vec2 f=(.5-abs(fract(q)-.5))*size;
  float d=min(f.x,f.y);
  return mix(smoothstep(gap*.5-w*.5,gap*.5+w*.7+.004,d),.88,smoothstep(.25,.9,w/min(size.x,size.y)*2.));
}
vec3 sSurface(vec3 c0){
  int k=int(vKind+.5);
  vec3 a=abs(normalize(vSN)); vec2 uv=sPlane(vSP,a), dx=sPlane(dFdx(vSP),a), dy=sPlane(dFdy(vSP),a);
  float w=max(length(dx),length(dy));
  vec4 A=textureGrad(uNoise,uv*.043,dx*.043,dy*.043), B=textureGrad(uNoise,uv*.31+.37,dx*.31,dy*.31), C=textureGrad(uNoise,uv*2.3,dx*2.3,dy*2.3);
  vec3 c=c0; vec2 id; float t, grime=mix(1.08,.8,smoothstep(.3,.8,A.r))*mix(1.06,.9,B.a);
  sR=.85; sM=0.; sH=0.;
  bool up=a.y>.8;
  if(k==1){ // цегла
    t=sTile(uv,vec2(.27,.09),.5,.014,w,id);
    float j=sh1(id); c*=mix(.72,1.18,j); c=mix(c,c*vec3(.55,.45,.45),step(.93,j));
    c=mix(vec3(dot(c0,vec3(.33)))*1.05+.05,c,t); c*=grime*mix(.9,1.06,C.a);
    sH=t*.012+C.a*.006; sR=.88;
  } else if(k==2){ // асфальт
    c*=mix(.72,1.2,C.g)*mix(.86,1.1,B.r); float cr=smoothstep(.0,.16,A.b+.10*(B.a-.5)); c*=mix(.38,1.,cr);
    c=mix(c,c*vec3(1.35,1.25,1.12),smoothstep(.62,.75,A.a)*.5);
    sH=C.g*.008*(1.-smoothstep(.01,.05,w))+cr*.012; sR=.92-.1*C.g;
    float pud=up?smoothstep(.56,.66,A.r*.7+B.r*.3):0.;
    c*=mix(1.,.42,pud); sR=mix(sR,.24,pud); sH*=1.-pud;
  } else if(k==3){ // бруківка й гранітні плити
    t=sTile(uv,vec2(.42,.42),.5,.022,w,id); float j=sh1(id);
    c*=mix(.76,1.16,j)*mix(.9,1.08,C.a); c=mix(c*.0+c0*.34,c,t); c*=grime;
    sH=t*.014+C.a*.004+j*.004*t; sR=.8;
    float pud=up?smoothstep(.6,.7,A.r*.75+B.r*.25):0.; c*=mix(1.,.55,pud); sR=mix(sR,.26,pud); sH*=1.-.8*pud;
  } else if(k==4||k==27){ // фарбований метал, місцями облізлий; 27 - майже цілий
    float th=k==27?.085:0.; float ch=smoothstep(.70+th,.74+th,B.r*.65+B.a*.35+(C.a-.5)*.12);
    c*=mix(.86,1.06,B.a); c=mix(c,mix(vec3(.23,.09,.04),vec3(.10,.05,.035),C.a),ch);
    sR=mix(.36+.2*B.a,.92,ch); sM=mix(.25,.1,ch); sH=(1.-ch)*.006+C.a*.002*ch;
  } else if(k==25){ // вороновані лати: чистий метал, ледь потертий
    float d=smoothstep(.45,.9,B.r); c*=mix(1.12,.78,d); sR=mix(.28,.46,d)+.05*A.a; sM=.66;
    float sc=(1.-smoothstep(.0,.035,B.b))*.35; c*=1.+sc; sR+=sc*.3;
  } else if(k==5){ // сталь
    float s=textureGrad(uNoise,uv*vec2(.35,5.),dx*vec2(.35,5.),dy*vec2(.35,5.)).a;
    float dirt=smoothstep(.5,.85,B.r); c*=mix(1.1,.68,dirt)*mix(.93,1.07,s);
    c=mix(c,vec3(.2,.1,.055),smoothstep(.76,.86,B.r*.6+B.a*.4)*.7);
    sR=.36+.1*s+.28*dirt; sM=.78; sH=smoothstep(.0,.1,B.b)*.001;
  } else if(k==6){ // дошки
    vec2 g=a.y>.6?uv.yx:uv.yx; float gr=textureGrad(uNoise,uv.yx*vec2(.22,3.2),dx.yx*vec2(.22,3.2),dy.yx*vec2(.22,3.2)).a;
    float b=fract(uv.x/.19); float seam=mix(smoothstep(0.,.07,min(b,1.-b)),.9,smoothstep(.03,.12,w));
    c*=mix(.62,1.2,gr)*mix(.8,1.1,sh1(vec2(floor(uv.x/.19),3.)))*mix(.45,1.,seam); sH=gr*.006+seam*.008; sR=.82;
  } else if(k==7){ // мармур, полірований граніт
    float v=smoothstep(.0,.2,A.b*.6+B.b*.5); c*=mix(.72,1.05,v)*mix(.92,1.06,C.a);
    c*=mix(1.05,.82,smoothstep(.55,.85,B.r)); sR=.24+.4*smoothstep(.45,.8,B.r); sH=0.;
  } else if(k==8){ // бетон
    c*=grime*mix(.88,1.08,C.a); float pit=smoothstep(.12,.0,C.b)*.5; c*=1.-pit*.5;
    float cr=smoothstep(.0,.1,A.b); c*=mix(.55,1.,cr); sH=C.a*.006-pit*.006+cr*.01; sR=.9;
  } else if(k==9){ // тканина
    vec2 q=uv*150.; float f=1.-smoothstep(.002,.006,w); float wv=(sin(q.x)*sin(q.y)*.5+.5);
    c*=mix(1.,mix(.86,1.06,wv),f)*mix(.86,1.08,B.r); sH=wv*.0006*f+B.r*.012; sR=.95;
  } else if(k==10){ // скло
    float d=smoothstep(.35,.85,B.r); c=mix(c*.55,vec3(.16,.14,.125),d*.5); sR=.08+.5*d; sM=.35;
  } else if(k==11){ // золото й латунь
    float d=smoothstep(.5,.9,B.r); c*=mix(1.12,.6,d); sR=.24+.3*d+.1*C.a; sM=.92; sH=B.a*.0015;
  } else if(k==12){ // скеля
    c*=mix(.7,1.2,B.r)*mix(.85,1.1,C.a); sH=B.r*.05+C.a*.014; sR=.95;
  } else if(k==13){ // іржа
    c*=mix(.5,1.35,B.a)*mix(.8,1.15,C.a); c=mix(c,vec3(.33,.13,.05),smoothstep(.5,.8,B.r)*.6); sM=.35; sR=.8; sH=B.a*.006+C.a*.004;
  } else if(k==14){ // керамічна плитка хрещатицьких фасадів
    t=sTile(uv,vec2(.36,.24),.0,.012,w,id); float j=sh1(id), off=step(.965,j)*(1.-smoothstep(.05,.2,w));
    c*=mix(.88,1.09,j); c=mix(c0*.45,c,t); c=mix(c,vec3(.23,.21,.2)*mix(.7,1.2,C.a),off); c*=grime;
    sR=mix(.42,.95,off); sH=t*.008-off*.012;
  } else if(k==15||k==16){ // тиньк; 15 - рустований
    float peel=smoothstep(.735,.75,A.r*.52+B.r*.36+B.a*.12), rim=smoothstep(.70,.735,A.r*.52+B.r*.36+B.a*.12)*(1.-peel);
    float tr=1.;
    if(k==15){ tr=sTile(uv+vec2(0.,.02),vec2(1.02,.44),.5,.05,w,id); c*=mix(.94,1.04,sh1(id)); }
    float drip=textureGrad(uNoise,uv*vec2(.8,.05),dx*vec2(.8,.05),dy*vec2(.8,.05)).a;
    c*=grime*mix(1.03,.84,smoothstep(.55,.95,drip)*A.r*(up?0.:1.))*mix(.95,1.03,C.a); c*=mix(.6,1.,tr);
    vec2 id2; float bt=sTile(uv,vec2(.27,.09),.5,.014,w,id2);
    vec3 br=vec3(.36,.17,.105)*mix(.7,1.2,sh1(id2))*mix(1.5,1.,bt);
    c=mix(c,br,peel); c*=1.-.25*rim; sR=.93;
    float hc=smoothstep(.0,.05,B.b+.35*A.b); c*=mix(.7,1.,hc);
    sH=mix(tr*.03+C.a*.003,bt*.01-.012,peel)+hc*.004;
  } else if(k==17){ c*=mix(.94,1.05,B.a); sR=.52; sH=C.a*.0006;
  } else if(k==18){ // шкіра (ремені, чоботи)
    c*=mix(.72,1.15,B.a)*mix(.9,1.05,C.a); sR=.5+.25*B.r; sH=C.a*.0025+smoothstep(0.,.2,C.b)*.0015;
  } else if(k==19){ // волосся
    float s=textureGrad(uNoise,uv*vec2(5.5,.4),dx*vec2(5.5,.4),dy*vec2(5.5,.4)).a; c*=mix(.72,1.15,s); sR=.5; sH=s*.003;
  } else if(k==26){ // лускова кольчуга
    vec2 q=uv/vec2(.085,.07); q.x+=mod(floor(q.y),2.)*.5; vec2 f=fract(q); float x=2.*f.x-1., e=.5*(1.-sqrt(max(0.,1.-x*x)));
    float in1=smoothstep(e-.03,e+.1,f.y), far=smoothstep(.02,.06,w);
    c*=mix(mix(.3,mix(1.35,.62,f.y),in1),.85,far)*mix(.85,1.12,sh1(floor(q)))*mix(1.05,.75,B.r); sR=.42; sM=.6; sH=in1*(1.-f.y)*.006;
  } else if(k==20){ // демонська шкура
    float v=smoothstep(.0,.35,C.b), l=smoothstep(.0,.25,B.b); c*=mix(.5,1.12,v)*mix(.7,1.08,l)*mix(.82,1.12,B.r); sR=.42+.3*v; sH=v*.006+l*.006;
  } else if(k==21){ c*=mix(.66,1.08,B.a)*mix(.8,1.05,smoothstep(0.,.2,C.b)); sR=.5; sH=C.a*.002;
  } else if(k==22){ c*=mix(.7,1.3,C.a); sR=.88; sH=C.a*.003;
  } else if(k==23){ sR=.06;
  } else if(k==24){ // бляшаний дах із фальцями
    float b=fract(uv.x/.55); float seam=mix(1.-smoothstep(.02,.06,min(b,1.-b)),0.,smoothstep(.08,.3,w));
    float ru=smoothstep(.5,.72,B.r*.6+A.r*.4); c=mix(c,vec3(.25,.1,.05)*mix(.7,1.2,C.a),ru*.85); c*=mix(1.,1.3,seam);
    sR=mix(.5,.9,ru); sM=.3; sH=seam*.02;
  } else { c*=grime*mix(.95,1.04,C.a); sR=.8; sH=C.a*.0012; }
  sH*=1.-smoothstep(.015,.09,w);
  return c;
}
vec3 sBump(vec3 pos, vec3 N, float f){
  vec3 sx=dFdx(pos), sy=dFdy(pos); vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1)*f;
  vec2 dh=clamp(vec2(dFdx(sH),dFdy(sH)),-.02,.02);
  vec3 g=sign(det)*(dh.x*r1+dh.y*r2);
  return normalize(abs(det)*N-g*uBump);
}
`;

/** Стандартне PBR-освітлення + процедурна поверхня. scale - у скільки разів збільшити візерунок. */
function surfaceMaterial(scale: number, bump: number, kindAttr: string, extra?: (s: THREE.WebGLProgramParametersWithUniforms) => void) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = { value: noiseMap };
    s.uniforms.uBump = { value: bump };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aKind; flat varying float vKind; varying vec3 vSP; varying vec3 vSN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvKind=${kindAttr}; vSP=position*${scale.toFixed(2)}; vSN=normal;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${SURF}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=sSurface(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sR;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=sM;')
      .replace('#include <normal_fragment_maps>', 'normal=sBump(-vViewPosition,normal,faceDirection);');
    extra?.(s);
  };
  m.customProgramCacheKey = () => `surf${scale}${kindAttr}${extra ? 'x' : ''}`;
  return m;
}

/** Матеріал світу: вид поверхні у вершинах, візерунок у світових координатах. */
export const worldMaterial = () => surfaceMaterial(1, 1.4, 'aKind');
/** Окремий предмет одного виду (двері тощо). */
export function objectMaterial(color: number, kind: Kind) {
  const m = surfaceMaterial(1, 1.4, `${K[kind]}.`);
  m.vertexColors = false;
  m.color.set(color);
  return m;
}

/** Матеріал персонажа: м'яке контурне світло, спалах при влучанні, розсипання на попіл. */
export function characterMaterial(rim = 0x9fc4ff) {
  const uniforms = { uFlash: { value: 0 }, uRim: { value: new THREE.Color(rim) }, uDissolve: { value: 0 } };
  // Візерунок у 2,2 раза дрібніший, ніж у будинків: персонажі малі
  const m = surfaceMaterial(2.2, 0.45, 'aKind', (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlash,uDissolve; uniform vec3 uRim;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat dn=texture2D(uNoise,vSP.xy*.35+vSP.z*.21).a; if(uDissolve>0.&&dn<uDissolve) discard;')
      .replace('#include <opaque_fragment>', `
        float rimT=pow(1.-max(dot(normalize(vViewPosition),normal),0.),3.);
        outgoingLight+=uRim*rimT*(.05+diffuseColor.rgb*.5);
        outgoingLight=mix(outgoingLight,vec3(1.,.88,.74),uFlash*.8);
        if(uDissolve>0.&&dn<uDissolve+.07) outgoingLight=vec3(3.,.8,.15);
        #include <opaque_fragment>`);
  });
  m.userData = uniforms;
  return m;
}

/** Те, що світиться саме: множник понад 1 потрапляє у bloom. */
export function glowMaterial(boost = 2.2) {
  return new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(boost, boost, boost) });
}

/** Записати вид поверхні всім вершинам геометрії. */
export function setKind(g: THREE.BufferGeometry, kind: Kind) {
  return g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(K[kind]), 1));
}

/** Оточення для відблисків: темний зал із лампами або заграва над містом. */
export function environments(renderer: THREE.WebGLRenderer) {
  const gen = new THREE.PMREMGenerator(renderer);
  const make = (top: number, side: number, bottom: number, lamps: [number, number, number, number, number, number, number][]) => {
    const s = new THREE.Scene(), dome = new THREE.SphereGeometry(20, 24, 16);
    const p = dome.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(top), b = new THREE.Color(side), d = new THREE.Color(bottom), t = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 20;
      (y > 0 ? t.copy(b).lerp(a, Math.min(1, y * 1.5)) : t.copy(b).lerp(d, Math.min(1, -y * 4))).toArray(col, i * 3);
    }
    dome.setAttribute('color', new THREE.BufferAttribute(col, 3));
    s.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    for (const [x, y, z, w, h, color, k] of lamps) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
    }
    return gen.fromScene(s, 0.02).texture;
  };
  const under = make(0x6a5a48, 0x4a4038, 0x1c1714, [[0, 9, 0, 3, 14, 0xffd9a0, 9], [-9, 5, 2, 1, 8, 0xa8e8d8, 6], [9, 5, -2, 1, 8, 0xa8e8d8, 6], [4, 1, 10, 3, 3, 0xff8a40, 4]]);
  const open = make(0x4c3c4c, 0xa8685a, 0x2a2224, [[-9, 9, -6, 7, 5, 0xffc090, 9], [8, 4, 9, 8, 4, 0xff7a48, 2.5], [2, 6, 12, 3, 3, 0xc8ffa0, 3]]);
  gen.dispose();
  return { under, open };
}
