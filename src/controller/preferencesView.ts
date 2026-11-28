import { isActivity, isSensitivityGroup, type HealthProfile } from '../domain/profile';
import type { Preferences, Theme } from '../state/preferences';
import { profileFields } from '../ui/components/forms';
import type { Elements } from './elements';

const THEME_COLORS: Readonly<Record<Theme, string>> = { light: '#ffffff', dark: '#0e0e10' };

/** Reflects the pause preference on the page and on the toggle button. */
export function applyMotionPreference(doc: Document, ui: Elements, paused: boolean): void {
  doc.documentElement.classList.toggle('motion-paused', paused);
  ui.motionToggle.textContent = paused ? 'Play animation' : 'Pause animation';
}

/** Switches the colour theme, the toggle state and the browser's theme colour. */
export function applyTheme(doc: Document, ui: Elements, theme: Theme): void {
  doc.documentElement.dataset.theme = theme;
  ui.themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
}

/** Reads the "About you" form. */
export function readProfile(form: HTMLFormElement): HealthProfile {
  const data = new FormData(form);
  const groups = data.getAll('group').filter(isSensitivityGroup);
  const activity = data.get('activity');
  return { groups, activity: isActivity(activity) ? activity : 'general' };
}

/** Puts saved preferences into the controls when the page starts. */
export function syncControls(doc: Document, ui: Elements, prefs: Preferences): void {
  for (const radio of ui.standardSwitch.querySelectorAll<HTMLInputElement>('input[name="standard"]')) {
    radio.checked = radio.value === prefs.standard;
  }
  ui.profileForm.replaceChildren(...profileFields(prefs.profile));
  applyMotionPreference(doc, ui, prefs.motionPaused);
  applyTheme(doc, ui, prefs.theme);
}
