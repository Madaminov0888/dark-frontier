import type { Card } from '@dark-frontier/game-domain';
import 'pixi.js/unsafe-eval';
import { Application, Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { picture, pip } from '../design/design';

/** A place on the table as fractions of its width and height. */
export type Spot = readonly [number, number];
const DECK: Spot = [0.4, 0.6];
const PILE: Spot = [0.6, 0.6];
const CARD = { width: 58, height: 81 };

interface Motion {
  t: number;
  seconds: number;
  step: (eased: number, k: number) => void;
  end: () => void;
}

/** The moving picture under the seats. It knows cards and places, never rules. */
export interface TableScene {
  fly(card: Card | null, from: Spot | 'deck' | 'pile', to: Spot | 'deck' | 'pile'): void;
  /** Puts a card on the discard pile without moving it. */
  lay(card: Card): void;
  shot(from: Spot, to: Spot, hit: boolean): void;
  destroy(): void;
}

const still = () =>
  document.documentElement.classList.contains('still') ||
  matchMedia('(prefers-reduced-motion: reduce)').matches;

export async function mountTableScene(host: HTMLElement): Promise<TableScene> {
  const tokens = getComputedStyle(host);
  const color = (token: string) => tokens.getPropertyValue(token).trim();
  const app = new Application();
  await app.init({
    resizeTo: host,
    backgroundAlpha: 0,
    antialias: true,
    autoDensity: true,
    preference: 'webgl',
    resolution: Math.min(window.devicePixelRatio, 2),
  });
  app.canvas.setAttribute('aria-hidden', 'true');

  const root = new Container();
  const wood = new Sprite(await Assets.load<Texture>(picture('table')));
  wood.anchor.set(0.5);
  const glow = new Graphics();
  for (let i = 6; i; i--)
    glow.ellipse(0, 0, 46 * i, 40 * i).fill({ color: color('--glow'), alpha: 0.028 });
  const deck = new Container();
  const pile = new Container();
  const effects = new Container();
  root.addChild(wood, glow, pile, deck);
  app.stage.addChild(root);

  const textures = new Map<string, Texture>();
  const cardSprite = (card: Card | null): Sprite => {
    const key = card ? card.effect + pip(card) : 'back';
    let texture = textures.get(key);
    if (!texture) {
      texture = Texture.from(
        card ? window.Cards.small(card.effect, pip(card)) : window.Cards.small(),
      );
      textures.set(key, texture);
    }
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.setSize(CARD.width, CARD.height);
    return sprite;
  };
  for (let i = 0; i < 4; i++) {
    const sprite = cardSprite(null);
    sprite.position.set(-i * 1.6, -i * 2.2);
    sprite.rotation = i % 2 ? 0.02 : -0.03;
    deck.addChild(sprite);
  }

  const dust = Array.from({ length: 16 }, () => {
    const dot = new Graphics()
      .circle(0, 0, 1 + Math.random() * 1.4)
      .fill({ color: color('--dust'), alpha: 0.5 });
    root.addChild(dot);
    return { dot, x: Math.random(), y: Math.random(), speed: 0.02 + Math.random() * 0.04 };
  });
  root.addChild(effects);

  let gone = false;
  let motions: Motion[] = [];
  const move = (seconds: number, step: Motion['step'], end: () => void) => {
    motions.push({ t: 0, seconds, step, end });
  };
  const at = (spot: Spot | 'deck' | 'pile'): [number, number] => {
    const [x, y] = spot === 'deck' ? DECK : spot === 'pile' ? PILE : spot;
    return [x * app.screen.width, y * app.screen.height];
  };

  const layout = () => {
    const { width, height } = app.screen;
    wood.position.set(width / 2, height / 2);
    wood.scale.set(Math.max(width / 900, height / 1130));
    glow.position.set(width / 2, height / 2);
    deck.position.set(...at('deck'));
    pile.position.set(...at('pile'));
  };

  // Smooth enough for cards and dust, and easier on a phone's battery.
  app.ticker.maxFPS = 30;
  app.ticker.add(({ deltaMS }) => {
    const dt = deltaMS / 1000;
    if (!still()) {
      glow.alpha = 0.8 + 0.2 * Math.sin(performance.now() / 700);
      for (const d of dust) {
        d.x = (d.x + d.speed * dt) % 1;
        d.y = (d.y - d.speed * 0.6 * dt + 1) % 1;
        d.dot.position.set(d.x * app.screen.width, d.y * app.screen.height);
      }
    }
    const running = motions;
    motions = [];
    for (const m of running) {
      m.t += still() ? 1 : dt / m.seconds;
      const k = Math.min(m.t, 1);
      m.step(1 - (1 - k) ** 3, k);
      if (k === 1) m.end();
      else motions.push(m);
    }
  });
  app.renderer.on('resize', layout);
  host.prepend(app.canvas);
  layout();

  // Delayed card flights can arrive after the match has left the screen.
  const lay = (card: Card) => {
    if (gone) return;
    const sprite = cardSprite(card);
    sprite.rotation = (Math.random() - 0.5) * 0.5;
    sprite.position.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
    pile.addChild(sprite);
    if (pile.children.length > 6) pile.removeChildAt(0).destroy();
  };

  return {
    lay,
    fly(card, from, to) {
      if (gone) return;
      const sprite = cardSprite(card);
      const [x, y] = at(from);
      const [u, v] = at(to);
      sprite.position.set(x, y);
      effects.addChild(sprite);
      move(
        0.42,
        (k) => {
          sprite.position.set(x + (u - x) * k, y + (v - y) * k - Math.sin(k * Math.PI) * 26);
          sprite.rotation = (1 - k) * 0.7;
        },
        () => {
          sprite.destroy();
          if (card && to === 'pile') lay(card);
        },
      );
    },
    shot(from, to, hit) {
      if (gone) return;
      const [x, y] = at(from);
      const [u, v] = at(to);
      const trail = new Graphics();
      const star = new Graphics();
      const points: number[] = [];
      for (let i = 0; i < 22; i++) {
        const angle = (i / 22) * Math.PI * 2;
        const radius = i % 2 ? 24 : 50 + ((i * 37) % 17);
        points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      star
        .poly(points)
        .fill(color(hit ? '--glow' : '--aged-paper'))
        .stroke({ width: 4, color: color('--ink'), join: 'round' })
        .poly(points.map((n) => n * 0.5))
        .fill(color(hit ? '--bone' : '--muted-ink'));
      star.position.set(u, v);
      star.scale.set(0);
      effects.addChild(trail, star);
      move(
        0.55,
        (_, k) => {
          trail.clear();
          if (k < 0.45) {
            const a = [x + (u - x) * k, y + (v - y) * k] as const;
            const far = Math.min(1, k * 2.4);
            const b = [x + (u - x) * far, y + (v - y) * far] as const;
            for (const [width, token] of [
              [6, '--ink'],
              [2.5, '--glow'],
            ] as const)
              trail
                .moveTo(...a)
                .lineTo(...b)
                .stroke({ width, color: color(token) });
          }
          star.scale.set(k < 0.3 ? 0 : Math.min(1.15, (k - 0.3) * 4));
          star.alpha = k > 0.8 ? (1 - k) * 5 : 1;
          root.x = hit && !still() && k > 0.3 && k < 0.7 ? Math.sin(k * 90) * 4 : 0;
        },
        () => {
          root.x = 0;
          trail.destroy();
          star.destroy();
        },
      );
    },
    destroy() {
      gone = true;
      app.renderer.off('resize', layout);
      app.destroy({ removeView: true }, { children: true });
      for (const texture of textures.values()) texture.destroy(true);
    },
  };
}
