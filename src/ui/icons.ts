import type { WeatherKind } from '../domain/weather';
import { svg } from './dom';

/** Line icons on a 24 × 24 grid, drawn with the current text colour. */
const PATHS = {
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  mask: 'M4 9c3-2 13-2 16 0v4c0 3-4 6-8 6s-8-3-8-6Z M4 10H2 M20 10h2 M8 12h8 M8 15h8',
  window: 'M4 4h16v16H4Z M12 4v16 M4 12h16',
  check: 'M5 12.5l4 4L19 7',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18Z M12 7v5l3 2',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11Z M12 7.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5Z',
  sun: 'M12 7a5 5 0 1 0 0 10a5 5 0 1 0 0-10Z M12 1.5v2 M12 20.5v2 M4.6 4.6l1.4 1.4 M18 18l1.4 1.4 M1.5 12h2 M20.5 12h2 M4.6 19.4l1.4-1.4 M18 6l1.4-1.4',
  moon: 'M20.5 13.6A8.5 8.5 0 1 1 10.4 3.5a6.6 6.6 0 0 0 10.1 10.1Z',
  cloud: 'M17.5 19H8a5 5 0 1 1 1.2-9.9A6 6 0 0 1 20.8 11a4 4 0 0 1-3.3 8Z',
  partly:
    'M8 2.5v1.2 M3.3 4.8l.9.9 M2 9.5h1.2 M12.7 4.8l-.9.9 M5.3 11.4A3.3 3.3 0 1 1 10.9 7.4 M18 20H9.5a4 4 0 1 1 .9-7.9 5 5 0 0 1 9.2 1.4A3.3 3.3 0 0 1 18 20Z',
  'partly-night':
    'M10.5 3.2a4 4 0 0 0 4.6 5.1 4.2 4.2 0 0 1-6.3 3.3 M18 20H9.5a4 4 0 1 1 .9-7.9 5 5 0 0 1 9.2 1.4A3.3 3.3 0 0 1 18 20Z',
  rain: 'M16.5 14H7.5a4 4 0 1 1 1-7.9 5 5 0 0 1 9.6 1.6A3.2 3.2 0 0 1 16.5 14Z M8.5 17.5l-1 3 M12.5 17.5l-1 3 M16.5 17.5l-1 3',
  snow: 'M16.5 14H7.5a4 4 0 1 1 1-7.9 5 5 0 0 1 9.6 1.6A3.2 3.2 0 0 1 16.5 14Z M8 18h.01 M12 20.5h.01 M16 18h.01',
  thunder: 'M16.5 13.5H7.5a4 4 0 1 1 1-7.9 5 5 0 0 1 9.6 1.6A3.2 3.2 0 0 1 16.5 13.5Z M12.5 13.5l-2.5 4h4l-2.5 4.5',
  fog: 'M4 8h16 M2 12h20 M5 16h14 M8 20h8',
  droplet: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z',
  wind: 'M3 8.5h10.5a3 3 0 1 0-3-3 M3 12.5h15.5a3 3 0 1 1-3 3 M3 16.5h7',
  thermometer: 'M14 14.6V4.5a2 2 0 1 0-4 0v10.1a4 4 0 1 0 4 0Z M12 11v6',
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, className = 'icon'): SVGSVGElement {
  return svg('svg', { class: className, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, [
    svg('path', { d: PATHS[name] }),
  ]);
}

/** Icon for a kind of weather, with night variants for clear and partly cloudy skies. */
export function weatherIconName(kind: WeatherKind, isDay: boolean): IconName {
  switch (kind) {
    case 'clear':
      return isDay ? 'sun' : 'moon';
    case 'partly':
      return isDay ? 'partly' : 'partly-night';
    case 'cloudy':
      return 'cloud';
    case 'fog':
      return 'fog';
    case 'drizzle':
    case 'rain':
      return 'rain';
    case 'snow':
      return 'snow';
    case 'thunder':
      return 'thunder';
  }
}

export function weatherIcon(kind: WeatherKind, isDay: boolean, className = 'icon'): SVGSVGElement {
  return icon(weatherIconName(kind, isDay), className);
}
