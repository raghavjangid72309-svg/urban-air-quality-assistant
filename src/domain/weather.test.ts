import { describe, expect, it } from 'vitest';
import { describeWeather, formatTemperature } from './weather';

describe('describeWeather', () => {
  it.each([
    [0, 'clear', 'Clear sky'],
    [1, 'partly', 'Mainly clear'],
    [2, 'partly', 'Partly cloudy'],
    [3, 'cloudy', 'Overcast'],
    [45, 'fog', 'Fog'],
    [53, 'drizzle', 'Drizzle'],
    [63, 'rain', 'Rain'],
    [81, 'rain', 'Rain showers'],
    [73, 'snow', 'Snow'],
    [86, 'snow', 'Snow showers'],
    [95, 'thunder', 'Thunderstorm'],
  ] as const)('code %d is %s (%s)', (code, kind, label) => {
    expect(describeWeather(code)).toEqual({ kind, label });
  });

  it('falls back to cloudy for unknown codes', () => {
    expect(describeWeather(42)).toEqual({ kind: 'cloudy', label: 'Cloudy' });
  });
});

describe('formatTemperature', () => {
  it('rounds to whole degrees', () => {
    expect(formatTemperature(16.8)).toBe('17°');
    expect(formatTemperature(-0.4)).toBe('0°');
    expect(formatTemperature(-3.6)).toBe('-4°');
  });
});
