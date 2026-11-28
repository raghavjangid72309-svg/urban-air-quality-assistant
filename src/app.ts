import { SAMPLE_QUESTIONS } from './assistant/respond';
import { createChatController } from './controller/chatController';
import { queryElements } from './controller/elements';
import { bindEvents } from './controller/events';
import { PlaceController } from './controller/placeController';
import { applyMotionPreference, applyTheme, syncControls } from './controller/preferencesView';
import { createRenderer } from './controller/renderer';
import type { App, AppDependencies, AppState } from './controller/types';
import { createViewCache } from './controller/viewCache';
import { defaultPreferences, defaultStandard, loadPreferences, savePreferences } from './state/preferences';
import { createStore } from './state/store';
import { chatMessage, suggestionButtons } from './ui/components/chat';
import { revealOnScroll } from './ui/reveal';
import { createCityScene } from './ui/scene';

export type { App, AppDependencies, AppState } from './controller/types';
export { MY_LOCATION_ID, TYPING_DELAY_MS } from './controller/types';

const WELCOME = "Hi, I'm AirWise. Choose a place, then ask me things like whether it's a good time for a run.";

/** Composition root: wires the page shell in `index.html` to state, data and rendering. */
export function startApp(doc: Document, deps: AppDependencies): App {
  const now = deps.now ?? Date.now;
  const fallback = defaultPreferences(defaultStandard(deps.locale, deps.timeZone));
  const store = createStore<AppState>({
    prefs: loadPreferences(deps.storage, fallback),
    place: null,
    data: null,
    weather: null,
    fetchedAt: null,
    status: 'idle',
    error: null,
  });

  const ui = queryElements(doc);
  const scene = createCityScene();
  ui.heroScene.replaceChildren(scene);

  const viewFor = createViewCache(now);
  const render = createRenderer({ doc, ui, scene, viewFor });
  const places = new PlaceController({ doc, ui, store, deps, now, viewFor });
  const chat = createChatController({ doc, ui, store, viewFor });
  bindEvents({ doc, ui, store, places, chat });

  const { prefs } = store.getState();
  syncControls(doc, ui, prefs);
  revealOnScroll(doc.querySelectorAll('[data-reveal]'), doc.defaultView ?? {});
  ui.suggestions.replaceChildren(...suggestionButtons(SAMPLE_QUESTIONS.slice(0, 4)));
  chat.show(chatMessage('assistant', WELCOME));

  store.subscribe((state, previous) => {
    render(state);
    if (state.prefs === previous.prefs) return;
    savePreferences(deps.storage, state.prefs);
    if (state.prefs.motionPaused !== previous.prefs.motionPaused)
      applyMotionPreference(doc, ui, state.prefs.motionPaused);
    if (state.prefs.theme !== previous.prefs.theme) applyTheme(doc, ui, state.prefs.theme);
  });
  render(store.getState());
  if (prefs.lastPlace) void places.selectPlace(prefs.lastPlace);

  return {
    getState: () => store.getState(),
    search: (query) => places.search(query),
    selectPlace: (place, options) => places.selectPlace(place, options),
    locate: () => {
      places.locate();
    },
    askQuestion: chat.askQuestion,
    refreshIfStale: () => places.refreshIfStale(),
  };
}
