import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Storm } from './Storm';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';

/** Затінення у кутках і щілинах за буфером глибини (SSAO), у половинній роздільності. */
const AO_FRAG = /* glsl */ `
  varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 px; uniform float near,far,uRad; uniform mat4 uPI;
  float lz(vec2 u){ float d=texture2D(tDepth,u).r; return near/(1.-d*(far-near)/far); }
  vec3 vp(vec2 u){ vec4 q=uPI*vec4(u*2.-1.,1.,1.); return q.xyz/-q.z*lz(u); }
  void main(){
    vec3 p=vp(vUv); float z=-p.z;
    if(z>70.){ gl_FragColor=vec4(1.); return; }
    vec3 r=vp(vUv+vec2(px.x,0.))-p,l=p-vp(vUv-vec2(px.x,0.)),t=vp(vUv+vec2(0.,px.y))-p,b=p-vp(vUv-vec2(0.,px.y));
    vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
    vec2 c=mod(floor(gl_FragCoord.xy),4.); float j=fract(52.98*fract(dot(c,vec2(.0671,.00583)))+dot(c,vec2(.25,.0625)));
    vec2 rad=vec2(uRad*px.x/px.y,uRad)/z; rad=min(rad,vec2(.16*px.x/px.y,.16));
    float o=0.;
    for(float i=0.;i<10.;i++){
      float a=(i+j)*2.39996, k=(i+.5+j*.5)/10.5;
      vec3 d=vp(vUv+vec2(cos(a),sin(a))*rad*k)-p; float q=dot(d,d);
      o+=max(dot(d,n)-.012*z*.12-.012,0.)/(q+.02)*smoothstep(1.3,.2,q);
    }
    gl_FragColor=vec4(clamp(1.-o*.17,0.,1.));
  }`;

/** Рендерить сцену, додає затінення в кутках, ледь помітний контур і бурю. */
class ScenePass extends Pass {
  private rt: THREE.WebGLRenderTarget;
  private quad: FullScreenQuad;
  private mat: THREE.ShaderMaterial;
  private aoRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private aoQuad: FullScreenQuad;
  private aoMat: THREE.ShaderMaterial;
  /** Вимикається на низькій якості. */
  ao = true;

  constructor(private scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    super();
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.rt.depthTexture = new THREE.DepthTexture(1, 1);
    this.aoMat = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: this.rt.depthTexture }, px: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 100 }, uRad: { value: 0.5 }, uPI: { value: new THREE.Matrix4() } },
      vertexShader: VERT, fragmentShader: AO_FRAG, depthTest: false, depthWrite: false,
    });
    this.aoQuad = new FullScreenQuad(this.aoMat);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tAO: { value: this.aoRT.texture }, uAO: { value: 1 }, pxA: { value: new THREE.Vector2() },
        tColor: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture },
        px: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 100 },
        uStorm: { value: 0 }, uGround: { value: 0 }, uDrift: { value: new THREE.Vector3() }, uFog: { value: new THREE.Color() }, uSteps: { value: 8 },
        uPI: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tColor,tDepth; uniform vec2 px; uniform float near,far;
        // 1/z лінійна на екрані для площин, тому друга похідна ненульова лише на краях і згинах.
        float iz(vec2 o){ float d=texture2D(tDepth,vUv+o*px).r; return (1.-d*(far-near)/far)/near; }
        uniform float uStorm,uGround,uSteps; uniform vec3 uDrift,uFog; uniform mat4 uPI,uCW;
        float h3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
          return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
        // Клуби темного туману: крокуємо вздовж променя до поверхні
        vec3 storm(vec3 c,float z){
          vec4 q=uPI*vec4(vUv*2.-1.,1.,1.); vec3 v=q.xyz/-q.z;
          float len=length(v); vec3 dir=mat3(uCW)*v/len, o=uCW[3].xyz;
          float dist=z*len, D=min(dist,80.), tau=0., lit=0., sum=1e-4, prev=0.;
          float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          for(float i=0.;i<uSteps;i++){
            float t=D*pow((i+.4+.3*j)/uSteps,1.5), e=D*pow((i+1.)/uSteps,1.5);
            vec3 p=o+dir*t, w=p-uDrift*.55;
            float n=n3(w*vec3(.085,.14,.085))*.68+n3(w*vec3(.23,.3,.23)+5.)*.32;
            float up=p.y-uGround;
            float d=smoothstep(-1.5,.5,up)*exp(-max(up,0.)*.06)*(.006+.105*smoothstep(.45,.72,n))*smoothstep(3.,13.,t);
            float a=d*(e-prev); prev=e;
            lit+=smoothstep(.35,.75,n)*a*exp(-tau); sum+=a*exp(-tau); tau+=a;
          }
          float top=max(o.y+dir.y*80.-uGround,0.);
          tau+=max(min(dist,420.)-80.,0.)*.008*exp(-top*.022)*smoothstep(-1.5,.5,o.y+dir.y*D-uGround);
          float k=1.-exp(-tau*uStorm);
          return mix(c,uFog*mix(.4,1.75,lit/sum),k);
        }
        uniform sampler2D tAO; uniform float uAO; uniform vec2 pxA;
        // Розмиваємо зерно 4×4, не перетікаючи через краї предметів
        float ao(float z){
          float s=0.,W=1e-4;
          for(float y=-1.5;y<2.;y++) for(float x=-1.5;x<2.;x++){
            vec2 o=vec2(x,y)*pxA; float q=1./max(iz(o/px),1e-5), g=1./(1.+abs(q-z)*14./(.3+z*.12));
            s+=texture2D(tAO,vUv+o).r*g; W+=g;
          }
          return s/W;
        }
        void main(){
          vec3 c=texture2D(tColor,vUv).rgb;
          float m=iz(vec2(0)), z=1./max(m,1e-5);
          float l=abs(iz(vec2(1,0))+iz(vec2(-1,0))-2.*m)+abs(iz(vec2(0,1))+iz(vec2(0,-1))-2.*m);
          float e=smoothstep(.012,.07,l*min(z,90.))*(1.-smoothstep(35.,110.,z));
          c*=1.-e*.42;
          if(uAO>.5){ float k=ao(z); c*=mix(vec3(k*.9+.1,k,k),vec3(1.),smoothstep(30.,70.,z)); }
          if(uStorm>.01) c=storm(c,z);
          gl_FragColor=vec4(c,1.);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  setSize(w: number, h: number) {
    this.rt.setSize(w, h);
    this.mat.uniforms.px.value.set(Math.max(1, h / 1000) / w, Math.max(1, h / 1000) / h);
    const aw = Math.ceil(w / 2), ah = Math.ceil(h / 2);
    this.aoRT.setSize(aw, ah);
    this.aoMat.uniforms.px.value.set(1 / aw, 1 / ah);
    this.mat.uniforms.pxA.value.set(1 / aw, 1 / ah);
  }
  setStorm(s: Storm, steps: number) {
    const u = this.mat.uniforms;
    u.uStorm.value = s.amount * (0.8 + 0.4 * s.gust);
    u.uGround.value = s.ground;
    u.uDrift.value.copy(s.drift);
    u.uFog.value.copy(s.color);
    u.uSteps.value = steps;
  }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget) {
    this.mat.uniforms.near.value = this.camera.near;
    this.mat.uniforms.far.value = this.camera.far;
    this.mat.uniforms.uPI.value.copy(this.camera.projectionMatrixInverse);
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(this.scene, this.camera);
    this.mat.uniforms.uCW.value.copy(this.camera.matrixWorld);
    this.mat.uniforms.uAO.value = this.ao ? 1 : 0;
    if (this.ao) {
      const u = this.aoMat.uniforms;
      u.near.value = this.camera.near;
      u.far.value = this.camera.far;
      u.uPI.value.copy(this.camera.projectionMatrixInverse);
      u.uRad.value = 0.55 / Math.tan((this.camera.fov * Math.PI) / 360) / 2;
      r.setRenderTarget(this.aoRT);
      this.aoQuad.render(r);
    }
    r.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(r);
  }
}

