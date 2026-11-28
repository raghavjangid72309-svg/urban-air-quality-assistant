import type { AirQualityData } from '../api/openMeteo';
import { buildAirView, type AirView } from '../state/airView';
import type { AppState } from './types';

const HOUR_MS = 3_600_000;

/**
 * Returns the derived air view for a state, rebuilding it only when the data,
 * the AQI scale or the clock hour changes.
 */
export function createViewCache(now: () => number): (state: AppState) => AirView | null {
  let cached: { data: AirQualityData; standard: string; hour: number; view: AirView } | null = null;

  return (state) => {
    if (!state.data || state.status !== 'ready') return null;
    const hour = Math.floor(now() / HOUR_MS);
    const fresh = cached?.data === state.data && cached.standard === state.prefs.standard && cached.hour === hour;
    if (!fresh || !cached) {
      cached = {
        data: state.data,
        standard: state.prefs.standard,
        hour,
        view: buildAirView(state.data, state.prefs.standard, now()),
      };
    }
    return cached.view;
  };
}
