import type { AirQualityData, OpenMeteoClient, Place } from '../api/openMeteo';
import type { WeatherForecast } from '../domain/weather';
import type { Preferences } from '../state/preferences';
import type { Store } from '../state/store';
import type { LoadStatus } from '../ui/components/hero';

export interface AppState {
  readonly prefs: Preferences;
  readonly place: Place | null;
  readonly data: AirQualityData | null;
  /** Current, hourly and daily weather; optional, so its failure never blocks the AQI. */
  readonly weather: WeatherForecast | null;
  readonly fetchedAt: number | null;
  readonly status: LoadStatus;
  readonly error: string | null;
}

export interface AppDependencies {
  readonly client: OpenMeteoClient;
  readonly storage: Storage | null;
  readonly geolocation: Geolocation | null;
  readonly now?: () => number;
  readonly locale?: string;
  readonly timeZone?: string;
}

export interface App {
  getState(): AppState;
  search(query: string): Promise<void>;
  selectPlace(place: Place, options?: { focus?: boolean }): Promise<void>;
  locate(): void;
  askQuestion(question: string): void;
  refreshIfStale(): Promise<void>;
}

export type AppStore = Store<AppState>;

/** Id given to the place created from the browser's location. */
export const MY_LOCATION_ID = 0;

/** How long the typing indicator shows before an answer, when motion is allowed. */
export const TYPING_DELAY_MS = 650;

/** Data older than this is refetched when the tab becomes visible again. */
export const STALE_AFTER_MS = 30 * 60 * 1000;

/** Display name for a place in assistant answers. */
export function placeName(place: Place | null): string | null {
  if (!place) return null;
  return place.id === MY_LOCATION_ID ? 'your area' : place.name;
}
