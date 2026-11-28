import { byId } from '../ui/dom';

/** Every element of the page shell the app talks to, looked up once and typed. */
export function queryElements(doc: Document) {
  return {
    searchForm: byId(doc, 'search-form', HTMLFormElement),
    cityInput: byId(doc, 'city', HTMLInputElement),
    locateButton: byId(doc, 'locate', HTMLButtonElement),
    searchStatus: byId(doc, 'search-status', HTMLElement),
    results: byId(doc, 'results', HTMLUListElement),
    hero: byId(doc, 'now', HTMLElement),
    heroScene: byId(doc, 'hero-scene', HTMLElement),
    heroBody: byId(doc, 'now-body', HTMLElement),
    hourlyBody: byId(doc, 'hourly-body', HTMLElement),
    dailyBody: byId(doc, 'daily-body', HTMLElement),
    pollutantsBody: byId(doc, 'pollutants-body', HTMLElement),
    forecastBody: byId(doc, 'forecast-body', HTMLElement),
    adviceBody: byId(doc, 'advice-body', HTMLElement),
    chatLog: byId(doc, 'chat-log', HTMLElement),
    chatForm: byId(doc, 'chat-form', HTMLFormElement),
    question: byId(doc, 'question', HTMLInputElement),
    suggestions: byId(doc, 'suggestions', HTMLElement),
    profileForm: byId(doc, 'profile-form', HTMLFormElement),
    standardSwitch: byId(doc, 'standard-switch', HTMLFieldSetElement),
    motionToggle: byId(doc, 'motion-toggle', HTMLButtonElement),
    themeToggle: byId(doc, 'theme-toggle', HTMLButtonElement),
  };
}

export type Elements = ReturnType<typeof queryElements>;
