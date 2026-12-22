import * as THREE from 'three';
import { rand } from '../core/math';
import { noiseMap } from './materials';

interface Particle {
  pos: THREE.Vector3; vel: THREE.Vector3; color: THREE.Color;
  life: number; max: number; size: number; gravity: number; spin: number;
}
export interface FireEmitter { pos: THREE.Vector3; size: number; color?: number; acc?: number }

const MAX = 700, FLAMES = 24;
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();
const sc = new THREE.Vector3();
const c1 = new THREE.Color();

/** Частинки, вогонь, ударні кільця і попіл у повітрі. */
export class Fx {
  fires: FireEmitter[] = [];
  /** Вітер зносить частинки вище windFloor. */
  readonly wind = new THREE.Vector3();
  windFloor = Infinity;
  private parts: Particle[] = [];
  private mesh: THREE.InstancedMesh;
  private rings: { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; t: number; dur: number; size: number }[] = [];
  private flames: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private ash: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(private scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, c1.set(1, 1, 1));
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);

    // Язики полум'я: площини, повернуті до камери, з рухомим шумом
    const fg = new THREE.InstancedBufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    fg.setIndex([0, 1, 2, 0, 2, 3]);
    fg.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(FLAMES * 4), 4).setUsage(THREE.DynamicDrawUsage));
    fg.instanceCount = 0;
    this.flames = new THREE.Mesh(fg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uN: { value: noiseMap }, uL: { value: new THREE.Vector2() } },
      vertexShader: `attribute vec4 at; varying vec2 q; varying float h; uniform vec2 uL;
        void main(){ vec3 d=cameraPosition-at.xyz; vec2 r=normalize(vec2(d.z,-d.x)+1e-5); h=fract(at.x*3.7+at.z*1.3); q=position.xy;
          vec3 p=at.xyz+vec3(r.x,0.,r.y)*position.x*at.w*.95; p.y+=position.y*at.w*2.5-at.w*.12; p.xz+=uL*position.y*position.y*at.w;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uT; uniform sampler2D uN; varying vec2 q; varying float h;
        void main(){ float y=q.y; vec2 u=vec2(q.x*.16+h,y*.22-uT*.42);
          float n=texture2D(uN,u).r*.65+texture2D(uN,u*2.3+h).a*.45, x=q.x+(texture2D(uN,vec2(h,y*.2-uT*.3)).r-.5)*y*.9;
          float w=(1.-y)*.72*smoothstep(-.05,.16,y)+.04, f=smoothstep(0.,.75,(1.-abs(x)/w)*.9+(n-.55)*1.5-y*.35);
          vec3 c=mix(vec3(.75,.07,.01),vec3(1.5,.5,.08),smoothstep(.1,.55,f)); c=mix(c,vec3(1.9,1.35,.6),smoothstep(.6,1.,f));
          gl_FragColor=vec4(c*f*1.15,f); }`,
    }));
    this.flames.frustumCulled = false;
    scene.add(this.flames);

    const n = 900, p = new Float32Array(n * 3);
    for (let i = 0; i < p.length; i++) p[i] = Math.random() * 40;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.ash = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uW: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color(0xffc9a0) }, uAmt: { value: 1 }, uPx: { value: 1 } },
      vertexShader: `uniform float uT,uPx; uniform vec3 uC,uW; varying float a;
        void main(){ vec3 p=position; float h=fract(position.x*7.13+position.y);
          p+=vec3(uT*(.5+h)+sin(uT*.7+h*30.)*.6,-uT*(.35+h*.5),uT*.25+cos(uT*.5+h*20.)*.6)+uW*(.45+h*.4);
          p=mod(p-uC+20.,40.)-20.+uC; vec4 v=viewMatrix*vec4(p,1.);
          a=smoothstep(20.,12.,length(p-uC))*smoothstep(.6,2.5,-v.z)*(.35+h*.65);
          gl_Position=projectionMatrix*v; gl_PointSize=uPx*(14.+h*26.)/max(.5,-v.z); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uAmt; varying float a;
        void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(uCol,a*uAmt*.8*smoothstep(.36,.1,d)); }`,
    }));
    this.ash.frustumCulled = false;
    scene.add(this.ash);
  }

  spawn(pos: THREE.Vector3, vel: THREE.Vector3, color: number, boost: number, size: number, life: number, gravity = -9) {
    if (this.parts.length >= MAX) this.parts.shift();
    this.parts.push({
      pos: pos.clone(), vel: vel.clone(), color: new THREE.Color(color).multiplyScalar(boost),
      size, life, max: life, gravity, spin: rand(-9, 9),
    });
  }

  burst(pos: THREE.Vector3, o: { color: number; count?: number; speed?: number; size?: number; life?: number; gravity?: number; boost?: number; dir?: THREE.Vector3 }) {
    const v = new THREE.Vector3();
    for (let i = 0; i < (o.count ?? 12); i++) {
      v.set(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize().multiplyScalar((o.speed ?? 5) * rand(0.4, 1));
      if (o.dir) v.addScaledVector(o.dir, (o.speed ?? 5) * 0.8);
      this.spawn(pos, v, o.color, o.boost ?? 1.4, (o.size ?? 0.08) * rand(0.6, 1.4), (o.life ?? 0.5) * rand(0.6, 1.2), o.gravity);
    }
  }

  ring(pos: THREE.Vector3, color: number, size: number, dur = 0.35) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 28), new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.8), transparent: true, side: THREE.DoubleSide, depthWrite: false,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(pos).y += 0.07;
    this.scene.add(mesh);
    this.rings.push({ mesh, t: 0, dur, size });
  }

  update(dt: number, cam: THREE.Vector3, player: THREE.Vector3, ash: number, ashColor: THREE.Color) {
    const v = new THREE.Vector3(), p = new THREE.Vector3();
    for (const f of this.fires) {
      if (f.pos.distanceToSquared(player) > 2500) continue;
      f.acc = (f.acc ?? 0) + dt * 8;
      while (f.acc > 1) {
        f.acc--;
        p.copy(f.pos).add(v.set(rand(-1, 1) * f.size * 0.45, 0, rand(-1, 1) * f.size * 0.45));
        v.set(rand(-0.25, 0.25), rand(1, 2.3) * (0.6 + f.size * 0.5), rand(-0.25, 0.25));
        const c = f.color ?? (Math.random() < 0.45 ? 0xffc23a : Math.random() < 0.7 ? 0xff7a1a : 0xd9400a);
        this.spawn(p, v, c, 1.15, f.size * rand(0.025, 0.06), rand(0.6, 1.4), 0.6);
      }
    }
    const at = this.flames.geometry.attributes.at as THREE.InstancedBufferAttribute;
    const near = this.fires.map((f) => ({ f, d: f.pos.distanceToSquared(cam) })).filter((x) => x.d < 6400).sort((a, b) => a.d - b.d).slice(0, FLAMES).reverse();
    near.forEach(({ f }, i) => at.setXYZW(i, f.pos.x, f.pos.y, f.pos.z, f.size));
    at.needsUpdate = true;
    this.flames.geometry.instanceCount = near.length;
    this.flames.material.uniforms.uT.value += dt;
    // Під землею вітру немає
    this.flames.material.uniforms.uL.value.set(this.wind.x, this.wind.z).multiplyScalar(player.y > this.windFloor ? 0.05 : 0);

    let n = 0;
    this.parts = this.parts.filter((a) => (a.life -= dt) > 0);
    for (const a of this.parts) {
      a.vel.y += a.gravity * dt;
      if (a.pos.y > this.windFloor) a.vel.addScaledVector(this.wind, dt * 0.45);
      a.pos.addScaledVector(a.vel, dt);
      const k = a.life / a.max;
      e3.set(a.spin * a.life, a.spin * a.life * 0.7, 0);
      m4.compose(a.pos, q.setFromEuler(e3), sc.setScalar(a.size * Math.min(1, k * 1.8)));
      this.mesh.setMatrixAt(n, m4);
      this.mesh.setColorAt(n, a.color);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    this.rings = this.rings.filter((r) => {
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); return false; }
      r.mesh.scale.setScalar(r.size * (0.25 + 0.75 * Math.sqrt(k)));
      r.mesh.material.opacity = 1 - k;
      return true;
    });

    const u = this.ash.material.uniforms;
    u.uT.value += dt;
    u.uW.value.addScaledVector(this.wind, dt);
    u.uC.value.copy(cam);
    u.uAmt.value = ash;
    u.uCol.value.copy(ashColor);
    u.uPx.value = innerHeight / 900;
  }
}

