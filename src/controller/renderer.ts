import type { AqiResult } from '../domain/aqi/calculate';
import { AQI_STANDARDS } from '../domain/aqi/standards';
import { describeWeather } from '../domain/weather';
import type { AirView } from '../state/airView';
import { dailyOutlook, hourlyOutlook } from '../state/outlook';
import { renderAdvice } from '../ui/components/advicePanel';
import { renderForecast } from '../ui/components/forecastPanel';
import { renderHero } from '../ui/components/hero';
import { renderDaily, renderHourly } from '../ui/components/outlookPanels';
import { renderPollutants } from '../ui/components/pollutantsPanel';
import { animateNumber } from '../ui/motion';
import { updateScene } from '../ui/scene';
import type { Elements } from './elements';
import type { AppState } from './types';

interface RendererOptions {
  readonly doc: Document;
  readonly ui: Elements;
  readonly scene: HTMLElement;
  readonly viewFor: (state: AppState) => AirView | null;
}

/** Identifies a reading: a new place, scale or data set plays the reveal animation. */
function readingKey(state: AppState, current: AqiResult | null): string | null {
  if (!current || !state.place) return null;
  return `${state.place.id}|${state.prefs.standard}|${state.fetchedAt ?? 0}`;
}

/** Renders the whole page from state, choreographing motion only when the reading changes. */
export function createRenderer({ doc, ui, scene, viewFor }: RendererOptions): (state: AppState) => void {
  let revealedKey: string | null = null;
  let lastShown: { placeId: number; value: number } | null = null;
  let stopCounting: () => void = () => undefined;

  function markReveal(state: AppState, current: AqiResult | null): boolean {
    const key = readingKey(state, current);
    const reveal = key !== null && key !== revealedKey;
    if (key !== null) revealedKey = key;
    for (const node of [ui.hero, ui.hourlyBody, ui.dailyBody, ui.pollutantsBody, ui.forecastBody]) {
      node.classList.toggle('is-revealing', reveal);
    }
    return reveal;
  }

  function renderPanels(state: AppState, view: AirView | null): number {
    const hero = renderHero({
      status: state.status,
      standard: AQI_STANDARDS[state.prefs.standard],
      place: state.place,
      view,
      weather: state.weather,
      profile: state.prefs.profile,
      error: state.error,
    });
    // The level tints the whole page (accents and the scene's smog), not just the card.
    doc.documentElement.dataset.level = String(hero.level);
    ui.hero.dataset.level = String(hero.level);
    ui.hero.setAttribute('aria-busy', String(state.status === 'loading'));
    ui.heroBody.replaceChildren(...hero.nodes);
    ui.hourlyBody.replaceChildren(...renderHourly(hourlyOutlook(view, state.weather)));
    ui.dailyBody.replaceChildren(...renderDaily(dailyOutlook(view, state.weather)));
    ui.pollutantsBody.replaceChildren(...renderPollutants(view));
    ui.forecastBody.replaceChildren(...renderForecast(view));
    ui.adviceBody.replaceChildren(...renderAdvice(view, state.prefs.profile));
    return hero.level;
  }

  function renderScene(state: AppState, level: number): void {
    const current = state.weather?.current;
    updateScene(scene, {
      weather: current ? describeWeather(current.code).kind : 'partly',
      isDay: current?.isDay ?? true,
      level,
    });
  }

  function countUp(state: AppState, current: AqiResult | null, reveal: boolean): void {
    const node = ui.heroBody.querySelector<HTMLElement>('.reading-value');
    if (!node || !current || !state.place) return;
    // Count from the previous reading for the same place (e.g. a scale switch), otherwise from zero.
    const previous = lastShown?.placeId === state.place.id ? lastShown.value : 0;
    const from = reveal ? previous : current.value;
    stopCounting = animateNumber(node, { from, to: current.value, win: doc.defaultView ?? {} });
    lastShown = { placeId: state.place.id, value: current.value };
  }

  return (state) => {
    const view = viewFor(state);
    const current = view?.current ?? null;
    const reveal = markReveal(state, current);
    stopCounting();
    const level = renderPanels(state, view);
    renderScene(state, level);
    countUp(state, current, reveal);
  };
}
