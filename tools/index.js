import { autoExpandEditor } from './auto-expand-editor.js';
import { expandedEditorShortcuts } from './expanded-editor-shortcuts.js';
import { promptEditHistory } from './prompt-edit-history.js';
import { promptDrafts } from './prompt-drafts.js';
import { plistEditor } from './plist-editor.js';
import { randomName } from './random-name.js';
import { customMenu } from './custom-menu.js';
import { messageMenu } from './message-menu.js';
import { storyRoutes } from './story-routes.js';
import { assistantChat } from './assistant-chat.js';
import { chatBrowser } from './chat-browser.js';
import { attachChat } from './attach-chat.js';
import { visualInput } from './visual-input.js';
import { requestPreview } from './request-preview.js';

export const tools = [autoExpandEditor, expandedEditorShortcuts, promptEditHistory, promptDrafts, plistEditor, randomName, customMenu, messageMenu, storyRoutes, assistantChat, chatBrowser, attachChat, visualInput, requestPreview];
