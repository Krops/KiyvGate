import type { Enemy } from '../entities/Enemy';

/** Усі події гри. Нова механіка = новий рядок тут і підписка там, де вона потрібна. */
export interface GameEvents {
  'enemy:killed': { enemy: Enemy };
  'player:damaged': { amount: number };
  'player:died': {};
  'player:rested': {};
  'quest:changed': { questId: string };
  'region:entered': { id: string; name: string };
  'inventory:changed': {};
  'gear:changed': {};
  toast: { text: string };
}

type Handler<K extends keyof GameEvents> = (e: GameEvents[K]) => void;

export class EventBus {
  private handlers = new Map<keyof GameEvents, Set<Handler<any>>>();

  on<K extends keyof GameEvents>(type: K, fn: Handler<K>) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type)!.add(fn);
    return () => this.handlers.get(type)!.delete(fn);
  }
  emit<K extends keyof GameEvents>(type: K, e: GameEvents[K]) {
    this.handlers.get(type)?.forEach((fn) => fn(e));
  }
}