const A = new THREE.Vector3(), B = new THREE.Vector3();

/** Стрічка сліду за лезом. */
export class WeaponTrail {
  private N = 14;
  /** Проміжні точки між кадрами: швидкий замах лишає дугу, а не ламану. */
  private SUB = 5;
  private rows = (this.N - 1) * this.SUB + 1;
  private hist: { a: THREE.Vector3; b: THREE.Vector3; w: number }[] = [];
  private geo = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh;

  constructor(scene: THREE.Scene, color: number) {
    const n = this.rows * 2;
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n), 1));
    const idx: number[] = [];
    for (let i = 0; i < this.rows - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float alpha; varying float a; void main(){ a=alpha; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 c; varying float a; void main(){ gl_FragColor=vec4(c*1.6,a*a*.85); }',
    }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  setColor(c: number) { (this.mesh.material as THREE.ShaderMaterial).uniforms.c.value.set(c); }

  /** base/tip - вузли на зброї у світових координатах; on - чи лишати слід. */
  update(base: THREE.Object3D, tip: THREE.Object3D, on: boolean) {
    base.getWorldPosition(A);
    tip.getWorldPosition(B);
    this.hist.unshift({ a: A.clone(), b: B.clone(), w: on ? 1 : 0 });
    if (this.hist.length > this.N) this.hist.pop();
    this.mesh.visible = this.hist.some((h) => h.w > 0);
    if (!this.mesh.visible) return;
    const p = this.geo.attributes.position as THREE.BufferAttribute;
    const al = this.geo.attributes.alpha as THREE.BufferAttribute;
    const at = (i: number) => this.hist[Math.max(0, Math.min(i, this.hist.length - 1))];
    for (let i = 0; i < this.rows; i++) {
      const j = Math.floor(i / this.SUB), t = (i % this.SUB) / this.SUB;
      const h0 = at(j - 1), h1 = at(j), h2 = at(j + 1), h3 = at(j + 2);
      // Catmull-Rom між сусідніми кадрами
      const c0 = t * (t * (2 - t) - 1) / 2, c1 = (t * t * (3 * t - 5) + 2) / 2, c2 = t * (t * (4 - 3 * t) + 1) / 2, c3 = t * t * (t - 1) / 2;
      const mix = (k: 'a' | 'b') => A.set(0, 0, 0).addScaledVector(h0[k], c0).addScaledVector(h1[k], c1).addScaledVector(h2[k], c2).addScaledVector(h3[k], c3);
      mix('a'); p.setXYZ(i * 2, A.x, A.y, A.z);
      mix('b'); p.setXYZ(i * 2 + 1, A.x, A.y, A.z);
      const a = Math.min(h1.w, t > 0 ? h2.w : 1) * (1 - i / (this.rows - 1));
      al.setX(i * 2, a * 0.15);
      al.setX(i * 2 + 1, a);
    }
    p.needsUpdate = al.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); }
}
