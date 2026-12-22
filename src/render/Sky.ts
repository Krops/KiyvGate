import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../core/math';

const D = Math.PI / 180;

/** Отруйне небо після вибуху і силуети Києва на обрії. */
export class Sky {
  readonly group = new THREE.Group();
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene) {
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, s: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 d; uniform float t,s;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ return n(p)*.55+n(p*2.1+3.)*.3+n(p*4.3+9.)*.15; }
        void main(){
          vec3 v=normalize(d); float y=max(v.y,0.);
          vec3 c=mix(vec3(.46,.135,.07),vec3(.3,.07,.12),smoothstep(0.,.28,y));
          c=mix(c,vec3(.075,.035,.11),smoothstep(.2,.75,y));
          vec2 p=v.xz/(y+.16);
          float k=fbm(p*1.1+vec2(t*.012,t*.006));
          // Хмари ступенями, як у мальованому тлі
          float b=floor(smoothstep(.36,.8,k)*4.)/4.;
          c=mix(c,vec3(.62,.2,.07)*(1.-y*.8),b*.6*smoothstep(.02,.2,y));
          // Вир над містом - слід вибуху
          vec3 e=normalize(vec3(.25,.42,.87)); float a=acos(clamp(dot(v,e),-1.,1.));
          float ring=sin(a*34.-t*.5+k*7.);
          c+=vec3(.5,.9,.25)*.28*smoothstep(.42,0.,a)*(.6+.4*step(0.,ring));
          c+=vec3(1.6,1.5,.8)*smoothstep(.07,.055,a);
          // Буря: важкі темні хмари з'їдають кольори неба
          c=mix(c,vec3(.05,.033,.045)*(.6+k*1.5),s*.78);
          gl_FragColor=vec4(c,1.);
        }`,
    }));
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);
    this.silhouettes();
    scene.add(this.group);
  }

  private silhouettes() {
    const r = seeded(7);
    const layer = (color: number, parts: THREE.BufferGeometry[]) => {
      const m = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!, new THREE.MeshBasicMaterial({ color, fog: false }));
      m.frustumCulled = false;
      this.group.add(m);
    };
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz * D).translate(x, y + h / 2, z);
    const cyl = (x: number, y: number, z: number, a: number, b: number, h: number) => new THREE.CylinderGeometry(a, b, h, 10).translate(x, y + h / 2, z);
    // Кільця міської забудови
    for (const [dist, color, hMax] of [[330, 0x8c3f2c, 70], [235, 0x5e2a28, 52]] as const) {
      const parts: THREE.BufferGeometry[] = [];
      for (let a = 0; a < 360; a += 4) {
        const w = 10 + r() * 16, h = 16 + r() * r() * hMax, x = Math.sin(a * D) * dist, z = 195 + Math.cos(a * D) * dist * 1.25;
        parts.push(box(x, -10, z, w, h + 10, w, (r() - 0.5) * 5));
        if (r() < 0.5) parts.push(box(x + w * 0.3, -10, z, w * 0.35, h + 10 + r() * 12, w * 0.4, (r() - 0.5) * 12));
      }
      layer(color, parts);
    }
    // Батьківщина-мати зі щитом і мечем
    const mx = 150, mz = 455, s = 1.25;
    layer(0x4a2226, [
      cyl(mx, 0, mz, 12 * s, 17 * s, 32 * s), cyl(mx, 32 * s, mz, 4.5 * s, 8.5 * s, 30 * s), cyl(mx, 62 * s, mz, 4.5 * s, 4 * s, 9 * s),
      new THREE.SphereGeometry(3 * s, 10, 8).translate(mx, 75 * s, mz),
      box(mx + 6.5 * s, 66 * s, mz, 2.4 * s, 16 * s, 2.4 * s, -35), box(mx - 6.5 * s, 66 * s, mz, 2.4 * s, 16 * s, 2.4 * s, 35),
      box(mx + 12 * s, 78 * s, mz, 1.5 * s, 22 * s, 1 * s, -6), box(mx - 12 * s, 77 * s, mz, 8 * s, 12 * s, 1 * s, 8),
    ]);
    // Телевежа, надламана вибухом
    const tx = -190, tz = 400;
    layer(0x5a2828, [
      ...[-1, 1].flatMap((k) => [box(tx + k * 9, 0, tz, 2.5, 62, 2.5, k * 9), box(tx, 0, tz + k * 9, 2.5, 60, 2.5)]),
      box(tx, 56, tz, 14, 5, 14), box(tx, 60, tz, 5, 52, 5), box(tx, 92, tz, 8, 3, 8), box(tx + 12, 108, tz, 2, 34, 2, -42),
    ]);
    // Лаврська дзвіниця
    const lx = 95, lz = 500;
    layer(0x54262a, [box(lx, 0, lz, 16, 50, 16), box(lx, 50, lz, 12, 16, 12), new THREE.SphereGeometry(7, 12, 8).translate(lx, 69, lz), cyl(lx, 74, lz, 0.4, 2, 12)]);
  }

  update(dt: number, cam: THREE.Vector3, visible: boolean, storm = 0) {
    this.group.visible = visible;
    this.dome.material.uniforms.t.value += dt * (1 + storm * 5);
    this.dome.material.uniforms.s.value = storm;
    this.dome.position.copy(cam);
  }
}
