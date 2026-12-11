// Demo provider: a pretend phone system so the whole flow can be shown end
// to end. No call is placed. About 6 in 10 calls "connect"; the rest ring out.

import type { CallEvent, DialerProvider } from './types';

export const demoProvider: DialerProvider = {
  id: 'demo',
  label: 'Demo (no real calls)',
  description: 'Simulates dialing, ringing and connecting. Nothing is dialed.',
  kind: 'api',
  available: () => true,
  async startCall(_target, _rep, onEvent) {
    const timers: Array<ReturnType<typeof setTimeout>> = [];
    const callId = `demo-${Date.now().toString(36)}`;
    let connectedAt = 0;
    let done = false;
    const emit = (e: Omit<CallEvent, 'at' | 'providerCallId'>) => { if (!done) onEvent({ ...e, at: Date.now(), providerCallId: callId }); };
    const end = () => {
      if (done) return;
      emit({ state: 'ended', durationSec: connectedAt ? Math.round((Date.now() - connectedAt) / 1000) : 0 });
      done = true;
      timers.forEach(clearTimeout);
    };
    emit({ state: 'dialing' });
    timers.push(setTimeout(() => emit({ state: 'ringing' }), 900));
    if (Math.random() < 0.6) {
      timers.push(setTimeout(() => { connectedAt = Date.now(); emit({ state: 'connected' }); }, 900 + 2500));
    } else {
      timers.push(setTimeout(end, 900 + 7000)); // rang out
    }
    return { hangUp: end };
  },
};
