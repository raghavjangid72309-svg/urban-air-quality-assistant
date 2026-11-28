import { isRecord, parsePlace, type Place } from '../api/openMeteo';
import { isAqiStandardId, type AqiStandardId } from '../domain/aqi/standards';
import { DEFAULT_PROFILE, isActivity, SENSITIVITY_GROUPS, type HealthProfile } from '../domain/profile';

export interface Preferences {
  readonly standard: AqiStandardId;
  readonly profile: HealthProfile;
  readonly lastPlace: Place | null;
  /** The user stopped the looping animation. */
  readonly motionPaused: boolean;
  readonly theme: Theme;
}

export type Theme = 'light' | 'dark';

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark';
}

export const STORAGE_KEY = 'airwise:preferences:v1';

/** India's index for Indian locales or timezones, the US EPA index elsewhere. */
export function defaultStandard(locale?: string, timeZone?: string): AqiStandardId {
  if (locale && /-IN$/i.test(locale)) return 'in';
  if (timeZone === 'Asia/Kolkata' || timeZone === 'Asia/Calcutta') return 'in';
  return 'us';
}

export function defaultPreferences(standard: AqiStandardId): Preferences {
  return { standard, profile: DEFAULT_PROFILE, lastPlace: null, motionPaused: false, theme: 'light' };
}

function parseProfile(raw: unknown, fallback: HealthProfile): HealthProfile {
  if (!isRecord(raw)) return fallback;
  const storedGroups = raw.groups;
  // Filtering the known list keeps a canonical order and drops unknown or duplicate entries.
  const groups = Array.isArray(storedGroups)
    ? SENSITIVITY_GROUPS.filter((group) => storedGroups.includes(group))
    : fallback.groups;
  const activity = isActivity(raw.activity) ? raw.activity : fallback.activity;
  return { groups, activity };
}

/** Rebuilds preferences from untrusted stored JSON, keeping only valid fields. */
export function parsePreferences(raw: unknown, fallback: Preferences): Preferences {
  if (!isRecord(raw)) return fallback;
  return {
    standard: isAqiStandardId(raw.standard) ? raw.standard : fallback.standard,
    profile: parseProfile(raw.profile, fallback.profile),
    lastPlace: parsePlace(raw.lastPlace) ?? fallback.lastPlace,
    motionPaused: typeof raw.motionPaused === 'boolean' ? raw.motionPaused : fallback.motionPaused,
    theme: isTheme(raw.theme) ? raw.theme : fallback.theme,
  };
}

/** Reads preferences; storage can be missing or throw (private mode, disabled cookies). */
export function loadPreferences(storage: Pick<Storage, 'getItem'> | null, fallback: Preferences): Preferences {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    if (!text) return fallback;
    return parsePreferences(JSON.parse(text), fallback);
  } catch {
    return fallback;
  }
}

export function savePreferences(storage: Pick<Storage, 'setItem'> | null, preferences: Preferences): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    return true;
  } catch {
    return false;
  }
}
