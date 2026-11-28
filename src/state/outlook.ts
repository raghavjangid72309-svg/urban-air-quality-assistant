import type { AqiLevel } from '../domain/aqi/standards';
import { summariseDays } from '../domain/forecast';
import { formatClock, formatDay, localDate } from '../domain/time';
import { describeWeather, type WeatherForecast, type WeatherKind } from '../domain/weather';
import type { AirView } from './airView';

/** One column of the hourly strip: weather and AQI for the same local hour. */
export interface HourCell {
  readonly time: string;
  readonly label: string;
  readonly temperature: number | null;
  readonly weather: WeatherKind | null;
  readonly weatherLabel: string | null;
  readonly isDay: boolean;
  readonly aqi: number | null;
  readonly level: AqiLevel | null;
}

/** One row of the 7-day list. */
export interface DayRow {
  readonly date: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly weather: WeatherKind;
  readonly weatherLabel: string;
  readonly rainChance: number | null;
  /** Worst hourly AQI that day, where the air quality forecast reaches. */
  readonly aqiPeak: number | null;
  readonly aqiLevel: AqiLevel | null;
}

export const HOURLY_COUNT = 24;

/** "Today", "Tomorrow", then short weekday names. */
export function dayLabel(date: string, today: string): string {
  const day = formatDay(date, today);
  if (day === 'today' || day === 'tomorrow' || day === 'yesterday') return day.charAt(0).toUpperCase() + day.slice(1);
  return day.slice(0, 3);
}

/**
 * Next 24 hours starting now. Uses the AQI forecast's hours when there is one
 * (they start at the current hour), otherwise the weather forecast's.
 */
export function hourlyOutlook(view: AirView | null, weather: WeatherForecast | null, count = HOURLY_COUNT): HourCell[] {
  const weatherByTime = new Map((weather?.hourly ?? []).map((hour) => [hour.time, hour]));

  let times: string[];
  if (view && view.forecast.length > 0) {
    times = view.forecast.slice(0, count).map((hour) => hour.time);
  } else if (weather) {
    const nowHour = `${weather.current.time.slice(0, 13)}:00`;
    times = weather.hourly.filter((hour) => hour.time >= nowHour).slice(0, count).map((hour) => hour.time);
  } else {
    return [];
  }

  const aqiByTime = new Map((view?.forecast ?? []).map((hour) => [hour.time, hour]));
  return times.map((time, index) => {
    const w = weatherByTime.get(time);
    const a = aqiByTime.get(time);
    const description = w ? describeWeather(w.code) : null;
    return {
      time,
      label: index === 0 ? 'Now' : formatClock(time),
      temperature: w?.temperature ?? null,
      weather: description?.kind ?? null,
      weatherLabel: description?.label ?? null,
      isDay: w?.isDay ?? true,
      aqi: a?.value ?? null,
      level: a?.level ?? null,
    };
  });
}

/** Seven-day weather, with the AQI peak for the days the air forecast covers. */
export function dailyOutlook(view: AirView | null, weather: WeatherForecast | null): DayRow[] {
  if (!weather) return [];
  const today = view?.today ?? localDate(weather.current.time);
  const peaks = new Map(summariseDays(view?.forecast ?? []).map((day) => [day.date, day.worst]));

  return weather.daily
    .filter((day) => day.date >= today)
    .map((day) => {
      const description = describeWeather(day.code);
      const peak = peaks.get(day.date);
      return {
        date: day.date,
        label: dayLabel(day.date, today),
        min: day.min,
        max: day.max,
        weather: description.kind,
        weatherLabel: description.label,
        rainChance: day.rainChance,
        aqiPeak: peak?.value ?? null,
        aqiLevel: peak?.level ?? null,
      };
    });
}
