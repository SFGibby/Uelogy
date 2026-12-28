// Shared change log for Plot. Call addAudit inside an update() so the entry is
// saved with the change it describes. Keep the newest 500.

import type { AuditEntry, FieldState } from './types';

export function addAudit(s: FieldState, by: string, action: string, target: string, detail: string, highRisk = false): FieldState {
  const e: AuditEntry = { id: `au-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), by, action, target, detail, highRisk };
  return { ...s, audit: [e, ...s.audit].slice(0, 500) };
}
