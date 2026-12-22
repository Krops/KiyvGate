import type { Game } from '../core/Game';
import type { Npc } from '../entities/Npc';
import type { Choice } from '../ui/Dialog';
import { CHATTER, QUESTS, type QuestData } from '../data/quests';

export type QuestStatus = 'available' | 'active' | 'ready' | 'done';
export interface QuestState { data: QuestData; status: QuestStatus; progress: number }

export class QuestSystem {
  readonly quests: QuestState[] = QUESTS.map((data) => ({ data, status: 'available', progress: 0 }));

  constructor(private game: Game) {
    game.events.on('enemy:killed', ({ enemy }) => {
      for (const q of this.quests) {
        if (q.status !== 'active' || !enemy.data.tags.includes(q.data.goal.tag)) continue;
        q.progress++;
        if (q.progress >= q.data.goal.count) { q.status = 'ready'; game.audio.play('quest'); }
        this.changed(q);
      }
    });
  }
  get tracked() { return this.quests.find((q) => q.status === 'active' || q.status === 'ready') ?? null; }

  private changed(q: QuestState) {
    this.refreshMarkers();
    this.game.events.emit('quest:changed', { questId: q.data.id });
  }
  refreshMarkers() {
    for (const n of this.game.npcs) {
      const q = this.quests.find((k) => k.data.giver === n.def.id);
      n.setMarker(q?.status === 'available' ? '!' : q?.status === 'ready' ? '?' : '');
    }
  }

  /** Одне вікно на розмову: увесь текст одразу, для завдання - ще мета, нагорода й кнопки. */
  talk(npc: Npc) {
    const g = this.game, q = this.quests.find((k) => k.data.giver === npc.def.id);
    const bye: Choice = { label: 'Бувай', act: () => {} };
    if (!q || q.status === 'done') {
      g.dialog.open(npc, { title: npc.def.name, text: q ? q.data.text.after : CHATTER[npc.def.id] ?? ['...'], choices: [bye] });
      return;
    }
    const t = q.data.text, sheet = { title: q.data.title, from: npc.def.name, quest: q };
    if (q.status === 'available') g.dialog.open(npc, { ...sheet, mark: '!', text: t.offer, choices: [
      { label: 'Прийняти', main: true, act: () => {
        q.status = 'active';
        g.audio.play('quest');
        g.events.emit('toast', { text: `Завдання прийнято: ${q.data.title}` });
        this.changed(q);
      } },
      { label: 'Відмовитись', act: () => {} },
    ] });
    else if (q.status === 'active') g.dialog.open(npc, { ...sheet, mark: '?', dim: true, text: t.progress, choices: [{ label: 'Закрити', act: () => {} }] });
    else g.dialog.open(npc, { ...sheet, mark: '?', text: t.ready, choices: [
      { label: 'Завершити завдання', main: true, act: () => {
        q.status = 'done';
        const r = q.data.reward;
        g.player.grant(r.mods);
        g.audio.play('quest');
        g.events.emit('toast', { text: `Отримано: ${r.name}. ${r.note}` });
        this.changed(q);
      } },
      { label: 'Пізніше', act: () => {} },
    ] });
  }
}
