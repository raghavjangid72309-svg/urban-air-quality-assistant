import { MAX_QUESTION_LENGTH } from '../assistant/intents';
import { ask, type AssistantContext } from '../assistant/respond';
import type { AirView } from '../state/airView';
import { chatMessage, typingIndicator } from '../ui/components/chat';
import { prefersReducedMotion } from '../ui/motion';
import type { Elements } from './elements';
import { placeName, TYPING_DELAY_MS, type AppState, type AppStore } from './types';

const MAX_MESSAGES = 60;

interface ChatControllerOptions {
  readonly doc: Document;
  readonly ui: Elements;
  readonly store: AppStore;
  readonly viewFor: (state: AppState) => AirView | null;
}

/** The conversation log: asks the assistant and shows its answers. */
export function createChatController({ doc, ui, store, viewFor }: ChatControllerOptions) {
  function show(node: Node): void {
    ui.chatLog.append(node);
    while (ui.chatLog.childElementCount > MAX_MESSAGES) ui.chatLog.firstElementChild?.remove();
    ui.chatLog.scrollTop = ui.chatLog.scrollHeight;
  }

  function askQuestion(raw: string): void {
    const question = raw.trim().slice(0, MAX_QUESTION_LENGTH);
    if (!question) return;
    const state = store.getState();
    const context: AssistantContext = {
      placeName: placeName(state.place),
      view: viewFor(state),
      profile: state.prefs.profile,
    };
    // Answer from the state at the moment of asking, even if it is shown after a short pause.
    const reply = chatMessage('assistant', ask(question, context));
    show(chatMessage('user', question));

    const win = doc.defaultView;
    if (!win || prefersReducedMotion(win) || state.prefs.motionPaused) {
      show(reply);
      return;
    }
    const typing = typingIndicator();
    show(typing);
    win.setTimeout(() => {
      typing.replaceWith(reply);
      ui.chatLog.scrollTop = ui.chatLog.scrollHeight;
    }, TYPING_DELAY_MS);
  }

  return { askQuestion, show };
}

export type ChatController = ReturnType<typeof createChatController>;
