import { describe, expect, it } from 'vitest';
import { makeAirData, NOW_MS } from '../test-utils/fixtures';
import { defaultPreferences } from '../state/preferences';
import type { AppState } from './types';
import { createViewCache } from './viewCache';

const HOUR_MS = 3_600_000;

function readyState(overrides: Partial<AppState> = {}): AppState {
  return {
    prefs: defaultPreferences('us'),
    place: null,
    data: makeAirData({ pm2_5: 40 }),
    weather: null,
    fetchedAt: NOW_MS,
    status: 'ready',
    error: null,
    ...overrides,
  };
}

describe('createViewCache', () => {
  it('returns null until data is ready', () => {
    const viewFor = createViewCache(() => NOW_MS);
    expect(viewFor(readyState({ data: null }))).toBeNull();
    expect(viewFor(readyState({ status: 'loading' }))).toBeNull();
  });

  it('reuses the view within the same hour, data and scale', () => {
    let time = NOW_MS;
    const viewFor = createViewCache(() => time);
    const state = readyState();
    const first = viewFor(state);
    time += 60_000;
    expect(viewFor(state)).toBe(first);
  });

  it('rebuilds when the scale, the data or the clock hour changes', () => {
    let time = NOW_MS;
    const viewFor = createViewCache(() => time);
    const state = readyState();
    const first = viewFor(state);

    const india = viewFor({ ...state, prefs: { ...state.prefs, standard: 'in' } });
    expect(india).not.toBe(first);
    expect(india?.standard.id).toBe('in');

    const newData = viewFor({ ...state, data: makeAirData({ pm2_5: 80 }) });
    expect(newData).not.toBe(india);

    time += HOUR_MS;
    expect(viewFor(state)).not.toBe(newData);
  });
});
