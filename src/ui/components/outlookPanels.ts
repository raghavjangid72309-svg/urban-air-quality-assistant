import { formatTemperature } from '../../domain/weather';
import type { DayRow, HourCell } from '../../state/outlook';
import { el } from '../dom';
import { icon, weatherIcon } from '../icons';

/**
 * The next 24 hours as a scrolling strip: time, weather, temperature and the
 * AQI for that hour, side by side.
 */
export function renderHourly(cells: readonly HourCell[]): Node[] {
  if (cells.length === 0) {
    return [el('p', { class: 'empty' }, ['The hour-by-hour outlook appears here once you choose a place.'])];
  }

  const items = cells.map((cell, index) =>
    el('li', { class: `hour${index === 0 ? ' is-now' : ''}` }, [
      el('span', { class: 'hour-time' }, [cell.label]),
      cell.weather ? weatherIcon(cell.weather, cell.isDay, 'icon hour-icon') : el('span', { class: 'hour-icon' }),
      cell.weatherLabel && el('span', { class: 'visually-hidden' }, [cell.weatherLabel]),
      el('span', { class: 'hour-temp' }, [cell.temperature === null ? '–' : formatTemperature(cell.temperature)]),
      cell.aqi === null
        ? el('span', { class: 'hour-aqi' }, ['–'])
        : el('span', { class: `hour-aqi level-${cell.level ?? 0}` }, [
            el('span', { class: 'visually-hidden' }, ['AQI ']),
            cell.aqi,
          ]),
    ]),
  );

  return [
    el(
      'div',
      { class: 'hourly-scroll', tabindex: 0, role: 'region', 'aria-label': 'Hourly forecast, scrolls sideways' },
      [el('ol', { class: 'hourly' }, items)],
    ),
  ];
}

/** Seven-day list in the style of a weather app, with a temperature range bar per day. */
export function renderDaily(rows: readonly DayRow[]): Node[] {
  if (rows.length === 0) {
    return [el('p', { class: 'empty' }, ['The week ahead appears here once you choose a place.'])];
  }

  const lowest = Math.min(...rows.map((r) => r.min));
  const highest = Math.max(...rows.map((r) => r.max));
  const span = Math.max(1, highest - lowest);

  const items = rows.map((row) => {
    const fill = el('span', { class: 'range-fill' });
    fill.style.setProperty('--from', (((row.min - lowest) / span) * 100).toFixed(1));
    fill.style.setProperty('--to', (((row.max - lowest) / span) * 100).toFixed(1));

    return el('li', { class: 'day' }, [
      el('span', { class: 'day-name' }, [row.label]),
      el('span', { class: 'day-weather' }, [
        weatherIcon(row.weather, true, 'icon day-icon'),
        el('span', { class: 'visually-hidden' }, [row.weatherLabel]),
        row.rainChance !== null &&
          row.rainChance >= 20 &&
          el('span', { class: 'day-rain' }, [`${Math.round(row.rainChance)}%`]),
      ]),
      el('span', { class: 'day-min' }, [
        el('span', { class: 'visually-hidden' }, ['Low ']),
        formatTemperature(row.min),
      ]),
      el('span', { class: 'range', 'aria-hidden': 'true' }, [fill]),
      el('span', { class: 'day-max' }, [
        el('span', { class: 'visually-hidden' }, ['High ']),
        formatTemperature(row.max),
      ]),
      row.aqiPeak === null
        ? el('span', { class: 'day-aqi' })
        : el('span', { class: `day-aqi level-${row.aqiLevel ?? 0}` }, [`AQI ${row.aqiPeak}`]),
    ]);
  });

  return [
    el('ul', { class: 'daily' }, items),
    el('p', { class: 'daily-note' }, [
      icon('clock'),
      'AQI shows the worst hour of each day the air quality forecast covers.',
    ]),
  ];
}
