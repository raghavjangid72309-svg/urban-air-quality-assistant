import { describe, expect, it, vi } from 'vitest';
import html from '../../index.html?raw';
import type { AirQualityData, Place } from '../api/openMeteo';
import { defaultPreferences } from '../state/preferences';
import { createStore } from '../state/store';
import { DELHI, fakeClient, makeAirData, NOW_MS } from '../test-utils/fixtures';
import { queryElements } from './elements';
import { describeLoaded, PlaceController } from './placeController';
import { STALE_AFTER_MS, type AppDependencies, type AppState } from './types';
import { createViewCache } from './viewCache';

const MUMBAI: Place = { ...DELHI, id: 2, name: 'Mumbai', latitude: 19.08, longitude: 72.88 };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function setup(overrides: Partial<AppDependencies> = {}) {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.replaceChild(document.adoptNode(parsed.documentElement), document.documentElement);
  let time = NOW_MS;
  const now = () => time;
  const store = createStore<AppState>({
    prefs: defaultPreferences('us'),
    place: null,
    data: null,
    weather: null,
    fetchedAt: null,
    status: 'idle',
    error: null,
  });
  const deps: AppDependencies = { client: fakeClient(), storage: null, geolocation: null, ...overrides };
  const ui = queryElements(document);
  const places = new PlaceController({ doc: document, ui, store, deps, now, viewFor: createViewCache(now) });
  return { places, store, ui, deps, advance: (ms: number) => (time += ms) };
}

describe('PlaceController', () => {
  it('rejects a query that is too short without calling the API', async () => {
    const searchPlaces = vi.fn(() => Promise.resolve([DELHI]));
    const { places, ui } = setup({ client: fakeClient({ searchPlaces }) });
    await places.search(' a ');
    expect(searchPlaces).not.toHaveBeenCalled();
    expect(ui.cityInput.getAttribute('aria-invalid')).toBe('true');
    expect(ui.searchStatus.classList.contains('is-error')).toBe(true);
  });

  it('lists results and maps a clicked index back to its place', async () => {
    const { places, ui } = setup({ client: fakeClient({ searchPlaces: () => Promise.resolve([DELHI, MUMBAI]) }) });
    await places.search('in');
    expect(ui.results.hidden).toBe(false);
    expect(ui.searchStatus.textContent).toBe('2 places found. Choose one from the list.');
    expect(places.resultAt(1)).toBe(MUMBAI);
    expect(places.resultAt(5)).toBeUndefined();
  });

  it('ignores a slow response for a place the user has moved away from', async () => {
    const slow = deferred<AirQualityData>();
    const fast = makeAirData({ pm2_5: 10 });
    const getAirQuality = vi.fn((latitude: number) =>
      latitude === DELHI.latitude ? slow.promise : Promise.resolve(fast),
    );
    const { places, store } = setup({ client: fakeClient({ getAirQuality }) });

    const first = places.selectPlace(DELHI);
    await places.selectPlace(MUMBAI);
    slow.resolve(makeAirData({ pm2_5: 200 }));
    await first;

    expect(store.getState().place).toBe(MUMBAI);
    expect(store.getState().data).toBe(fast);
  });

  it('remembers the chosen place and refreshes only once the data is stale', async () => {
    const getAirQuality = vi.fn(() => Promise.resolve(makeAirData({ pm2_5: 30 })));
    const { places, store, advance } = setup({ client: fakeClient({ getAirQuality }) });
    await places.selectPlace(DELHI);
    expect(store.getState().prefs.lastPlace).toBe(DELHI);

    await places.refreshIfStale();
    expect(getAirQuality).toHaveBeenCalledTimes(1);

    advance(STALE_AFTER_MS);
    await places.refreshIfStale();
    expect(getAirQuality).toHaveBeenCalledTimes(2);
  });

  it('reports when geolocation is unavailable', () => {
    const { places, ui } = setup();
    places.locate();
    expect(ui.searchStatus.textContent).toMatch(/not available/);
  });
});

describe('describeLoaded', () => {
  it('falls back to the place name when there is no reading', () => {
    expect(describeLoaded(DELHI, null)).toBe('Showing Delhi.');
  });
});
