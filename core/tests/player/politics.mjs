import { only } from './core.mjs';
export * from '../../../commcap-town/js/politics.js';
export const facts = S => only(S, { fn: 'facts' });
export const failures = S => only(S, { fn: 'failures' });
export const noRecall = S => only(S, { fn: 'noRecall' });
