import { isAqiStandardId } from '../domain/aqi/standards';
import type { Preferences } from '../state/preferences';
import type { ChatController } from './chatController';
import type { Elements } from './elements';
import type { PlaceController } from './placeController';
import { readProfile } from './preferencesView';
import type { AppStore } from './types';

interface EventOptions {
  readonly doc: Document;
  readonly ui: Elements;
  readonly store: AppStore;
  readonly places: PlaceController;
  readonly chat: ChatController;
}

const closestData = (event: Event, attribute: string): HTMLElement | null =>
  event.target instanceof Element ? event.target.closest<HTMLElement>(`[${attribute}]`) : null;

/** Wires user input to the controllers. Lists use delegation, so re-rendering never leaks listeners. */
export function bindEvents({ doc, ui, store, places, chat }: EventOptions): void {
  const updatePrefs = (patch: Partial<Preferences>) => {
    store.setState((state) => ({ prefs: { ...state.prefs, ...patch } }));
  };

  ui.searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void places.search(ui.cityInput.value);
  });
  ui.results.addEventListener('click', (event) => {
    const place = places.resultAt(Number(closestData(event, 'data-place-index')?.dataset.placeIndex));
    if (place) void places.selectPlace(place, { focus: true });
  });
  ui.locateButton.addEventListener('click', () => {
    places.locate();
  });
  ui.heroBody.addEventListener('click', (event) => {
    const { place } = store.getState();
    if (place && closestData(event, 'data-action="retry"')) void places.selectPlace(place, { focus: true });
  });
  ui.standardSwitch.addEventListener('change', (event) => {
    const input = event.target;
    if (input instanceof HTMLInputElement && isAqiStandardId(input.value)) updatePrefs({ standard: input.value });
  });
  ui.profileForm.addEventListener('change', () => {
    updatePrefs({ profile: readProfile(ui.profileForm) });
  });
  ui.profileForm.addEventListener('submit', (event) => {
    event.preventDefault();
  });
  ui.themeToggle.addEventListener('click', () => {
    updatePrefs({ theme: store.getState().prefs.theme === 'dark' ? 'light' : 'dark' });
  });
  ui.motionToggle.addEventListener('click', () => {
    updatePrefs({ motionPaused: !store.getState().prefs.motionPaused });
  });
  ui.chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    chat.askQuestion(ui.question.value);
    ui.question.value = '';
  });
  ui.suggestions.addEventListener('click', (event) => {
    const question = closestData(event, 'data-question')?.dataset.question;
    if (question) chat.askQuestion(question);
  });
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'visible') void places.refreshIfStale();
  });
}
