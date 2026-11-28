import {
  getAdvice,
  RISK_LABELS,
  type ExerciseGuidance,
  type MaskGuidance,
  type WindowGuidance,
} from '../../domain/advice';
import type { HealthProfile } from '../../domain/profile';
import type { AirView } from '../../state/airView';
import { el } from '../dom';
import { icon, type IconName } from '../icons';

export const EXERCISE_TEXT: Readonly<Record<ExerciseGuidance, string>> = {
  go: 'Go ahead',
  'take-it-easy': 'Fine, take it easier',
  reduce: 'Keep it short and light',
  avoid: 'Move it indoors',
  'stay-indoors': 'Stay indoors',
};

export const MASK_TEXT: Readonly<Record<MaskGuidance, string>> = {
  'not-needed': 'Not needed',
  optional: 'Worth it for long periods',
  recommended: 'Wear an N95 or FFP2',
};

export const WINDOW_TEXT: Readonly<Record<WindowGuidance, string>> = {
  open: 'Open them up',
  limit: 'Air out at the cleanest time',
  closed: 'Keep them shut',
};

function feature(iconName: IconName, title: string, value: string): HTMLElement {
  return el('li', { class: 'feature' }, [
    el('span', { class: 'feature-icon' }, [icon(iconName)]),
    el('span', { class: 'feature-title' }, [title]),
    el('span', { class: 'feature-value' }, [value]),
  ]);
}

/** Personal advice: overall risk, three headline answers, then concrete actions. */
export function renderAdvice(view: AirView | null, profile: HealthProfile): Node[] {
  const current = view?.current;
  if (!current) {
    return [el('p', { class: 'empty' }, ['Advice for your day appears here once you choose a place.'])];
  }

  const advice = getAdvice(current.category.level, profile);
  const forWhom = profile.groups.length > 0 ? 'for you, given what you told us' : 'for most people';

  return [
    el('p', { class: `risk risk-${advice.risk}` }, [`${RISK_LABELS[advice.risk]} ${forWhom}.`]),
    el('ul', { class: 'features', 'aria-label': 'Quick advice' }, [
      feature('activity', 'Outdoor exercise', EXERCISE_TEXT[advice.exercise]),
      feature('mask', 'Mask', MASK_TEXT[advice.mask]),
      feature('window', 'Windows', WINDOW_TEXT[advice.windows]),
    ]),
    el(
      'ul',
      { class: 'actions' },
      advice.actions.map((action) => el('li', {}, [el('span', { class: 'action-icon' }, [icon('check')]), action])),
    ),
  ];
}
