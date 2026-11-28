import { placeLabel, type Place } from '../../api/openMeteo';
import { getAdvice } from '../../domain/advice';
import type { AqiResult } from '../../domain/aqi/calculate';
import type { AqiStandard } from '../../domain/aqi/standards';
import { POLLUTANTS } from '../../domain/pollutants';
import type { HealthProfile } from '../../domain/profile';
import { formatClock, localDate } from '../../domain/time';
import { describeWeather, formatTemperature, type WeatherForecast } from '../../domain/weather';
import type { AirView } from '../../state/airView';
import { el, svg } from '../dom';
import { icon, weatherIcon } from '../icons';

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface HeroProps {
  readonly status: LoadStatus;
  /** Scale in use, so the empty gauge can show its bands before any data arrives. */
  readonly standard: AqiStandard;
  readonly place: Place | null;
  readonly view: AirView | null;
  readonly weather: WeatherForecast | null;
  readonly profile: HealthProfile;
  readonly error: string | null;
}

export interface HeroContent {
  /** 0 when there is no reading, otherwise the AQI level 1–6 that tints the page. */
  readonly level: number;
  readonly nodes: Node[];
}

export const HERO_HEADING_ID = 'now-title';

/* Gauge geometry: a 270° arc open at the bottom, on a 200 × 200 canvas. */
const CENTRE = 100;
const RADIUS = 84;
const START_ANGLE = 135;
const SWEEP = 270;
const BAND_GAP = 1.6;

function pointAt(angle: number): [number, number] {
  const radians = (angle * Math.PI) / 180;
  return [CENTRE + RADIUS * Math.cos(radians), CENTRE + RADIUS * Math.sin(radians)];
}

