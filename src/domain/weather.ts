/** Current conditions at a place, from the Open-Meteo forecast model. */
export interface CurrentWeather {
  /** Local time of the observation, `YYYY-MM-DDTHH:mm`. */
  readonly time: string;
  /** °C */
  readonly temperature: number;
  /** °C, accounting for humidity and wind. */
  readonly feelsLike: number;
  /** % */
  readonly humidity: number;
  /** km/h at 10 m. */
  readonly windSpeed: number;
  /** % of the sky covered. */
  readonly cloudCover: number;
  /** WMO weather interpretation code. */
  readonly code: number;
  readonly isDay: boolean;
}

export interface HourlyWeather {
  /** Local time, `YYYY-MM-DDTHH:mm`. */
  readonly time: string;
  readonly temperature: number;
  readonly code: number;
  readonly isDay: boolean;
}

export interface DailyWeather {
  /** Local date, `YYYY-MM-DD`. */
  readonly date: string;
  readonly min: number;
  readonly max: number;
  readonly code: number;
  /** Highest chance of precipitation that day, %, when known. */
  readonly rainChance: number | null;
}

export interface WeatherForecast {
  readonly current: CurrentWeather;
  readonly hourly: readonly HourlyWeather[];
  readonly daily: readonly DailyWeather[];
}

/** The broad kind of weather, which drives the illustrated scene and icons. */
export type WeatherKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunder';

export interface WeatherDescription {
  readonly kind: WeatherKind;
  readonly label: string;
}

/** WMO code table (as used by Open-Meteo), grouped into scene kinds. */
const CODES: readonly (readonly [codes: readonly number[], kind: WeatherKind, label: string])[] = [
  [[0], 'clear', 'Clear sky'],
  [[1], 'partly', 'Mainly clear'],
  [[2], 'partly', 'Partly cloudy'],
  [[3], 'cloudy', 'Overcast'],
  [[45, 48], 'fog', 'Fog'],
  [[51, 53, 55, 56, 57], 'drizzle', 'Drizzle'],
  [[61, 63, 65, 66, 67], 'rain', 'Rain'],
  [[80, 81, 82], 'rain', 'Rain showers'],
  [[71, 73, 75, 77], 'snow', 'Snow'],
  [[85, 86], 'snow', 'Snow showers'],
  [[95, 96, 99], 'thunder', 'Thunderstorm'],
];

export function describeWeather(code: number): WeatherDescription {
  const match = CODES.find(([codes]) => codes.includes(code));
  return match ? { kind: match[1], label: match[2] } : { kind: 'cloudy', label: 'Cloudy' };
}

/** "17°" */
export function formatTemperature(celsius: number): string {
  return `${Math.round(celsius)}°`;
}
