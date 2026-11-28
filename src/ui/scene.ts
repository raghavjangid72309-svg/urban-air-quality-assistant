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

interface CloudSpec {
  readonly className: string;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  /** Seconds for one crossing. */
  readonly seconds: number;
  /** Negative start offset, so clouds begin part-way across. */
  readonly delay: number;
}

const HIGH_CLOUDS: readonly CloudSpec[] = [
  { className: 'cloud', x: 90, y: 40, scale: 0.9, seconds: 70, delay: -10 },
  { className: 'cloud', x: 430, y: 92, scale: 0.6, seconds: 95, delay: -55 },
  { className: 'cloud extra', x: 260, y: 22, scale: 0.7, seconds: 80, delay: -38 },
  { className: 'cloud extra', x: 560, y: 118, scale: 0.8, seconds: 110, delay: -80 },
];

const LOW_CLOUDS: readonly CloudSpec[] = [
  { className: 'cloud storm', x: 20, y: 10, scale: 1.4, seconds: 60, delay: -12 },
  { className: 'cloud storm', x: 330, y: 44, scale: 1.1, seconds: 75, delay: -48 },
  { className: 'cloud storm', x: 560, y: 0, scale: 1.2, seconds: 68, delay: -30 },
];

const SUN_POSITION = 'translate(650 82)';

function setVars(node: Element & ElementCSSInlineStyle, values: Record<string, string>): void {
  for (const [name, value] of Object.entries(values)) node.style.setProperty(name, value);
}

/** A puffy cloud made of overlapping circles on a flat base. */
function cloud(spec: CloudSpec): SVGGElement {
  const group = svg('g', { class: spec.className }, [
    svg('g', { class: 'cloud-shape' }, [
      svg('circle', { cx: 30, cy: 34, r: 22 }),
      svg('circle', { cx: 58, cy: 22, r: 28 }),
      svg('circle', { cx: 88, cy: 32, r: 22 }),
      svg('circle', { cx: 108, cy: 40, r: 15 }),
      svg('rect', { x: 14, y: 38, width: 102, height: 18, rx: 9 }),
    ]),
  ]);
  setVars(group, {
    '--x': `${spec.x}px`,
    '--y': `${spec.y}px`,
    '--s': String(spec.scale),
    '--duration': `${spec.seconds}s`,
    '--delay': `${spec.delay}s`,
  });
  return group;
}

function gradients(id: (name: string) => string): SVGDefsElement {
  return svg('defs', {}, [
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
  ]);
}

function stars(random: () => number): SVGGElement {
  const points = Array.from({ length: 34 }, () => {
    const star = svg('circle', {
      class: 'star',
      cx: (random() * WIDTH).toFixed(1),
      cy: (random() * 170).toFixed(1),
      r: (0.6 + random() * 1.3).toFixed(2),
    });
    setVars(star, { '--delay': `${(-random() * 4).toFixed(2)}s` });
    return star;
  });
  return svg('g', { class: 'stars' }, points);
}

function sun(glow: string): SVGGElement {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * Math.PI) / 6;
    return svg('line', {
      x1: (Math.cos(angle) * 44).toFixed(1),
      y1: (Math.sin(angle) * 44).toFixed(1),
      x2: (Math.cos(angle) * 58).toFixed(1),
      y2: (Math.sin(angle) * 58).toFixed(1),
    });
  });
  return svg('g', { class: 'sun', transform: SUN_POSITION }, [
    svg('circle', { class: 'sun-glow', r: 90, fill: glow }),
    svg('g', { class: 'sun-rays' }, rays),
    svg('circle', { class: 'sun-core', r: 32 }),
  ]);
}

function moon(glow: string): SVGGElement {
  return svg('g', { class: 'moon', transform: SUN_POSITION }, [
    svg('circle', { class: 'moon-glow', r: 64, fill: glow }),
    svg('circle', { class: 'moon-core', r: 26 }),
    svg('circle', { class: 'crater', cx: -8, cy: -6, r: 5 }),
    svg('circle', { class: 'crater', cx: 9, cy: 7, r: 3.5 }),
    svg('circle', { class: 'crater', cx: 6, cy: -12, r: 2.5 }),
  ]);
}

function rain(random: () => number): SVGGElement {
  const drops = Array.from({ length: 70 }, () => {
    const drop = svg('line', { class: 'drop', x1: 0, y1: 0, x2: -4, y2: 14 });
    setVars(drop, {
      '--x': `${(random() * (WIDTH + 80)).toFixed(0)}px`,
      '--y': `${(random() * HEIGHT).toFixed(0)}px`,
      '--duration': `${(0.55 + random() * 0.45).toFixed(2)}s`,
      '--delay': `${(-random() * 1).toFixed(2)}s`,
    });
    return drop;
  });
  return svg('g', { class: 'rain' }, drops);
}

