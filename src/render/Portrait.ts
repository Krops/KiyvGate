import * as THREE from 'three';
import type { Player } from '../entities/Player';

const LAYER = 1;

/** Живий портрет героя для вікна персонажа: та сама модель, окремі камера й світло. */
export class Portrait {
  /** Поворот навколо героя, радіани. */
  angle = -0.2;
  private camera = new THREE.PerspectiveCamera(27, 1, 0.1, 30);
  private target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  private quad: THREE.Mesh;
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private player: Player) {
    this.camera.layers.set(LAYER);
    player.rig.root.traverse((o) => o.layers.enable(LAYER));
    // Світло на окремому шарі: основна камера його не бачить
    const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x5a4038, 1.6), key = new THREE.DirectionalLight(0xffe2bd, 3), rim = new THREE.DirectionalLight(0x6fa8ff, 2.2);
    this.camera.add(key, key.target, rim, rim.target);
    key.position.set(-2, 2, 1); rim.position.set(3, 1, -9);
    key.target.position.set(0, 0, -5); rim.target.position.set(0, 0, -5);
    for (const l of [hemi, key, rim]) l.layers.set(LAYER);
    scene.add(hemi, this.camera);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { t: { value: this.target.texture } }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: 'uniform sampler2D t; varying vec2 u; void main(){ gl_FragColor=texture2D(t,u);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    this.quad.frustumCulled = false;
  }

  /** Малює героя на 2D-полотні вікна. Викликати до основного кадру: він однаково перемалює весь екран. */
  draw(out: HTMLCanvasElement) {
    const r = this.renderer, gl = r.domElement, s = this.scene, p = this.player;
    const k = Math.min(1.5, Math.max(1, devicePixelRatio), gl.width / out.clientWidth, gl.height / out.clientHeight);
    const w = Math.floor(out.clientWidth * k), h = Math.floor(out.clientHeight * k);
    if (!(w > 0 && h > 0)) return;
    if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
    this.target.setSize(w, h);
    const a = p.yaw + this.angle, c = this.camera;
    c.aspect = w / h;
    c.position.set(p.pos.x + Math.sin(a) * 5.7, p.pos.y + 1.3, p.pos.z + Math.cos(a) * 5.7);
    c.lookAt(p.pos.x, p.pos.y + 0.78, p.pos.z);
    c.updateProjectionMatrix();

    const fog = s.fog as THREE.Fog, keep = { near: fog.near, far: fog.far, bg: s.background, env: s.environmentIntensity, needs: r.shadowMap.needsUpdate };
    fog.near = 1e3; fog.far = 1e4; s.background = null; s.environmentIntensity = 1; r.shadowMap.needsUpdate = false;
    const clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.setClearColor(0x232127, 1);
    r.setRenderTarget(this.target);
    r.clear();
    r.render(s, c);
    r.setRenderTarget(null);
    const ratio = r.getPixelRatio(), size = r.getSize(new THREE.Vector2());
    r.setViewport(0, 0, w / ratio, h / ratio);
    r.render(this.quad, this.flat);
    r.setViewport(0, 0, size.x, size.y);
    r.setClearColor(clear, alpha);
    fog.near = keep.near; fog.far = keep.far; s.background = keep.bg; s.environmentIntensity = keep.env; r.shadowMap.needsUpdate = keep.needs;
    out.getContext('2d')!.drawImage(gl, 0, gl.height - h, w, h, 0, 0, w, h);
  }
}
