import * as core from './core.mjs';
const only = process.env.COMMCAP_COUNTRY ? (await import('./country.mjs')).only : core.only;
export * from '../../../commcap-town/js/politics.js';
export const facts = S => only(S, { fn: 'facts' });
export const failures = S => only(S, { fn: 'failures' });
export const noRecall = S => only(S, { fn: 'noRecall' });
