/** Small arrows between the seats, in turn order. Ported from `ring()` in the prototype. */
export interface RingSeat {
  /** Where the arrow starts and ends for this seat, in pixels. */
  from: [number, number];
  to: [number, number];
  distance: number | null;
  inReach: boolean;
  active: boolean;
}

type Point = [number, number];
type Box = readonly [number, number, number, number];

/**
 * Every arrow looks for the free space between two seats, so it never covers a face, gear or
 * health. Returns the inside of an SVG with the table's size.
 */
export function drawRing(
  width: number,
  height: number,
  seats: RingSeat[],
  taken: Box[],
  wide = false,
): string {
  const boxes: Box[] = [
    ...taken,
    ...(wide
      ? ([
          [width * 0.4, height * 0.33, width * 0.6, height * 0.55],
          [0, height * 0.71, width, height],
        ] as Box[])
      : ([
          [width / 2 - 72, height * 0.6 - 44, width / 2 + 72, height * 0.6 + 44],
          [width / 2 - 88, height - 50, width / 2 + 88, height],
        ] as Box[])),
  ];
  const free = (x: number, y: number, margin: number) =>
    x >= 12 &&
    y >= 12 &&
    x <= width - 12 &&
    y <= height - 12 &&
    !boxes.some(
      ([l, t, r, b]) => x > l - margin && x < r + margin && y > t - margin && y < b + margin,
    );

  let out = '';
  seats.forEach((seat, i) => {
    const next = seats[(i + 1) % seats.length];
    if (!next) return;
    const path = bestPath(seat.from, next.to, [width, height], free);
    if (path) out += arrow(path, seat, next);
  });
  return out;
}

/** How far an arrow bends away from the middle of the table, or towards it. */
const OUTWARD = [20, 0, 45, 75, 105];
const INWARD = [-25, -50, -75];

function bestPath(
  a: Point,
  z: Point,
  [width, height]: Point,
  free: (x: number, y: number, margin: number) => boolean,
): Point[] | null {
  const mx = (a[0] + z[0]) / 2;
  const my = (a[1] + z[1]) / 2;
  const ox = mx - width / 2;
  const oy = my - height / 2;
  const length = Math.hypot(ox, oy) || 1;
  let best: { score: number; path: Point[] } | null = null;

  // All arrows run around the table the same way, so one that dips to the middle is the last resort.
  const tries = [OUTWARD, INWARD].flatMap((bends) =>
    [11, 7, 2].map((margin) => ({ bends, margin })),
  );
  for (const { bends, margin } of tries) {
    for (const bend of bends) {
      const cx = mx + (ox / length) * bend * 2;
      const cy = my + (oy / length) * bend * 2;
      let run: Point[] = [];
      let last: Point | null = null;
      const close = () => {
        const size = (run.length - 1) * 3;
        const score = Math.min(size, 84) - Math.abs(bend) * 0.15;
        if (size >= (margin > 7 ? 26 : 16) && (!best || score > best.score))
          best = { score, path: run };
        run = [];
      };
      for (let i = 0; i <= 400; i++) {
        const t = i / 400;
        const q = 1 - t;
        const x = q * q * a[0] + 2 * q * t * cx + t * t * z[0];
        const y = q * q * a[1] + 2 * q * t * cy + t * t * z[1];
        if (last && Math.hypot(x - last[0], y - last[1]) < 3) continue;
        last = [x, y];
        if (free(x, y, margin)) run.push(last);
        else close();
      }
      close();
    }
    if ((best as object | null) !== null) break;
  }
  const found = best as { path: Point[] } | null;
  if (!found) return null;
  const extra = found.path.length - 28;
  return extra > 0 ? found.path.slice(extra >> 1, (extra >> 1) + 28) : found.path;
}

function arrow(path: Point[], seat: RingSeat, next: RingSeat): string {
  const f = (n: number) => n.toFixed(1);
  const end = path.at(-1);
  const before = path[Math.max(0, path.length - 4)];
  const middle = path[Math.floor((path.length - 1) * (path.length < 12 ? 0.2 : 0.45))];
  if (!end || !before || !middle) return '';
  const angle = (Math.atan2(end[1] - before[1], end[0] - before[0]) * 180) / Math.PI;
  const d = path.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join('');
  const badge =
    next.distance === null
      ? ''
      : `<g class="n ${next.inReach ? 'near' : ''}" transform="translate(${f(middle[0])} ${f(middle[1])})"><circle r="9.5"/><text y="5">${String(next.distance)}</text></g>`;
  return `<g class="${seat.active ? 'go' : ''}"><path class="u" d="${d}"/><path class="l" d="${d}"/><path class="h" transform="translate(${f(end[0])} ${f(end[1])}) rotate(${angle.toFixed(0)})" d="M6 0L-6-6.5L-3 0L-6 6.5Z"/>${badge}</g>`;
}
