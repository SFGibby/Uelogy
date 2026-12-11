// Plot dialer provider registry. The active provider is a shared setting
// (Dialer tab, "Phone system"). If the chosen one is not set up, Manual is used.

import { demoProvider } from './demo';
import { dialpadProvider } from './dialpad';
import { manualProvider } from './manual';
import type { DialerProvider } from './types';

export const DIALER_PROVIDERS: DialerProvider[] = [manualProvider, demoProvider, dialpadProvider];

export function activeProvider(id: string | undefined): DialerProvider {
  const p = DIALER_PROVIDERS.find(x => x.id === id);
  return p && p.available() ? p : manualProvider;
}

export * from './types';
