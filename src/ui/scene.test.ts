import { describe, expect, it } from 'vitest';
import { createCityScene, layoutBuildings, seededRandom, updateScene } from './scene';
import { weatherIconName } from './icons';

describe('seededRandom', () => {
  it('is deterministic and stays in [0, 1)', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    const values = Array.from({ length: 50 }, () => a());
    expect(values).toEqual(Array.from({ length: 50 }, () => b()));
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
  });
});

describe('layoutBuildings', () => {
  it('fills the full width with buildings inside the height range', () => {
    const buildings = layoutBuildings(seededRandom(3), {
      minHeight: 40,
      maxHeight: 100,
      minWidth: 30,
      maxWidth: 60,
      gap: 10,
    });
    expect(buildings[0]?.x).toBeLessThanOrEqual(0);
    const last = buildings.at(-1);
    expect((last?.x ?? 0) + (last?.width ?? 0)).toBeGreaterThanOrEqual(800);
    expect(buildings.every((b) => b.top >= 326 - 100 && b.top <= 326 - 40)).toBe(true);
  });
});

describe('createCityScene', () => {
  const scene = createCityScene();

  it('is decorative and starts as a calm, clean day', () => {
    expect(scene.getAttribute('aria-hidden')).toBe('true');
    expect(scene.dataset).toMatchObject({ weather: 'partly', time: 'day', level: '0' });
  });

  it('draws sky, sun, moon, clouds, skyline layers and weather effects', () => {
    for (const selector of [
      '.sky',
      '.sun',
      '.moon',
      '.stars',
      '.clouds-high',
      '.clouds-low',
      '.fog',
      '.rain',
      '.snow',
      '.flash',
    ]) {
      expect(scene.querySelector(selector), selector).not.toBeNull();
    }
    expect(scene.querySelectorAll('.skyline')).toHaveLength(3);
    expect(scene.querySelectorAll('.window').length).toBeGreaterThan(50);
    expect(scene.querySelectorAll('.drop')).toHaveLength(70);
    expect(scene.querySelectorAll('.flake')).toHaveLength(46);
  });

  it('gives animated pieces their own timing', () => {
    const drop = scene.querySelector<SVGElement>('.drop');
    expect(drop?.style.getPropertyValue('--duration')).toMatch(/s$/);
    const cloud = scene.querySelector<SVGElement>('.cloud');
    expect(cloud?.style.getPropertyValue('--x')).toMatch(/px$/);
  });

  it('is the same every time for the same seed', () => {
    const path = (s: HTMLElement) => s.querySelector('.skyline-front .building')?.getAttribute('d');
    expect(path(createCityScene(11))).toBe(path(createCityScene(11)));
    expect(path(createCityScene(12))).not.toBe(path(createCityScene(11)));
  });
});

describe('updateScene', () => {
  it('switches weather, time of day and smog level, clamping the level', () => {
    const scene = createCityScene();
    updateScene(scene, { weather: 'rain', isDay: false, level: 5 });
    expect(scene.dataset).toMatchObject({ weather: 'rain', time: 'night', level: '5' });
    updateScene(scene, { weather: 'clear', isDay: true, level: 9 });
    expect(scene.dataset.level).toBe('6');
    updateScene(scene, { weather: 'clear', isDay: true, level: -2 });
    expect(scene.dataset.level).toBe('0');
  });
});

describe('weatherIconName', () => {
  it.each([
    ['clear', true, 'sun'],
    ['clear', false, 'moon'],
    ['partly', true, 'partly'],
    ['partly', false, 'partly-night'],
    ['cloudy', true, 'cloud'],
    ['fog', true, 'fog'],
    ['drizzle', true, 'rain'],
    ['rain', false, 'rain'],
    ['snow', true, 'snow'],
    ['thunder', true, 'thunder'],
  ] as const)('%s (day: %s) uses %s', (kind, isDay, name) => {
    expect(weatherIconName(kind, isDay)).toBe(name);
  });
});