function snow(random: () => number): SVGGElement {
  const flakes = Array.from({ length: 46 }, () => {
    const flake = svg('circle', { class: 'flake', cx: 0, cy: 0, r: (1.5 + random() * 2).toFixed(1) });
    setVars(flake, {
      '--x': `${(random() * WIDTH).toFixed(0)}px`,
      '--y': `${(random() * HEIGHT).toFixed(0)}px`,
      '--duration': `${(5 + random() * 5).toFixed(1)}s`,
      '--delay': `${(-random() * 10).toFixed(1)}s`,
      '--sway': `${(10 + random() * 24).toFixed(0)}px`,
    });
    return flake;
  });
  return svg('g', { class: 'snow' }, flakes);
}

function birds(): SVGGElement {
  const flock = [0, 1, 2].map((i) => {
    const bird = svg('path', { class: 'bird', d: 'M0 0 q5 -5 10 0 q5 -5 10 0' });
    setVars(bird, { '--y': `${70 + i * 16}px`, '--delay': `${-i * 1.2}s` });
    return bird;
  });
  return svg('g', { class: 'birds' }, flock);
}

function trees(random: () => number): SVGGElement {
  const row = Array.from({ length: 11 }, (_, i) => {
    const x = 20 + i * 72 + random() * 30;
    const r = 9 + random() * 7;
    return svg('g', { class: 'tree' }, [
      svg('rect', { class: 'trunk', x: x - 1.5, y: GROUND - 6, width: 3, height: 12 }),
      svg('circle', { class: 'crown', cx: x, cy: GROUND - 6 - r * 0.7, r: r.toFixed(1) }),
    ]);
  });
  return svg('g', { class: 'trees' }, row);
}

/** A wide band of smog; CSS sets its opacity from the AQI level. */
function smog(className: string, top: number, fill: string): SVGRectElement {
  return svg('rect', {
    class: `smog ${className}`,
    x: -WIDTH / 2,
    y: top,
    width: WIDTH * 2,
    height: HEIGHT - top,
    fill,
  });
}

function fog(): SVGGElement {
  return svg('g', { class: 'fog' }, [
    svg('rect', { class: 'fog-band', x: -WIDTH, y: 170, width: WIDTH * 3, height: 46, rx: 23 }),
    svg('rect', { class: 'fog-band', x: -WIDTH, y: 236, width: WIDTH * 3, height: 54, rx: 27 }),
  ]);
}

/** Builds the scene, back to front. Call {@link updateScene} to change what it shows. */
export function createCityScene(seed = 11): HTMLElement {
  const random = seededRandom(seed);
  const id = (name: string) => `scene-${name}-${seed}`;
  const glow = `url(#${id('glow')})`;
  const smogFill = `url(#${id('smog')})`;

  // Built in a fixed order so the seeded random sequence, and so the picture, never changes.
  const layers = [
    gradients(id),
    svg('rect', { class: 'sky', width: WIDTH, height: HEIGHT, fill: `url(#${id('sky')})` }),
    stars(random),
    sun(glow),
    moon(glow),
    svg('g', { class: 'clouds clouds-high' }, HIGH_CLOUDS.map(cloud)),
    birds(),
    skylineLayer(random, 'back', { minHeight: 110, maxHeight: 210, minWidth: 34, maxWidth: 70, gap: 0 }, false),
    smog('smog-far', 60, smogFill),
    skylineLayer(random, 'mid', { minHeight: 70, maxHeight: 165, minWidth: 30, maxWidth: 62, gap: 6 }, true),
    skylineLayer(random, 'front', { minHeight: 40, maxHeight: 115, minWidth: 34, maxWidth: 74, gap: 14 }, true),
    svg('path', { class: 'ground', d: `M0 ${GROUND} Q200 ${GROUND - 6} 400 ${GROUND} T800 ${GROUND} V${HEIGHT} H0 Z` }),
    trees(random),
    smog('smog-near', 140, smogFill),
    svg('g', { class: 'clouds clouds-low' }, LOW_CLOUDS.map(cloud)),
    fog(),
    rain(random),
    snow(random),
    svg('rect', { class: 'flash', width: WIDTH, height: HEIGHT }),
  ];

  const art = svg(
    'svg',
    {
      class: 'scene-art',
      viewBox: `0 0 ${WIDTH} ${HEIGHT}`,
      preserveAspectRatio: 'xMaxYMax slice',
      focusable: 'false',
    },
    layers,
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
