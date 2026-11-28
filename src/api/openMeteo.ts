import type { PollutantId, PollutantSeries } from '../domain/pollutants';
import type { WeatherForecast } from '../domain/weather';
import { isLocalIso } from '../domain/time';
import { TtlCache } from './cache';
import { ApiError, getJson, type FetchLike } from './http';

export const AIR_QUALITY_ENDPOINT = 'https://air-quality-api.open-meteo.com/v1/air-quality';
export const GEOCODING_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';
export const WEATHER_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';

/** Variables requested from the forecast API. */
const CURRENT_VARIABLES = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'is_day',
  'weather_code',
  'cloud_cover',
  'wind_speed_10m',
] as const;
const HOURLY_WEATHER = ['temperature_2m', 'weather_code', 'is_day'] as const;
const DAILY_WEATHER = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_probability_max',
] as const;

export interface Place {
  readonly id: number;
  readonly name: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly admin1?: string;
  readonly country?: string;
  readonly countryCode?: string;
}

export interface AirQualityData {
  readonly latitude: number;
  readonly longitude: number;
  readonly timezone: string;
  readonly utcOffsetSeconds: number;
  /** Local times (`YYYY-MM-DDTHH:mm`), one per hour, from yesterday to 3 days ahead. */
  readonly times: readonly string[];
  readonly series: PollutantSeries;
}

/** Open-Meteo variable name for each pollutant. */
const HOURLY_VARIABLES: Readonly<Record<PollutantId, string>> = {
  pm2_5: 'pm2_5',
  pm10: 'pm10',
  o3: 'ozone',
  no2: 'nitrogen_dioxide',
  so2: 'sulphur_dioxide',
  co: 'carbon_monoxide',
  nh3: 'ammonia',
};

const MAX_QUERY_LENGTH = 80;
const MAX_TEXT_LENGTH = 100;
const MAX_HOURS = 24 * 16;
const MAX_RESULTS = 8;
/** ~1 km precision: enough for a city-scale model, and avoids sending a precise home location. */
const COORDINATE_DECIMALS = 2;

/**
 * Cleans free text from the search box: removes symbols that cannot appear in
 * place names, collapses whitespace and limits length. Returns `null` if
 * nothing searchable is left.
 */
export function sanitizeQuery(raw: string): string | null {
  const cleaned = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}\s'.,-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_QUERY_LENGTH)
    .trim();
  return cleaned.length >= 2 ? cleaned : null;
}

export function isValidCoordinate(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
  );
}

export function roundCoordinate(value: number): number {
  const factor = 10 ** COORDINATE_DECIMALS;
  return Math.round(value * factor) / factor;
}

export function buildGeocodingUrl(query: string): URL {
  const url = new URL(GEOCODING_ENDPOINT);
  url.searchParams.set('name', query);
  url.searchParams.set('count', String(MAX_RESULTS));
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');
  return url;
}

export function buildAirQualityUrl(latitude: number, longitude: number): URL {
  if (!isValidCoordinate(latitude, longitude)) {
    throw new RangeError(`Invalid coordinates: ${latitude}, ${longitude}`);
  }
  const url = new URL(AIR_QUALITY_ENDPOINT);
  url.searchParams.set('latitude', roundCoordinate(latitude).toFixed(COORDINATE_DECIMALS));
  url.searchParams.set('longitude', roundCoordinate(longitude).toFixed(COORDINATE_DECIMALS));
  url.searchParams.set('hourly', Object.values(HOURLY_VARIABLES).join(','));
  // One past day gives complete 24-hour averages for the current hour.
  url.searchParams.set('past_days', '1');
  url.searchParams.set('forecast_days', '3');
  url.searchParams.set('timezone', 'auto');
  return url;
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const optionalText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const text = value.trim().slice(0, MAX_TEXT_LENGTH);
  return text.length > 0 ? text : undefined;
};

/** Validates one place, from the geocoding API or from saved preferences. */
const MAX_UTC_OFFSET_SECONDS = 14 * 3600;

interface Coordinates {
  readonly latitude: number;
  readonly longitude: number;
}

/** Valid coordinates from untrusted values, or `null`. */
function coordinatesOf(latitude: unknown, longitude: unknown): Coordinates | null {
  return typeof latitude === 'number' && typeof longitude === 'number' && isValidCoordinate(latitude, longitude)
    ? { latitude, longitude }
    : null;
}

/** Two-letter ISO country code in upper case, from either the API or our saved shape. */
function countryCodeOf(value: Record<string, unknown>): string | undefined {
  const raw = optionalText(value.countryCode ?? value.country_code);
  return raw && /^[A-Za-z]{2}$/.test(raw) ? raw.toUpperCase() : undefined;
}