export type Quality = 'low' | 'medium' | 'high';

export class Pipeline {
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private main: ScenePass;
  private bloom: UnrealBloomPass;
  private final: ShaderPass;
  private quality: Quality = 'high';

  constructor(canvas: HTMLCanvasElement, scene: THREE.Scene, private camera: THREE.PerspectiveCamera) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass((this.main = new ScenePass(scene, camera)));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.42, 0.6, 0.95);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.final = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uHurt: { value: 0 }, uGray: { value: 0 }, px: { value: new THREE.Vector2() } },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uHurt,uGray; uniform vec2 px;
        void main(){
          vec3 c=texture2D(tDiffuse,vUv).rgb;
          // Легка різкість повертає дрібні деталі після згладжування
          vec3 b=(texture2D(tDiffuse,vUv+vec2(px.x,0.)).rgb+texture2D(tDiffuse,vUv-vec2(px.x,0.)).rgb+texture2D(tDiffuse,vUv+vec2(0.,px.y)).rgb+texture2D(tDiffuse,vUv-vec2(0.,px.y)).rgb)*.25;
          vec3 dc=c-b; c=max(c+clamp(dc*.45,-.08,.08)*smoothstep(.015,.05,abs(dot(dc,vec3(.33)))),0.);
          vec2 q=vUv-.5; float v=dot(q,q);
          c*=1.-v*.75;
          float g=dot(c,vec3(.3,.59,.11));
          c=mix(vec3(g),c,1.08-uGray);
          // Холодні тіні, теплі світла
          c+=(1.-uGray)*(vec3(-.012,.004,.018)*(1.-smoothstep(0.,.45,g))+vec3(.016,.006,-.014)*smoothstep(.4,.95,g));
          c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.014;
          c=mix(c,vec3(.75,.05,.02),uHurt*smoothstep(.08,.5,v)*.85);
          gl_FragColor=vec4(c,1.);
        }`,
    });
    this.composer.addPass(this.final);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  setQuality(q: Quality) { this.quality = q; this.bloom.enabled = this.main.ao = q !== 'low'; this.resize(); }

  resize() {
    const cap = { low: 0.7, medium: 1, high: 1.5 }[this.quality];
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const ratio = this.quality === 'low' ? cap : Math.min(devicePixelRatio, cap);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.final.uniforms.px.value.set(1 / (w * ratio), 1 / (h * ratio));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(hurt: number, gray: number, shadows: boolean, storm: Storm) {
    this.main.setStorm(storm, { low: 4, medium: 6, high: 9 }[this.quality]);
    this.final.uniforms.uHurt.value = hurt;
    this.final.uniforms.uGray.value = gray;
    this.renderer.shadowMap.needsUpdate = shadows;
    this.composer.render();
  }
}
