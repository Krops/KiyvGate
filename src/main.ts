import '@fontsource/russo-one/cyrillic.css';
import '@fontsource/russo-one/latin.css';
import '@fontsource/rubik/cyrillic-400.css';
import '@fontsource/rubik/latin-400.css';
import '@fontsource/rubik/cyrillic-600.css';
import '@fontsource/rubik/latin-600.css';
import './ui/style.css';
import { Game } from './core/Game';
import { GOLDEN_GATE } from './world/kyiv';

async function boot() {
  const ui = document.getElementById('ui')!;
  ui.innerHTML = '<div class="loading">Спускаємось у метро...</div>';
  // Вивіски малюються на canvas, тому шрифт має бути готовий заздалегідь.
  await Promise.all([document.fonts.load('48px "Russo One"', 'Золоті М'), document.fonts.load('48px "Russo One"', 'ABC')]).catch(() => {});
  await new Promise((r) => setTimeout(r, 30));
  try {
    const game = new Game(document.getElementById('view') as HTMLCanvasElement, ui);
    game.loadZone(GOLDEN_GATE);
    ui.querySelector('.loading')?.remove();
    game.menu.showTitle();
    game.start();
    if (import.meta.env.DEV) (window as any).game = game;
  } catch (e) {
    console.error(e);
    ui.innerHTML = '<div class="loading">Не вдалося запустити гру. Потрібен браузер з увімкненим WebGL 2 та апаратним прискоренням.</div>';
  }
}
void boot();
