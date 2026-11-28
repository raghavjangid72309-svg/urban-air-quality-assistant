import { describe, expect, it } from 'vitest';
import { buildAirView } from './airView';
import { dailyOutlook, dayLabel, hourlyOutlook } from './outlook';
import { makeAirData, NOW_MS, WEATHER } from '../test-utils/fixtures';

const VIEW = buildAirView(makeAirData({ pm2_5: 100 }), 'us', NOW_MS);

describe('dayLabel', () => {
  it('names nearby days and shortens weekdays', () => {
    expect(dayLabel('2026-11-26', '2026-11-26')).toBe('Today');
    expect(dayLabel('2026-11-27', '2026-11-26')).toBe('Tomorrow');
    expect(dayLabel('2026-11-25', '2026-11-26')).toBe('Yesterday');
    expect(dayLabel('2026-11-28', '2026-11-26')).toBe('Sat');
  });
});

describe('hourlyOutlook', () => {
  it('joins weather and AQI for the same local hours, starting now', () => {
    const cells = hourlyOutlook(VIEW, WEATHER);
    expect(cells).toHaveLength(24);
    expect(cells[0]).toMatchObject({
      time: '2026-11-26T20:00',
      label: 'Now',
      aqi: 182,
      level: 4,
      weather: 'clear',
      isDay: false,
    });
    expect(cells[1]?.label).toBe('21:00');
    // 14:00 tomorrow is rainy and in daylight in the fixture.
    expect(cells.find((c) => c.time === '2026-11-27T14:00')).toMatchObject({
      weather: 'rain',
      weatherLabel: 'Rain',
      isDay: true,
    });
  });

  it('can be shorter than a day', () => {
    expect(hourlyOutlook(VIEW, WEATHER, 6)).toHaveLength(6);
  });

  it('works with only the AQI forecast', () => {
    const [first] = hourlyOutlook(VIEW, null);
    expect(first).toMatchObject({ aqi: 182, temperature: null, weather: null, isDay: true });
  });

  it('works with only the weather forecast, from the current hour', () => {
    const cells = hourlyOutlook(null, WEATHER);
    expect(cells[0]).toMatchObject({ time: '2026-11-26T20:00', label: 'Now', aqi: null, level: null });
    expect(cells).toHaveLength(24);
  });

  it('is empty with no data at all', () => {
    expect(hourlyOutlook(null, null)).toEqual([]);
  });
});

describe('dailyOutlook', () => {
  it('lists the days ahead with their AQI peak where the air forecast reaches', () => {
    const rows = dailyOutlook(VIEW, WEATHER);
    expect(rows.map((r) => r.label)).toEqual(['Today', 'Tomorrow', 'Sat', 'Sun']);
    expect(rows[0]).toMatchObject({ min: 12, max: 24, weather: 'clear', aqiPeak: 182, aqiLevel: 4 });
    expect(rows[2]).toMatchObject({ weather: 'rain', rainChance: 70 });
    expect(rows[3]).toMatchObject({ aqiPeak: null, aqiLevel: null });
  });

  it('drops days that are already over', () => {
    const later = { ...VIEW, today: '2026-11-27' };
    expect(dailyOutlook(later, WEATHER)[0]?.label).toBe('Today');
    expect(dailyOutlook(later, WEATHER)).toHaveLength(3);
  });

  it('uses the weather date when there is no AQI', () => {
    expect(dailyOutlook(null, WEATHER)[0]).toMatchObject({ label: 'Today', aqiPeak: null });
  });

  it('is empty without weather', () => {
    expect(dailyOutlook(VIEW, null)).toEqual([]);
  });
});
