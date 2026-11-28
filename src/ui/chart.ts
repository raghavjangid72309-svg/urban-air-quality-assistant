import { categoryFor, type HourlyAqi } from '../domain/aqi/calculate';
import type { AqiStandard } from '../domain/aqi/standards';
import type { TimeWindow } from '../domain/forecast';
import { formatClock, formatDay, formatWhen, localDate, localHour } from '../domain/time';
import { svg } from './dom';

const STEP = 12;
const LEFT = 36;
const RIGHT = 14;
const TOP = 22;
const PLOT_HEIGHT = 150;
const BOTTOM = 42;

let chartCount = 0;

type Point = readonly [x: number, y: number];

/** Rounds the axis up to a category boundary so threshold lines are meaningful. */
function axisMax(standard: AqiStandard, values: readonly number[]): number {
  const peak = Math.max(100, ...values);
  return standard.categories.find((c) => c.max >= peak)?.max ?? 500;
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toString();

/**
 * Smooth curve through the points (Catmull-Rom converted to cubic Béziers).
 * Control points are clamped to the plot so the curve never dips below zero.
 */
export function smoothPath(points: readonly Point[], minY: number, maxY: number): string {
  const [first] = points;
  if (!first) return '';
  const clampY = (y: number) => Math.min(maxY, Math.max(minY, y));
  let d = `M${fmt(first[0])} ${fmt(first[1])}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    if (!p0 || !p1 || !p2 || !p3) continue;
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, clampY(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, clampY(p2[1] - (p3[1] - p1[1]) / 6)];
    d += ` C${fmt(c1[0])} ${fmt(c1[1])} ${fmt(c2[0])} ${fmt(c2[1])} ${fmt(p2[0])} ${fmt(p2[1])}`;
  }
  return d;
}

/** Splits the series into runs of consecutive hours that have data. */
function runs(hours: readonly HourlyAqi[]): { index: number; value: number }[][] {
  const result: { index: number; value: number }[][] = [];
  let current: { index: number; value: number }[] = [];
  hours.forEach((hour, index) => {
    if (hour.value === null) {
      if (current.length > 0) result.push(current);
      current = [];
    } else {
      current.push({ index, value: hour.value });
    }
  });
  if (current.length > 0) result.push(current);
  return result;
}

export interface ChartOptions {
  readonly hours: readonly HourlyAqi[];
  readonly standard: AqiStandard;
  /** Window to highlight as the best time, if any. */
  readonly best: TimeWindow | null;
  /** Text alternative for the whole chart. */
  readonly summary: string;
  /** Local date at the place, to name days relative to it. */
  readonly today: string;
}

/** Scales and ids shared by every part of one chart. */
interface Geometry {
  readonly width: number;
  readonly height: number;
  readonly base: number;
  readonly max: number;
  readonly x: (index: number) => number;
  readonly y: (value: number) => number;
  readonly id: (name: string) => string;
}

function geometry(hours: readonly HourlyAqi[], standard: AqiStandard): Geometry {
  chartCount += 1;
  const count = chartCount;
  const base = TOP + PLOT_HEIGHT;
  const max = axisMax(
    standard,
    hours.flatMap((h) => (h.value === null ? [] : [h.value])),
  );
  return {
    width: LEFT + Math.max(1, hours.length - 1) * STEP + RIGHT,
    height: base + BOTTOM,
    base,
    max,
    x: (index) => LEFT + index * STEP,
    y: (value) => base - (Math.min(value, max) / max) * PLOT_HEIGHT,
    id: (name) => `chart-${name}-${count}`,
  };
}

/** Line gradient (one colour per AQI band, by height) and the soft area gradient. */
function gradients(geo: Geometry, standard: AqiStandard): Node {
  const stops = standard.categories
    .filter((c) => c.min < geo.max)
    .flatMap((c) => [
      svg('stop', { class: `chart-stop level-${c.level}`, offset: (c.min / geo.max).toFixed(4) }),
      svg('stop', { class: `chart-stop level-${c.level}`, offset: (Math.min(c.max, geo.max) / geo.max).toFixed(4) }),
    ]);
  return svg('defs', {}, [
    svg(
      'linearGradient',
      { id: geo.id('line'), gradientUnits: 'userSpaceOnUse', x1: 0, y1: geo.base, x2: 0, y2: TOP },
      stops,
    ),
    svg('linearGradient', { id: geo.id('area'), x1: 0, y1: 0, x2: 0, y2: 1 }, [
      svg('stop', { class: 'chart-area-top', offset: 0 }),
      svg('stop', { class: 'chart-area-bottom', offset: 1 }),
    ]),
  ]);
}

/** Category boundaries as reference lines, up to and including the top of the axis. */
function gridLines(geo: Geometry, standard: AqiStandard): Node[] {
  return standard.categories
    .filter((category) => category.max <= geo.max)
    .flatMap((category) => {
      const lineY = geo.y(category.max);
      return [
        svg('line', { class: 'chart-grid', x1: LEFT, x2: geo.width - RIGHT, y1: lineY, y2: lineY }),
        svg('text', { class: 'chart-axis', x: LEFT - 8, y: lineY + 3, 'text-anchor': 'end' }, [category.max]),
      ];
    });
}

function bestBand(geo: Geometry, hours: readonly HourlyAqi[], best: TimeWindow | null): Node[] {
  if (!best) return [];
  const startIndex = hours.findIndex((h) => h.time === best.start);
  if (startIndex < 0) return [];
  const endIndex = hours.findIndex((h) => h.time === best.end);
  const last = endIndex > startIndex ? endIndex : hours.length - 1;
  const left = geo.x(startIndex) - STEP / 2;
  return [
    svg('rect', {
      class: 'chart-best',
      x: left,
      y: TOP - 10,
      width: (last - startIndex + 1) * STEP,
      height: PLOT_HEIGHT + 10,
      rx: 6,
    }),
    svg('text', { class: 'chart-best-label', x: left + 4, y: TOP - 1 }, ['Best time']),
  ];
}

/** One smooth line and area per run of consecutive hours; isolated hours become dots. */
function series(geo: Geometry, hours: readonly HourlyAqi[]): Node[] {
  return runs(hours).flatMap((run) => {
    const points: Point[] = run.map(({ index, value }) => [geo.x(index), geo.y(value)]);
    const [first] = points;
    const last = points.at(-1);
    if (!first || !last) return [];
    if (points.length === 1) return [svg('circle', { class: 'chart-point', cx: first[0], cy: first[1], r: 3 })];
    const line = smoothPath(points, TOP, geo.base);
    return [
      svg('path', {
        class: 'chart-area',
        d: `${line} L${fmt(last[0])} ${geo.base} L${fmt(first[0])} ${geo.base} Z`,
        fill: `url(#${geo.id('area')})`,
      }),
      svg('path', { class: 'chart-line', d: line, stroke: `url(#${geo.id('line')})`, pathLength: 1 }),
    ];
  });
}

