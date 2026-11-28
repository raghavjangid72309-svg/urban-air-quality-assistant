import type { HourlyAqi } from '../domain/aqi/calculate';
import type { AqiLevel } from '../domain/aqi/standards';
import { summariseDays } from '../domain/forecast';
import { formatClock, formatDay, localDate } from '../domain/time';
import { describeWeather, type HourlyWeather, type WeatherForecast, type WeatherKind } from '../domain/weather';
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

/** The hours the strip covers: the AQI forecast's when there is one, else the weather's from now. */
function stripTimes(view: AirView | null, weather: WeatherForecast | null, count: number): string[] {
  if (view && view.forecast.length > 0) return view.forecast.slice(0, count).map((hour) => hour.time);
  if (!weather) return [];
  const nowHour = `${weather.current.time.slice(0, 13)}:00`;
  return weather.hourly
    .filter((hour) => hour.time >= nowHour)
    .slice(0, count)
    .map((hour) => hour.time);
}

type WeatherFields = Pick<HourCell, 'temperature' | 'weather' | 'weatherLabel' | 'isDay'>;

const NO_WEATHER: WeatherFields = { temperature: null, weather: null, weatherLabel: null, isDay: true };

function weatherFields(hour: HourlyWeather | undefined): WeatherFields {
  if (!hour) return NO_WEATHER;
  const { kind, label } = describeWeather(hour.code);
  return { temperature: hour.temperature, weather: kind, weatherLabel: label, isDay: hour.isDay };
}

function hourCell(
  time: string,
  index: number,
  weather: HourlyWeather | undefined,
  aqi: HourlyAqi | undefined,
): HourCell {
  return {
    time,
    label: index === 0 ? 'Now' : formatClock(time),
    ...weatherFields(weather),
    aqi: aqi?.value ?? null,
    level: aqi?.level ?? null,
  };
}

/**
 * Next 24 hours starting now. Uses the AQI forecast's hours when there is one
 * (they start at the current hour), otherwise the weather forecast's.
 */
export function hourlyOutlook(view: AirView | null, weather: WeatherForecast | null, count = HOURLY_COUNT): HourCell[] {
  const weatherByTime = new Map((weather?.hourly ?? []).map((hour) => [hour.time, hour]));
  const aqiByTime = new Map((view?.forecast ?? []).map((hour) => [hour.time, hour]));
  return stripTimes(view, weather, count).map((time, index) =>
    hourCell(time, index, weatherByTime.get(time), aqiByTime.get(time)),
  );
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
