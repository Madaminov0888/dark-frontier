import type { Card } from '@dark-frontier/game-domain';
import 'pixi.js/unsafe-eval';
import { Application, Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { picture, pip } from '../design/design';
import { shapeOf } from '../ui/screen';

/** A place on the table as fractions of its width and height. */
export type Spot = readonly [number, number];
const PHONE = { deck: [0.4, 0.6], pile: [0.6, 0.6], card: 58 } as const;
/** Keep the deck's place equal to `.wide #deckb` in wide.css. */
const WIDE = { deck: [0.455, 0.44], pile: [0.545, 0.44], card: 96 } as const;
/** The wide table: its middle and size as fractions of the window. */
const OVAL = { x: 0.5, y: 0.44, width: 0.76, height: 0.66 };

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

/**
 * Frames a second: normally, when a device counts as too slow for that, and at rest on such a device
 * or for somebody who asked for less motion.
 */
const SMOOTH = 30;
const STRUGGLING = 15;
const RESTING = 3;

const still = () =>
  document.documentElement.classList.contains('still') ||
  matchMedia('(prefers-reduced-motion: reduce)').matches;

export async function mountTableScene(host: HTMLElement, wide = false): Promise<TableScene> {
  const places = wide ? WIDE : PHONE;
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
  const wood = new Sprite(await Assets.load<Texture>(picture(wide ? 'planks-wide' : 'table')));
  wood.anchor.set(0.5);
  const oval = wide ? new Sprite(await Assets.load<Texture>(picture('table-wide'))) : null;
  oval?.anchor.set(0.5);
  const shadow = new Graphics();
  if (oval)
    for (let i = 5; i; i--)
      shadow.ellipse(0, 0, 480 + i * 9, 480 + i * 12).fill({ color: color('--ink'), alpha: 0.2 });
  const glow = new Graphics();
  for (let i = 6; i; i--)
    glow.ellipse(0, 0, 46 * i, 40 * i).fill({ color: color('--glow'), alpha: 0.028 });
  const deck = new Container();
  const pile = new Container();
  const effects = new Container();
  root.addChild(wood, shadow);
  if (oval) root.addChild(oval);
  root.addChild(glow, pile, deck);
  app.stage.addChild(root);

  const textures = new Map<string, Texture>();
  const cardSprite = (card: Card | null): Sprite => {
    const key = card ? card.effect + pip(card) : 'back';
    let texture = textures.get(key);
    if (!texture) {
      texture = Texture.from(
        wide
          ? window.Cards.large(card?.effect, card ? pip(card) : undefined)
          : window.Cards.small(card?.effect, card ? pip(card) : undefined),
        // Not shared: a resized window replaces this scene, and the old one destroys its textures.
        true,
      );
      textures.set(key, texture);
    }
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.setSize(places.card, places.card * 1.4);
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
    app.ticker.maxFPS = SMOOTH;
    motions.push({ t: 0, seconds, step, end });
  };
  const at = (spot: Spot | 'deck' | 'pile'): [number, number] => {
    const [x, y] = spot === 'deck' ? places.deck : spot === 'pile' ? places.pile : spot;
    return [x * app.screen.width, y * app.screen.height];
  };

  /** Cards and shots grow with the window on the wide table. */
  let size = 1;
  const layout = () => {
    const { width, height } = app.screen;
    wood.position.set(width / 2, height / 2);
    wood.scale.set(
      wide ? Math.max(width / 1920, height / 1200) : Math.max(width / 900, height / 1130),
    );
    glow.position.set(width / 2, height / 2);
    if (oval) {
      oval.position.set(width * OVAL.x, height * OVAL.y);
      oval.setSize(width * OVAL.width, height * OVAL.height);
      shadow.position.set(width * OVAL.x, height * (OVAL.y + 0.018));
      shadow.scale.set((width * OVAL.width) / 960, (height * OVAL.height) / 960);
      glow.position.copyFrom(oval.position);
      glow.scale.set(width / 700, height / 700);
      size = shapeOf(width, height).unit;
      deck.scale.set(size);
      pile.scale.set(size);
    }
    deck.position.set(...at('deck'));
    pile.position.set(...at('pile'));
  };

  // Smooth enough for cards and dust, and easier on a phone's battery.
  app.ticker.maxFPS = SMOOTH;
  // A device that cannot keep up draws the drifting dust rarely, so taps are not left waiting.
  let pace = 1000 / SMOOTH;
  let weak = false;
  app.ticker.add(({ deltaMS, elapsedMS }) => {
    if (!weak) {
      pace += (elapsedMS - pace) * 0.1;
      weak = pace > 1000 / STRUGGLING;
    }
    app.ticker.maxFPS = (weak || still()) && motions.length === 0 ? RESTING : SMOOTH;
    // Never more than a tenth of a second, so a card in flight does not jump after a rest.
    const dt = Math.min(deltaMS, 100) / 1000;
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
      sprite.scale.set(sprite.scale.x * size);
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
          star.scale.set(k < 0.3 ? 0 : Math.min(1.15, (k - 0.3) * 4) * (wide ? size * 1.4 : 1));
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