/** Pulsing marker on the current hour. */
function nowMarker(geo: Geometry, hours: readonly HourlyAqi[]): Node[] {
  const value = hours[0]?.value ?? null;
  if (value === null) return [];
  return [
    svg('circle', { class: 'chart-now-ring', cx: geo.x(0), cy: geo.y(value), r: 9 }),
    svg('circle', { class: 'chart-now', cx: geo.x(0), cy: geo.y(value), r: 4.5 }),
  ];
}

/** Clock times every six hours, and day names at midnight (and at the start, unless a day begins soon). */
function axisLabels(geo: Geometry, hours: readonly HourlyAqi[], today: string): Node[] {
  const firstMidnight = hours.findIndex((h) => localHour(h.time) === 0);
  const labelFirstDay = firstMidnight < 0 || firstMidnight >= 6;
  return hours.flatMap((hour, index) => {
    const hourOfDay = localHour(hour.time);
    const labels: Node[] = [];
    if (hourOfDay % 6 === 0) {
      labels.push(
        svg('text', { class: 'chart-axis', x: geo.x(index), y: geo.base + 18, 'text-anchor': 'middle' }, [
          formatClock(hour.time),
        ]),
      );
    }
    if (hourOfDay === 0 || (index === 0 && labelFirstDay)) {
      const day = formatDay(localDate(hour.time), today);
      const anchor = index === 0 ? 'start' : 'middle';
      labels.push(
        svg('text', { class: 'chart-day', x: geo.x(index), y: geo.base + 34, 'text-anchor': anchor }, [
          day.charAt(0).toUpperCase() + day.slice(1),
        ]),
      );
    }
    return labels;
  });
}

/** Invisible column per hour: hover highlight and a native tooltip with the value. */
function hoverTargets(geo: Geometry, { hours, standard, today }: ChartOptions): Node[] {
  return hours.map((hour, index) => {
    const label =
      hour.value === null
        ? 'no data'
        : `${standard.shortName} ${hour.value}, ${categoryFor(standard, hour.value).label}`;
    return svg(
      'rect',
      { class: 'chart-hit', x: geo.x(index) - STEP / 2, y: TOP - 10, width: STEP, height: PLOT_HEIGHT + 10 },
      [svg('title', {}, [`${formatWhen(hour.time, today)}: ${label}`])],
    );
  });
}

/**
 * Hourly AQI forecast as a smooth line whose colour follows the AQI bands, over
 * a soft area. It is exposed to assistive technology as one image with a text
 * summary; the same figures are offered as a table next to it. Each hour also
 * has a native tooltip for pointer users.
 */
export function forecastChart(options: ChartOptions): SVGSVGElement {
  const { hours, standard, best, summary, today } = options;
  const geo = geometry(hours, standard);
  return svg(
    'svg',
    {
      class: 'chart',
      viewBox: `0 0 ${geo.width} ${geo.height}`,
      width: geo.width,
      height: geo.height,
      role: 'img',
      'aria-labelledby': `${geo.id('title')} ${geo.id('desc')}`,
    },
    [
      svg('title', { id: geo.id('title') }, [`Hourly ${standard.shortName} forecast`]),
      svg('desc', { id: geo.id('desc') }, [summary]),
      gradients(geo, standard),
      ...gridLines(geo, standard),
      ...bestBand(geo, hours, best),
      ...series(geo, hours),
      ...nowMarker(geo, hours),
      ...axisLabels(geo, hours, today),
      ...hoverTargets(geo, options),
    ],
  );
}
