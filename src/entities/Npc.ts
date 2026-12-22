import * as THREE from 'three';
import type { Game } from '../core/Game';
import { Actor, type HitResult } from './Actor';
import { buildHuman, type HumanLook } from '../characters/humans';
import { CLIPS, POSES } from '../characters/clips';
import { signTexture } from '../render/signs';
import { dampAngle, dist2D, yawOf } from '../core/math';

export interface NpcDef { id: string; name: string; look: HumanLook; pos: [number, number, number]; yaw: number }

const TALK = [POSES.talkOpen, POSES.talkBoth, POSES.talkSelf];
const WAVE = 1.7;

export class Npc extends Actor {
  readonly faction = 'humans' as const;
  talking = false;
  private marker: THREE.Sprite;
  private kind = '';
  private greet = 0;
  private wasNear = false;
  private t = Math.random() * 9;

  constructor(game: Game, readonly def: NpcDef) {
    super(game, buildHuman(def.look));
    this.mass = 50;
    this.rig.planted = true;
    this.marker = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    this.marker.scale.setScalar(0.62);
    this.marker.visible = false;
    game.scene.add(this.marker);
    this.place(new THREE.Vector3(...def.pos), def.yaw);
  }

  /** '!' - є завдання, '?' - можна здати, '' - нічого. */
  setMarker(kind: '' | '!' | '?') {
    if (kind === this.kind) return;
    this.kind = kind;
    this.marker.visible = !!kind;
    if (kind) {
      this.marker.material.map = signTexture(kind, { w: 128, h: 128, fg: '#ffd23a', stroke: '#2a1605', size: 112 });
      this.marker.material.needsUpdate = true;
    }
  }

  update(dt: number) {
    this.t += dt;
    const p = this.game.player;
    const near = dist2D(this.pos, p.pos) < 4.5 && Math.abs(p.pos.y - this.pos.y) < 2;
    this.yaw = dampAngle(this.yaw, near ? yawOf(p.pos.x - this.pos.x, p.pos.z - this.pos.z) : this.def.yaw, 5, dt);
    this.rig.locomotion(dt, { speed: 0, fwd: 0, side: 0 });
    // Побачив героя - помахав; під час розмови жестикулює
    if (near && !this.wasNear) this.greet = WAVE;
    this.wasNear = near;
    this.greet -= dt;
    if (this.talking) {
      this.greet = 0;
      this.rig.pose(TALK[Math.floor(this.t / 1.7) % TALK.length], 0.85 + Math.sin(this.t * 6) * 0.15);
      this.rig.mouth = Math.abs(Math.sin(this.t * 10)) * (0.55 + 0.45 * Math.sin(this.t * 3.3));
    } else {
      this.rig.mouth = 0;
      if (this.greet > 0) this.rig.apply(CLIPS.wave, 1 - this.greet / WAVE);
    }
    this.rig.commit(1 - Math.exp(-10 * dt));
    this.syncModel();
    this.marker.position.set(this.pos.x, this.pos.y + 0.5 + 1.35 * this.rig.scale + Math.sin(this.t * 2.6) * 0.07, this.pos.z);
  }
  receiveHit(): HitResult { return 'ignored'; }
  dispose() { super.dispose(); this.marker.removeFromParent(); }
}
