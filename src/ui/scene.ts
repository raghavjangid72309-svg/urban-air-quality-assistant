import type { WeatherKind } from '../domain/weather';
import { el, svg } from './dom';

/*
 * Illustrated city scene for the hero card.
 *
 * The artwork is generated once from a fixed seed (so it looks the same on
 * every visit) and never rebuilt. What it shows (day or night, the weather,
 * and how much smog hangs over the city) is switched with data attributes on
 * the root, and CSS does the rest, including all animation.
 */

const WIDTH = 800;
const HEIGHT = 360;
const GROUND = 326;

export interface SceneState {
  readonly weather: WeatherKind;
  readonly isDay: boolean;
  /** AQI level 0–6; 0 means no reading. Drives smog density and colour. */
  readonly level: number;
}

/** Small deterministic PRNG (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

type Roof = 'flat' | 'step' | 'antenna' | 'dome' | 'slant';

interface Building {
  readonly x: number;
  readonly width: number;
  readonly top: number;
  readonly roof: Roof;
}

interface LayerSpec {
  readonly minHeight: number;
  readonly maxHeight: number;
  readonly minWidth: number;
  readonly maxWidth: number;
  readonly gap: number;
}

const ROOFS: readonly Roof[] = ['flat', 'flat', 'step', 'antenna', 'dome', 'slant'];

export function layoutBuildings(random: () => number, spec: LayerSpec): Building[] {
  const buildings: Building[] = [];
  let x = -10;
  while (x < WIDTH + 10) {
    const width = Math.round(spec.minWidth + random() * (spec.maxWidth - spec.minWidth));
    const height = Math.round(spec.minHeight + random() * (spec.maxHeight - spec.minHeight));
    const roof = ROOFS[Math.floor(random() * ROOFS.length)] ?? 'flat';
    buildings.push({ x, width, top: GROUND - height, roof });
    x += width + Math.round(random() * spec.gap);
  }
  return buildings;
}

/** Outline of one building, from bottom-left round to bottom-right. */
function buildingPath({ x, width, top, roof }: Building): string {
  const right = x + width;
  const mid = x + width / 2;
  let crown: string;
  switch (roof) {
    case 'step':
      crown = `L${x} ${top + 10} L${x + width * 0.25} ${top + 10} L${x + width * 0.25} ${top} L${x + width * 0.75} ${top} L${x + width * 0.75} ${top + 10} L${right} ${top + 10}`;
      break;
    case 'antenna':
      crown = `L${x} ${top} L${mid - 1.5} ${top} L${mid - 1.5} ${top - 22} L${mid + 1.5} ${top - 22} L${mid + 1.5} ${top} L${right} ${top}`;
      break;
    case 'dome':
      crown = `L${x} ${top} A${width / 2} ${Math.min(18, width / 3)} 0 0 1 ${right} ${top}`;
      break;
    case 'slant':
      crown = `L${x} ${top + 14} L${right} ${top}`;
      break;
    case 'flat':
      crown = `L${x} ${top} L${right} ${top}`;
      break;
  }
  return `M${x} ${GROUND} ${crown} L${right} ${GROUND} Z`;
}

/** Window grid for a building; roughly a third are lit at night, a few flicker. */
function windows(random: () => number, building: Building): SVGRectElement[] {
  if (building.width < 22) return [];
  const columns = Math.floor((building.width - 8) / 9);
  const firstY = building.top + (building.roof === 'step' ? 18 : 12);
  const rects: SVGRectElement[] = [];
  for (let y = firstY; y < GROUND - 10; y += 12) {
    for (let c = 0; c < columns; c += 1) {
      const roll = random();
      const lit = roll < 0.35;
      const flicker = lit && roll < 0.04;
      rects.push(
        svg('rect', {
          class: `window${lit ? ' lit' : ''}${flicker ? ' flicker' : ''}`,
          x: building.x + 6 + c * 9,
          y,
          width: 4,
          height: 6,
          rx: 1,
        }),
      );
    }
  }
  return rects;
}

function skylineLayer(random: () => number, name: string, spec: LayerSpec, withWindows: boolean): SVGGElement {
  const buildings = layoutBuildings(random, spec);
  return svg('g', { class: `skyline skyline-${name}` }, [
    svg('path', { class: 'building', d: buildings.map(buildingPath).join(' ') }),
    ...(withWindows ? buildings.flatMap((b) => windows(random, b)) : []),
  ]);
}

