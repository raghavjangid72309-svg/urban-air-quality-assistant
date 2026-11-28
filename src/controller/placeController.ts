import { describeError } from '../api/http';
import { roundCoordinate, sanitizeQuery, type Place } from '../api/openMeteo';
import type { AqiResult } from '../domain/aqi/calculate';
import type { AirView } from '../state/airView';
import { placeResults } from '../ui/components/forms';
import { HERO_HEADING_ID } from '../ui/components/hero';
import type { Elements } from './elements';
import { MY_LOCATION_ID, STALE_AFTER_MS, type AppDependencies, type AppState, type AppStore } from './types';

const PERMISSION_DENIED = 1;
const GEOLOCATION_OPTIONS: PositionOptions = { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 };

export interface PlaceControllerOptions {
  readonly doc: Document;
  readonly ui: Elements;
  readonly store: AppStore;
  readonly deps: AppDependencies;
  readonly now: () => number;
  readonly viewFor: (state: AppState) => AirView | null;
}

/** Announcement after a place loads, e.g. "Showing Delhi: 182 on the US scale, unhealthy." */
export function describeLoaded(place: Place, current: AqiResult | null | undefined): string {
  if (!current) return `Showing ${place.name}.`;
  const scale = current.standard === 'in' ? 'India' : 'US';
  return `Showing ${place.name}: ${current.value} on the ${scale} scale, ${current.category.label.toLowerCase()}.`;
}

function describeSearch(query: string, count: number): string {
  if (count === 0) return `No places match “${query}”. Check the spelling or try a larger city nearby.`;
  return `${count} ${count === 1 ? 'place' : 'places'} found. Choose one from the list.`;
}

function describeLocationError(error: GeolocationPositionError): string {
  return error.code === PERMISSION_DENIED
    ? 'Location access is blocked. Allow it in your browser settings, or search for a city instead.'
    : 'Your location could not be found. Search for a city instead.';
}

/**
 * Searching, choosing a place (by search or geolocation) and loading its data.
 * Each request carries a token, so a slow response for a place the user has
 * since moved away from is ignored.
 */
export class PlaceController {
  private results: readonly Place[] = [];
  private searchToken = 0;
  private loadToken = 0;
  private locating = false;

  constructor(private readonly options: PlaceControllerOptions) {}

  async search(query: string): Promise<void> {
    const { ui, deps } = this.options;
    const clean = sanitizeQuery(query);
    if (!clean) {
      ui.cityInput.setAttribute('aria-invalid', 'true');
      this.setStatus('Enter at least two letters of a place name.', true);
      ui.cityInput.focus();
      return;
    }
    ui.cityInput.removeAttribute('aria-invalid');

    const token = ++this.searchToken;
    this.setStatus(`Searching for “${clean}”…`);
    try {
      const places = await deps.client.searchPlaces(clean);
      if (token !== this.searchToken) return;
      this.showResults(places);
      this.setStatus(describeSearch(clean, places.length));
    } catch (error) {
      if (token !== this.searchToken) return;
      this.showResults([]);
      this.setStatus(describeError(error), true);
    }
  }

  async selectPlace(place: Place, options: { focus?: boolean } = {}): Promise<void> {
    const token = ++this.loadToken;
    this.showResults([]);
    this.setStatus(`Loading air quality for ${place.name}…`);
    this.options.store.setState((state) => ({
      prefs: { ...state.prefs, lastPlace: place },
      place,
      data: null,
      weather: null,
      fetchedAt: null,
      status: 'loading',
      error: null,
    }));

    await this.load(place, token);
    if (options.focus) this.options.doc.getElementById(HERO_HEADING_ID)?.focus();
  }

  locate(): void {
    const { geolocation } = this.options.deps;
    if (this.locating) return;
    if (!geolocation) {
      this.setStatus('Location is not available in this browser. Search for a city instead.', true);
      return;
    }
    this.locating = true;
    this.setStatus('Finding your location…');
    geolocation.getCurrentPosition(
      (position) => {
        this.onPosition(position);
      },
      (error) => {
        this.locating = false;
        this.setStatus(describeLocationError(error), true);
      },
      GEOLOCATION_OPTIONS,
    );
  }

  async refreshIfStale(): Promise<void> {
    const { store, now } = this.options;
    const { place, fetchedAt, status } = store.getState();
    if (!place || status === 'loading') return;
    if (fetchedAt !== null && now() - fetchedAt < STALE_AFTER_MS) return;
    await this.selectPlace(place);
  }

  /** The place behind a clicked search result, if any. */
  resultAt(index: number): Place | undefined {
    return this.results[index];
  }

  /** Fetches air quality and weather together; weather is optional, so its failure is ignored. */
  private async load(place: Place, token: number): Promise<void> {
    const { deps, store, now, viewFor } = this.options;
    const weather = deps.client.getWeather(place.latitude, place.longitude).catch(() => null);
    try {
      const data = await deps.client.getAirQuality(place.latitude, place.longitude);
      const forecast = await weather;
      if (token !== this.loadToken) return;
      store.setState({ data, weather: forecast, fetchedAt: now(), status: 'ready' });
      this.setStatus(describeLoaded(place, viewFor(store.getState())?.current));
    } catch (error) {
      const forecast = await weather;
      if (token !== this.loadToken) return;
      const message = describeError(error);
      store.setState({ status: 'error', error: message, weather: forecast });
      this.setStatus(message, true);
    }
  }

  private onPosition(position: GeolocationPosition): void {
    this.locating = false;
    const place: Place = {
      id: MY_LOCATION_ID,
      name: 'Your location',
      latitude: roundCoordinate(position.coords.latitude),
      longitude: roundCoordinate(position.coords.longitude),
    };
    void this.selectPlace(place, { focus: true });
  }

  private setStatus(message: string, isError = false): void {
    const { searchStatus } = this.options.ui;
    searchStatus.textContent = message;
    searchStatus.classList.toggle('is-error', isError);
  }

  private showResults(places: readonly Place[]): void {
    const { results } = this.options.ui;
    this.results = places;
    results.replaceChildren(...placeResults(places));
    results.hidden = places.length === 0;
  }
}
