// Sales Ops role cookie utility.
// Additive to the existing sales_ops_auth=1 cookie gate. Does not change that gate.
//
// Role cookie name: sales_ops_role
// Valid values:     salesops | leader | rep
// Missing cookie:   role resolves to null
//
// Server usage: getRole() reads via next/headers cookies().
// Client usage: useRole() reads via document.cookie (client component hook).

import type { SalesOpsRole } from './types';
import { BYPASS_ROLE_GATE } from './config';

const ROLE_COOKIE = 'sales_ops_role';

function parseRole(raw: string | undefined): SalesOpsRole {
  if (raw === 'salesops' || raw === 'leader' || raw === 'rep') return raw;
  return null;
}

// Server utility. Call from route handlers or server components.
export async function getRole(): Promise<SalesOpsRole> {
  if (BYPASS_ROLE_GATE) return 'salesops';
  const { cookies } = await import('next/headers');
  const store = await cookies();
  const raw = store.get(ROLE_COOKIE)?.value;
  return parseRole(raw);
}

// Client hook. Use in 'use client' components only.
// Reads the cookie string directly; no React state, no fetch.
export function useRole(): SalesOpsRole {
  if (BYPASS_ROLE_GATE) return 'salesops';
  if (typeof document === 'undefined') return null;
  const match = document.cookie
    .split('; ')
    .find(row => row.startsWith(`${ROLE_COOKIE}=`));
  if (!match) return null;
  const raw = match.split('=')[1];
  return parseRole(raw);
}

// Check whether a role has Sales Ops write access.
// Used in route handlers before any write operation.
export function isSalesOps(role: SalesOpsRole): boolean {
  return role === 'salesops';
}