/** A puffy cloud made of overlapping circles on a flat base. */
function cloud(className: string, x: number, y: number, scale: number, seconds: number, delay: number): SVGGElement {
  const group = svg('g', { class: className }, [
    svg('g', { class: 'cloud-shape' }, [
      svg('circle', { cx: 30, cy: 34, r: 22 }),
      svg('circle', { cx: 58, cy: 22, r: 28 }),
      svg('circle', { cx: 88, cy: 32, r: 22 }),
      svg('circle', { cx: 108, cy: 40, r: 15 }),
      svg('rect', { x: 14, y: 38, width: 102, height: 18, rx: 9 }),
    ]),
  ]);
  group.style.setProperty('--x', `${x}px`);
  group.style.setProperty('--y', `${y}px`);
  group.style.setProperty('--s', String(scale));
  group.style.setProperty('--duration', `${seconds}s`);
  group.style.setProperty('--delay', `${delay}s`);
  return group;
}

function randomVars(node: Element & ElementCSSInlineStyle, values: Record<string, string>): void {
  for (const [name, value] of Object.entries(values)) node.style.setProperty(name, value);
}

/** Builds the scene. Call {@link updateScene} to change what it shows. */
export function createCityScene(seed = 11): HTMLElement {
  const random = seededRandom(seed);
  const id = (name: string) => `scene-${name}-${seed}`;

  const stars = Array.from({ length: 34 }, () => {
    const star = svg('circle', {
      class: 'star',
      cx: (random() * WIDTH).toFixed(1),
      cy: (random() * 170).toFixed(1),
      r: (0.6 + random() * 1.3).toFixed(2),
    });
    randomVars(star, { '--delay': `${(-random() * 4).toFixed(2)}s` });
    return star;
  });

  const rays = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * Math.PI) / 6;
    return svg('line', {
      x1: (Math.cos(angle) * 44).toFixed(1),
      y1: (Math.sin(angle) * 44).toFixed(1),
      x2: (Math.cos(angle) * 58).toFixed(1),
      y2: (Math.sin(angle) * 58).toFixed(1),
    });
  });

  const drops = Array.from({ length: 70 }, () => {
    const drop = svg('line', { class: 'drop', x1: 0, y1: 0, x2: -4, y2: 14 });
    randomVars(drop, {
      '--x': `${(random() * (WIDTH + 80)).toFixed(0)}px`,
      '--y': `${(random() * HEIGHT).toFixed(0)}px`,
      '--duration': `${(0.55 + random() * 0.45).toFixed(2)}s`,
      '--delay': `${(-random() * 1).toFixed(2)}s`,
    });
    return drop;
  });

  const flakes = Array.from({ length: 46 }, () => {
    const flake = svg('circle', { class: 'flake', cx: 0, cy: 0, r: (1.5 + random() * 2).toFixed(1) });
    randomVars(flake, {
      '--x': `${(random() * WIDTH).toFixed(0)}px`,
      '--y': `${(random() * HEIGHT).toFixed(0)}px`,
      '--duration': `${(5 + random() * 5).toFixed(1)}s`,
      '--delay': `${(-random() * 10).toFixed(1)}s`,
      '--sway': `${(10 + random() * 24).toFixed(0)}px`,
    });
    return flake;
  });

  const birds = [0, 1, 2].map((i) => {
    const bird = svg('path', { class: 'bird', d: 'M0 0 q5 -5 10 0 q5 -5 10 0' });
    randomVars(bird, { '--y': `${70 + i * 16}px`, '--delay': `${-i * 1.2}s` });
    return bird;
  });

  const trees = Array.from({ length: 11 }, (_, i) => {
    const x = 20 + i * 72 + random() * 30;
    const r = 9 + random() * 7;
    return svg('g', { class: 'tree' }, [
      svg('rect', { class: 'trunk', x: x - 1.5, y: GROUND - 6, width: 3, height: 12 }),
      svg('circle', { class: 'crown', cx: x, cy: GROUND - 6 - r * 0.7, r: r.toFixed(1) }),
    ]);
  });

  const art = svg(
    'svg',
    { class: 'scene-art', viewBox: `0 0 ${WIDTH} ${HEIGHT}`, preserveAspectRatio: 'xMaxYMax slice', focusable: 'false' },
    [
      svg('defs', {}, [
        svg('linearGradient', { id: id('sky'), x1: 0, y1: 0, x2: 0, y2: 1 }, [
          svg('stop', { class: 'sky-top', offset: 0 }),
          svg('stop', { class: 'sky-bottom', offset: 1 }),
        ]),
        svg('radialGradient', { id: id('glow') }, [
          svg('stop', { class: 'glow-in', offset: 0 }),
          svg('stop', { class: 'glow-out', offset: 1 }),
        ]),
        svg('linearGradient', { id: id('smog'), x1: 0, y1: 0, x2: 0, y2: 1 }, [
          svg('stop', { class: 'smog-clear', offset: 0 }),
          svg('stop', { class: 'smog-thick', offset: 0.65 }),
          svg('stop', { class: 'smog-thick', offset: 1 }),
        ]),
      ]),
      svg('rect', { class: 'sky', width: WIDTH, height: HEIGHT, fill: `url(#${id('sky')})` }),
      svg('g', { class: 'stars' }, stars),
      svg('g', { class: 'sun', transform: 'translate(650 82)' }, [
        svg('circle', { class: 'sun-glow', r: 90, fill: `url(#${id('glow')})` }),
        svg('g', { class: 'sun-rays' }, rays),
        svg('circle', { class: 'sun-core', r: 32 }),
      ]),
      svg('g', { class: 'moon', transform: 'translate(650 82)' }, [
        svg('circle', { class: 'moon-glow', r: 64, fill: `url(#${id('glow')})` }),
        svg('circle', { class: 'moon-core', r: 26 }),
        svg('circle', { class: 'crater', cx: -8, cy: -6, r: 5 }),
        svg('circle', { class: 'crater', cx: 9, cy: 7, r: 3.5 }),
        svg('circle', { class: 'crater', cx: 6, cy: -12, r: 2.5 }),
      ]),
      svg('g', { class: 'clouds clouds-high' }, [
        cloud('cloud', 90, 40, 0.9, 70, -10),
        cloud('cloud', 430, 92, 0.6, 95, -55),
        cloud('cloud extra', 260, 22, 0.7, 80, -38),
        cloud('cloud extra', 560, 118, 0.8, 110, -80),
      ]),
      svg('g', { class: 'birds' }, birds),
      skylineLayer(random, 'back', { minHeight: 110, maxHeight: 210, minWidth: 34, maxWidth: 70, gap: 0 }, false),
      svg('rect', { class: 'smog smog-far', x: -WIDTH / 2, y: 60, width: WIDTH * 2, height: HEIGHT - 60, fill: `url(#${id('smog')})` }),
      skylineLayer(random, 'mid', { minHeight: 70, maxHeight: 165, minWidth: 30, maxWidth: 62, gap: 6 }, true),
      skylineLayer(random, 'front', { minHeight: 40, maxHeight: 115, minWidth: 34, maxWidth: 74, gap: 14 }, true),
      svg('path', { class: 'ground', d: `M0 ${GROUND} Q200 ${GROUND - 6} 400 ${GROUND} T800 ${GROUND} V${HEIGHT} H0 Z` }),
      svg('g', { class: 'trees' }, trees),
      svg('rect', { class: 'smog smog-near', x: -WIDTH / 2, y: 140, width: WIDTH * 2, height: HEIGHT - 140, fill: `url(#${id('smog')})` }),
      svg('g', { class: 'clouds clouds-low' }, [
        cloud('cloud storm', 20, 10, 1.4, 60, -12),
        cloud('cloud storm', 330, 44, 1.1, 75, -48),
        cloud('cloud storm', 560, 0, 1.2, 68, -30),
      ]),
      svg('g', { class: 'fog' }, [
        svg('rect', { class: 'fog-band', x: -WIDTH, y: 170, width: WIDTH * 3, height: 46, rx: 23 }),
        svg('rect', { class: 'fog-band', x: -WIDTH, y: 236, width: WIDTH * 3, height: 54, rx: 27 }),
      ]),
      svg('g', { class: 'rain' }, drops),
      svg('g', { class: 'snow' }, flakes),
      svg('rect', { class: 'flash', width: WIDTH, height: HEIGHT }),
    ],
  );

  const root = el('div', { class: 'scene', 'aria-hidden': 'true' }, [art]);
  updateScene(root, { weather: 'partly', isDay: true, level: 0 });
  return root;
}

/** Switches what the scene shows; CSS animates the change. */
export function updateScene(root: HTMLElement, state: SceneState): void {
  root.dataset.weather = state.weather;
  root.dataset.time = state.isDay ? 'day' : 'night';
  root.dataset.level = String(Math.max(0, Math.min(6, Math.round(state.level))));
}
