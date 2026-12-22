import * as THREE from 'three';
import { damp, rand } from '../core/math';
import type { Fx } from './Fx';

/** Налаштування бурі для зони. Силу на кожній ділянці задає Ambience.storm. */
export interface StormDef {
  /** Висота землі: нижче неї вітру й туману немає. */ ground: number;
  /** Напрям вітру (x, z). */ wind: [number, number];
  color: number;
}

const COUNT = 800;
const at = new THREE.Vector3(), vel = new THREE.Vector3();

/** Буря: пориви вітру, смуги пилу, уламки в повітрі. Сам туман малює Pipeline за буфером глибини. */
export class Storm {
  /** 0 - тихо, 1 - повна сила; плавно змінюється між ділянками. */
  amount = 0;
  /** Поточний порив, 0..1. */
  gust = 0.5;
  ground = 0;
  readonly dir = new THREE.Vector3(1, 0, 0);
  /** Швидкість вітру, м/с, вже з урахуванням сили та пориву. */
  readonly wind = new THREE.Vector3();
  /** Пройдений вітром шлях: рухає туман без стрибків, коли порив змінюється. */
  readonly drift = new THREE.Vector3();
  readonly color = new THREE.Color(0x2b2026);
  private time = 0;
  private debris = 0;
  private streaks: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(COUNT * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = COUNT;
    this.streaks = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uO: { value: this.drift }, uD: { value: this.dir }, uA: { value: 0 }, uG: { value: 0 }, uY: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 seed; uniform vec3 uO,uD; uniform float uA,uG,uY; varying float a; varying float u;
        void main(){
          const float B=36.;
          vec3 p=seed.xyz*B+uO*(1.3+seed.w*.9);
          p.y+=sin(uO.x*.13+seed.w*40.)*.7;
          p=mod(p-cameraPosition+B*.5,B)-B*.5+cameraPosition;
          vec3 e=p-cameraPosition; float d=length(e);
          a=uA*(.35+.65*uG)*smoothstep(B*.5,B*.28,d)*smoothstep(3.,9.,d)*smoothstep(uY,uY+.4,p.y)*(.3+.7*seed.w);
          u=position.x;
          p+=uD*(position.x-.5)*(1.4+3.2*uG)*(.6+seed.w);
          p+=normalize(cross(uD,e)+1e-4)*position.y*(.006+.014*seed.y);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader: 'varying float a; varying float u; void main(){ gl_FragColor=vec4(.72,.56,.46,a*.85*sin(u*3.1416)); }',
    }));
    this.streaks.frustumCulled = false;
    scene.add(this.streaks);
  }

  configure(d?: StormDef) {
    this.ground = d?.ground ?? 1e6;
    if (!d) return;
    this.dir.set(d.wind[0], 0, d.wind[1]).normalize();
    this.color.set(d.color);
  }

  update(dt: number, player: THREE.Vector3, fx: Fx) {
    this.time += dt;
    const t = this.time;
    // Кілька повільних хвиль дають нерівні пориви із затишшям між ними.
    const wave = 0.5 + 0.28 * Math.sin(t * 0.43) + 0.2 * Math.sin(t * 1.07 + 1.3) + 0.12 * Math.sin(t * 2.3 + 4);
    this.gust = damp(this.gust, Math.min(1, Math.max(0.12, wave)), 3, dt);
    const speed = 7 + this.gust * 13;
    this.drift.addScaledVector(this.dir, speed * dt);
    this.wind.copy(this.dir).multiplyScalar(speed * this.amount);
    fx.wind.copy(this.wind);
    fx.windFloor = this.ground - 0.5;

    const u = this.streaks.material.uniforms;
    u.uA.value = this.amount;
    u.uG.value = this.gust;
    u.uY.value = this.ground;
    this.streaks.visible = this.amount > 0.02;

    // Сміття й дрібні уламки несе над землею
    if (player.y < this.ground - 0.5) return;
    this.debris += dt * this.amount * (3 + this.gust * 16);
    while (this.debris > 1) {
      this.debris--;
      at.copy(player).addScaledVector(this.dir, rand(-16, -4));
      at.x += this.dir.z * rand(-11, 11);
      at.z -= this.dir.x * rand(-11, 11);
      at.y = this.ground + rand(0.1, 2.6);
      vel.copy(this.wind).multiplyScalar(rand(0.5, 0.9)).y = rand(0, 2);
      fx.spawn(at, vel, Math.random() < 0.3 ? 0x8a7a66 : 0x3a2c28, 1, rand(0.025, 0.075), rand(1, 1.9), -1.6);
    }
  }

  /** Наскільки вітер відкидає тканину назад: 1, коли йдеш просто проти вітру. */
  against(yaw: number) { return Math.max(0, -(Math.sin(yaw) * this.dir.x + Math.cos(yaw) * this.dir.z)) * this.amount * (0.4 + 0.6 * this.gust); }
}