/** Optional descriptive fields, omitted when empty. */
function placeDetails(value: Record<string, unknown>): Pick<Place, 'admin1' | 'country' | 'countryCode'> {
  const admin1 = optionalText(value.admin1);
  const country = optionalText(value.country);
  const countryCode = countryCodeOf(value);
  return { ...(admin1 && { admin1 }), ...(country && { country }), ...(countryCode && { countryCode }) };
}

/** Validates one place, from the geocoding API or from saved preferences. */
export function parsePlace(value: unknown): Place | null {
  if (!isRecord(value)) return null;
  const { id } = value;
  const name = optionalText(value.name);
  const coordinates = coordinatesOf(value.latitude, value.longitude);
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || name === undefined || !coordinates) return null;
  return { id, name, ...coordinates, ...placeDetails(value) };
}

export function parsePlaces(payload: unknown): Place[] {
  if (!isRecord(payload)) throw new ApiError('invalid', 'Unexpected geocoding response');
  // Open-Meteo omits `results` entirely when nothing matches.
  if (payload.results === undefined) return [];
  if (!Array.isArray(payload.results)) throw new ApiError('invalid', 'Unexpected geocoding response');

  const seen = new Set<number>();
  const places: Place[] = [];
  for (const item of payload.results.slice(0, MAX_RESULTS)) {
    const place = parsePlace(item);
    if (place && !seen.has(place.id)) {
      seen.add(place.id);
      places.push(place);
    }
  }
  return places;
}

function parseNumberSeries(value: unknown, length: number): (number | null)[] | null {
  if (!Array.isArray(value) || value.length !== length) return null;
  const series: (number | null)[] = [];
  for (const item of value as unknown[]) {
    if (item === null) series.push(null);
    else if (typeof item === 'number' && Number.isFinite(item) && item >= 0) series.push(item);
    else return null;
  }
  return series;
}

const invalidAirQuality = (detail: string) => new ApiError('invalid', `Unexpected air quality response: ${detail}`);

function readUtcOffset(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || Math.abs(value) > MAX_UTC_OFFSET_SECONDS) {
    throw invalidAirQuality('UTC offset');
  }
  return value;
}

/** The hourly block and its time axis. */
function readHourly(value: unknown): { hourly: Record<string, unknown>; times: string[] } {
  if (!isRecord(value) || !Array.isArray(value.time)) throw invalidAirQuality('hourly data');
  const times: unknown[] = value.time;
  if (times.length === 0 || times.length > MAX_HOURS || !times.every(isLocalIso)) throw invalidAirQuality('times');
  return { hourly: value, times };
}

/** Keeps each pollutant whose series is well formed and has at least one value. */
function readSeries(hourly: Record<string, unknown>, length: number): PollutantSeries {
  const series: PollutantSeries = {};
  for (const [pollutant, variable] of Object.entries(HOURLY_VARIABLES) as [PollutantId, string][]) {
    const values = parseNumberSeries(hourly[variable], length);
    if (values?.some((v) => v !== null)) series[pollutant] = values;
  }
  if (Object.keys(series).length === 0) throw invalidAirQuality('no pollutant data');
  return series;
}

export function parseAirQuality(payload: unknown): AirQualityData {
  if (!isRecord(payload)) throw invalidAirQuality('not an object');
  const coordinates = coordinatesOf(payload.latitude, payload.longitude);
  if (!coordinates) throw invalidAirQuality('coordinates');

  const utcOffsetSeconds = readUtcOffset(payload.utc_offset_seconds);
  const { hourly, times } = readHourly(payload.hourly);
  return {
    ...coordinates,
    timezone: optionalText(payload.timezone) ?? 'UTC',
    utcOffsetSeconds,
    times,
    series: readSeries(hourly, times.length),
  };
}

export function buildWeatherUrl(latitude: number, longitude: number): URL {
  if (!isValidCoordinate(latitude, longitude)) {
    throw new RangeError(`Invalid coordinates: ${latitude}, ${longitude}`);
  }
  const url = new URL(WEATHER_ENDPOINT);
  url.searchParams.set('latitude', roundCoordinate(latitude).toFixed(COORDINATE_DECIMALS));
  url.searchParams.set('longitude', roundCoordinate(longitude).toFixed(COORDINATE_DECIMALS));
  url.searchParams.set('current', CURRENT_VARIABLES.join(','));
  url.searchParams.set('hourly', HOURLY_WEATHER.join(','));
  url.searchParams.set('daily', DAILY_WEATHER.join(','));
  url.searchParams.set('forecast_days', '7');
  url.searchParams.set('timezone', 'auto');
  return url;
}

const isNumberIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

