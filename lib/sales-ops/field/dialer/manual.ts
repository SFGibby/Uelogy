// Manual provider: always available. The rep taps Call, their own phone
// dials (tel: link on phones; on desktop the number is shown big with a copy
// button), and Plot asks for the result when they are done.

import type { DialerProvider } from './types';

export const manualProvider: DialerProvider = {
  id: 'manual',
  label: 'Manual (rep\'s own phone)',
  description: 'Call from your own phone. Plot records the result.',
  kind: 'manual',
  available: () => true,
  async startCall(_target, _rep, onEvent) {
    // We cannot see a call placed outside the browser, so the state goes
    // straight to "dialing" and ends when the rep logs a result or hangs up.
    onEvent({ state: 'dialing', at: Date.now() });
    return { hangUp: () => onEvent({ state: 'ended', at: Date.now() }) };
  },
};