/** SVG arc path between two angles (degrees, clockwise from 3 o'clock). */
export function arcPath(from: number, to: number): string {
  const [x1, y1] = pointAt(from);
  const [x2, y2] = pointAt(to);
  const largeArc = to - from > 180 ? 1 : 0;
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/**
 * Circular AQI gauge: one coloured band per category (sized by its range), and
 * a progress arc plus knob that CSS sweeps round to the reading.
 */
export function aqiGauge(standard: AqiStandard, current: AqiResult | null): SVGSVGElement {
  const top = standard.categories.at(-1)?.max ?? 500;
  const span = top + 1;

  const bands = standard.categories.map((category, index, all) => {
    const from = START_ANGLE + (category.min / span) * SWEEP + (index === 0 ? 0 : BAND_GAP / 2);
    const to = START_ANGLE + ((category.max + 1) / span) * SWEEP - (index === all.length - 1 ? 0 : BAND_GAP / 2);
    return svg('path', { class: `gauge-band level-${category.level}`, d: arcPath(from, to) });
  });

  const fullArc = arcPath(START_ANGLE, START_ANGLE + SWEEP);
  const [knobX, knobY] = pointAt(START_ANGLE);

  const root = svg('svg', { class: 'gauge', viewBox: '0 0 200 200', focusable: 'false' }, [
    svg('path', { class: 'gauge-track', d: fullArc }),
    ...bands,
  ]);

  if (!current) {
    root.setAttribute('aria-hidden', 'true');
    return root;
  }

  const percent = Math.min(100, (current.value / top) * 100);
  root.style.setProperty('--pct', percent.toFixed(2));
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', `${standard.shortName} ${current.value} out of ${top}: ${current.category.label}`);
  root.append(
    svg('path', { class: 'gauge-progress', d: fullArc, pathLength: 100 }),
    svg('g', { class: 'gauge-knob' }, [
      svg('circle', { class: 'gauge-knob-glow', cx: knobX.toFixed(2), cy: knobY.toFixed(2), r: 13 }),
      svg('circle', { class: 'gauge-knob-dot', cx: knobX.toFixed(2), cy: knobY.toFixed(2), r: 7 }),
    ]),
  );
  return root;
}

const heading = (text: string) => el('h2', { id: HERO_HEADING_ID, class: 'hero-place', tabindex: -1 }, [text]);

function placeDetail(place: Place): string | null {
  const label = placeLabel(place);
  return label === place.name ? null : label.slice(place.name.length + 2);
}

/** Big temperature, condition, today's high and low, and the details beneath. */
export function weatherSummary(weather: WeatherForecast): HTMLElement {
  const { current } = weather;
  const { kind, label } = describeWeather(current.code);
  const today = weather.daily.find((day) => day.date === localDate(current.time));

  return el('div', { class: 'hero-weather' }, [
    el('p', { class: 'hero-temp' }, [
      el('span', { class: 'visually-hidden' }, ['Temperature ']),
      formatTemperature(current.temperature),
    ]),
    el('p', { class: 'hero-condition' }, [weatherIcon(kind, current.isDay), label]),
    today &&
      el('p', { class: 'hero-range' }, [`H ${formatTemperature(today.max)}   L ${formatTemperature(today.min)}`]),
    el('ul', { class: 'weather-stats', 'aria-label': 'Weather details' }, [
      el('li', {}, [icon('thermometer'), `Feels like ${formatTemperature(current.feelsLike)}`]),
      el('li', {}, [icon('droplet'), `Humidity ${Math.round(current.humidity)}%`]),
      el('li', {}, [icon('wind'), `Wind ${Math.round(current.windSpeed)} km/h`]),
    ]),
  ]);
}

function copy(
  place: Place,
  current: AqiResult | null,
  weather: WeatherForecast | null,
  extra: Node[] = [],
): HTMLElement {
  const detail = placeDetail(place);
  return el('div', { class: 'hero-copy' }, [
    current &&
      el('p', { class: 'live' }, [el('span', { class: 'live-dot', 'aria-hidden': 'true' }), 'Latest hourly estimate']),
    heading(place.name),
    detail && el('p', { class: 'hero-region' }, [icon('pin'), detail]),
    weather && weatherSummary(weather),
    ...extra,
  ]);
}

function emptyAqiPanel(standard: AqiStandard, state: 'idle' | 'loading', caption: string): HTMLElement {
  return el('div', { class: `hero-aqi is-${state}` }, [
    el('div', { class: 'hero-gauge' }, [
      aqiGauge(standard, null),
      el('div', { class: 'gauge-centre', 'aria-hidden': 'true' }, [
        el('span', { class: 'gauge-placeholder' }, ['--']),
        el('span', { class: 'reading-scale' }, [standard.shortName]),
      ]),
    ]),
    el('p', { class: 'gauge-caption' }, [caption]),
  ]);
}

const lede = (text: string) => el('p', { class: 'hero-lede' }, [text]);

/** No reading to show: always level 0. */
const neutral = (...nodes: Node[]): HeroContent => ({ level: 0, nodes });

function idleHero(standard: AqiStandard): HeroContent {
  return neutral(
    el('div', { class: 'hero-copy' }, [
      heading('See the air where you are'),
      lede('Live air quality and weather for any city, a 48-hour outlook, and plain advice for your day.'),
    ]),
    emptyAqiPanel(standard, 'idle', 'Search a city to see its AQI'),
  );
}

/** Gauge, category, headline advice and main pollutant for a reading. */
function aqiPanel(view: AirView, current: AqiResult, profile: HealthProfile): HTMLElement {
  const advice = getAdvice(current.category.level, profile);
  const main = POLLUTANTS[current.dominant];
  return el('div', { class: 'hero-aqi' }, [
    el('div', { class: 'hero-gauge' }, [
      aqiGauge(view.standard, current),
      el('div', { class: 'gauge-centre reading' }, [
        // The visible number may count up; assistive technology reads the stable copy.
        el('span', { class: 'reading-value', 'aria-hidden': 'true' }, [current.value]),
        el('span', { class: 'visually-hidden' }, [current.value]),
        el('span', { class: 'reading-scale' }, [view.standard.shortName]),
      ]),
    ]),
    el('p', { class: 'reading-category' }, [current.category.label]),
    el('p', { class: 'reading-verdict' }, [advice.headline]),
    el('p', { class: 'gauge-caption' }, ['Main pollutant ', el('abbr', { title: main.name }, [main.label])]),
  ]);
}

function readyHero(props: HeroProps & { place: Place; view: AirView }, current: AqiResult): HeroContent {
  const { place, view, weather, profile } = props;
  const meta = `Local time ${formatClock(view.now)}. Model estimates from Open-Meteo and the Copernicus Atmosphere Monitoring Service.`;
  return {
    level: current.category.level,
    nodes: [
      copy(place, current, weather),
      aqiPanel(view, current, profile),
      el('p', { class: 'hero-meta' }, [icon('clock'), meta]),
    ],
  };
}

/** Content laid over the city scene, for each loading state. */
export function renderHero(props: HeroProps): HeroContent {
  const { status, standard, place, view, weather, error } = props;
  if (!place) return idleHero(standard);

  if (status === 'loading') {
    return neutral(
      copy(place, null, null, [lede('Loading air quality…')]),
      emptyAqiPanel(standard, 'loading', 'Measuring the air…'),
    );
  }
  if (status === 'error') {
    const retry = el('button', { type: 'button', class: 'button', 'data-action': 'retry' }, ['Try again']);
    return neutral(copy(place, null, weather, [lede(error ?? 'Air quality could not be loaded.'), retry]));
  }

  const current = view?.current;
  if (!view || !current) {
    return neutral(
      copy(place, null, weather, [
        lede('There is not enough recent data to calculate the AQI here. Try a nearby city.'),
      ]),
    );
  }
  return readyHero({ ...props, place, view }, current);
}