/** Reads parallel arrays into rows, dropping any row with a missing or invalid value. */
function rows<T>(block: unknown, keys: readonly string[], build: (time: string, values: number[]) => T | null): T[] {
  if (!isRecord(block) || !Array.isArray(block.time)) return [];
  const times = (block.time as unknown[]).slice(0, MAX_HOURS);
  const columns = keys.map((key) => block[key]);
  if (!columns.every((column) => Array.isArray(column) && column.length === times.length)) return [];

  const result: T[] = [];
  times.forEach((time, index) => {
    if (typeof time !== 'string') return;
    const values = columns.map((column) => (column as unknown[])[index]);
    if (!values.every((value) => value === null || typeof value === 'number')) return;
    const row = build(
      time,
      values.map((value) => (typeof value === 'number' ? value : Number.NaN)),
    );
    if (row) result.push(row);
  });
  return result;
}

export function parseWeather(payload: unknown): WeatherForecast {
  const invalid = (detail: string) => new ApiError('invalid', `Unexpected weather response: ${detail}`);
  if (!isRecord(payload) || !isRecord(payload.current)) throw invalid('no current conditions');
  const current = payload.current;

  const read = (name: (typeof CURRENT_VARIABLES)[number], min: number, max: number): number => {
    const value = current[name];
    if (!isNumberIn(value, min, max)) throw invalid(name);
    return value;
  };
  if (typeof current.time !== 'string' || !isLocalIso(current.time)) throw invalid('time');

  const hourly = rows(payload.hourly, HOURLY_WEATHER, (time, [temperature, code, isDay]) =>
    isLocalIso(time) && isNumberIn(temperature, -90, 60) && isNumberIn(code, 0, 99) && isNumberIn(isDay, 0, 1)
      ? { time, temperature, code, isDay: isDay === 1 }
      : null,
  );
  const daily = rows(payload.daily, DAILY_WEATHER, (date, [code, max, min, rain]) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) && isNumberIn(code, 0, 99) && isNumberIn(max, -90, 60) && isNumberIn(min, -90, 60)
      ? { date, min, max, code, rainChance: isNumberIn(rain, 0, 100) ? rain : null }
      : null,
  );

  return {
    current: {
      time: current.time,
      temperature: read('temperature_2m', -90, 60),
      feelsLike: read('apparent_temperature', -100, 70),
      humidity: read('relative_humidity_2m', 0, 100),
      windSpeed: read('wind_speed_10m', 0, 500),
      cloudCover: read('cloud_cover', 0, 100),
      code: read('weather_code', 0, 99),
      isDay: read('is_day', 0, 1) === 1,
    },
    hourly,
    daily,
  };
}

export interface OpenMeteoClient {
  searchPlaces(query: string): Promise<Place[]>;
  getAirQuality(latitude: number, longitude: number): Promise<AirQualityData>;
  getWeather(latitude: number, longitude: number): Promise<WeatherForecast>;
}

export interface ClientOptions {
  readonly fetchImpl?: FetchLike;
  readonly now?: () => number;
}

/**
 * Open-Meteo client with response validation and caching. Geocoding results
 * rarely change, so they are kept for a day; the air quality model updates
 * hourly, so forecasts are kept for 15 minutes.
 */
export function createOpenMeteoClient(options: ClientOptions = {}): OpenMeteoClient {
  const { fetchImpl, now } = options;
  const requestOptions = fetchImpl ? { fetchImpl } : {};
  const places = new TtlCache<Place[]>({ ttlMs: 24 * 60 * 60 * 1000, maxEntries: 50, ...(now && { now }) });
  const air = new TtlCache<AirQualityData>({ ttlMs: 15 * 60 * 1000, maxEntries: 20, ...(now && { now }) });
  const weather = new TtlCache<WeatherForecast>({ ttlMs: 15 * 60 * 1000, maxEntries: 20, ...(now && { now }) });

  return {
    searchPlaces(query) {
      const clean = sanitizeQuery(query);
      if (!clean) return Promise.resolve([]);
      const key = clean.toLocaleLowerCase('en');
      return places.getOrLoad(key, async () => parsePlaces(await getJson(buildGeocodingUrl(clean), requestOptions)));
    },
    getAirQuality(latitude, longitude) {
      const url = buildAirQualityUrl(latitude, longitude);
      const key = `${url.searchParams.get('latitude') ?? ''},${url.searchParams.get('longitude') ?? ''}`;
      return air.getOrLoad(key, async () => parseAirQuality(await getJson(url, requestOptions)));
    },
    getWeather(latitude, longitude) {
      const url = buildWeatherUrl(latitude, longitude);
      const key = `${url.searchParams.get('latitude') ?? ''},${url.searchParams.get('longitude') ?? ''}`;
      return weather.getOrLoad(key, async () => parseWeather(await getJson(url, requestOptions)));
    },
  };
}

/** "Pune, Maharashtra, India" without repeated parts. */
export function placeLabel(place: Place): string {
  const parts = [place.name, place.admin1, place.country].filter((part): part is string => Boolean(part));
  return [...new Set(parts)].join(', ');
}
