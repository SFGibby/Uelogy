// Plot / Campaign CSV
// A small CSV reader for lead files (runs in the browser, no packages):
// commas or semicolons or tabs, quoted fields with "" escapes and line breaks
// inside quotes, CRLF or LF. Plus the column guess and the import plan that
// matches rows against leads Plot already has.

import type { FieldState, Lead, Zone } from '../../../lib/sales-ops/field/types';
import { normAddress, normPhone10, type CampaignLead } from './CampaignRules';

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const counts = [',', ';', '\t'].map(d => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1]);
  const delim = counts[0][1] > 1 ? counts[0][0] : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === '') quoted = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some(c => c.trim() !== '')) rows.push(row);
  return rows.map(r => r.map(c => c.trim()));
}

// Our fields, in the order the mapping shows them.
export const IMPORT_FIELDS = [
  { key: 'name', label: 'Name' },
  { key: 'phone', label: 'Phone' },
  { key: 'email', label: 'Email' },
  { key: 'address', label: 'Street address' },
  { key: 'city', label: 'City' },
  { key: 'zip', label: 'ZIP' },
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number]['key'];
export type ColumnMap = Record<ImportField, string>; // field -> column index as string, '' for none, FIRST_LAST for a joined name

export const FIRST_LAST = 'first+last';

const GUESS: Record<ImportField, RegExp> = {
  name: /^(full ?name|name|owner|owner ?name|homeowner|contact|customer)$/i,
  phone: /(phone|mobile|cell|tel)/i,
  email: /e-?mail/i,
  address: /(address|street|addr)/i,
  city: /^(city|town)$/i,
  zip: /(zip|postal|post ?code)/i,
};

export function guessColumns(headers: string[]): ColumnMap {
  const m: ColumnMap = { name: '', phone: '', email: '', address: '', city: '', zip: '' };
  const used = new Set<number>();
  for (const f of IMPORT_FIELDS) {
    const i = headers.findIndex((h, ix) => !used.has(ix) && GUESS[f.key].test(h.trim()));
    if (i >= 0) { m[f.key] = String(i); used.add(i); }
  }
  if (!m.name && headers.some(h => /first/i.test(h)) && headers.some(h => /last/i.test(h))) m.name = FIRST_LAST;
  return m;
}

export interface RowValues { name: string; phone: string; email: string; address: string; city: string; zip: string }

export function readRow(headers: string[], row: string[], m: ColumnMap): RowValues {
  const get = (k: ImportField) => {
    const v = m[k];
    if (!v) return '';
    if (v === FIRST_LAST) {
      const fi = headers.findIndex(h => /first/i.test(h));
      const li = headers.findIndex(h => /last/i.test(h));
      return `${row[fi] ?? ''} ${row[li] ?? ''}`.replace(/\s+/g, ' ').trim();
    }
    return (row[Number(v)] ?? '').trim();
  };
  return { name: get('name'), phone: get('phone'), email: get('email'), address: get('address'), city: get('city'), zip: get('zip') };
}

// What an import would do, computed before anything is saved.
export interface ImportPlan {
  add: Lead[];
  merges: Map<string, Partial<Lead>>; // existing lead id -> fields filled in
  matched: number;
  merged: number;
  skipped: number;
  elsewhere: number; // matched a lead that sits in another campaign (left there)
}

export function planImport(
  s: FieldState, campaignId: string, importId: string, by: string,
  headers: string[], rows: string[][], m: ColumnMap, zone: Zone,
): ImportPlan {
  const byPhone = new Map<string, Lead>();
  const byAddr = new Map<string, Lead>();
  for (const l of s.leads) {
    const p = normPhone10(l.phone);
    if (p.length === 10 && !byPhone.has(p)) byPhone.set(p, l);
    const a = normAddress(l.address);
    if (a && !byAddr.has(a)) byAddr.set(a, l);
  }
  const plan: ImportPlan = { add: [], merges: new Map(), matched: 0, merged: 0, skipped: 0, elsewhere: 0 };
  const seen = new Set<string>();
  const now = new Date().toISOString();
  rows.forEach((row, i) => {
    const v = readRow(headers, row, m);
    const p = normPhone10(v.phone);
    const a = normAddress(v.address);
    if (p.length !== 10 && !a) { plan.skipped++; return; }
    const key = p.length === 10 ? `p${p}` : `a${a}`;
    if (seen.has(key) || (a && seen.has(`a${a}`))) { plan.skipped++; return; }
    seen.add(key); if (a) seen.add(`a${a}`);
    const hit = (p.length === 10 && byPhone.get(p)) || (a && byAddr.get(a)) || undefined;
    if (hit) {
      if (hit.campaignId !== campaignId) { plan.elsewhere++; plan.matched++; return; }
      const fill: Partial<Lead> = {};
      if (!hit.email && v.email) fill.email = v.email;
      if (!normPhone10(hit.phone) && p.length === 10) fill.phone = v.phone;
      if (!hit.name.trim() && v.name) fill.name = v.name;
      if (!hit.address.trim() && v.address) fill.address = v.address;
      if (!hit.city.trim() && v.city) fill.city = v.city;
      if (Object.keys(fill).length) {
        plan.merges.set(hit.id, { ...(plan.merges.get(hit.id) ?? {}), ...fill });
        plan.merged++;
      } else plan.matched++;
      return;
    }
    const lead: CampaignLead = {
      id: `${importId}-r${i}`,
      name: v.name || 'Homeowner',
      phone: v.phone,
      address: v.address,
      city: v.city,
      zone,
      campaignId,
      attempts: 0,
      monthlyBill: 0,
      utility: '',
      pool: 'untouched',
      importId,
      addedBy: by,
      addedAt: now,
    };
    if (v.email) lead.email = v.email;
    if (v.zip) lead.zip = v.zip;
    plan.add.push(lead);
  });
  return plan;
}
