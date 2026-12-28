'use client';

// Plot / Campaign import
// Bring a CSV of leads into a campaign. The file is read in this browser and
// never sent anywhere on its own. Plot guesses which column is which, you fix
// anything it got wrong and check the first rows, then it matches rows to
// leads we already have (same phone or same street address), fills in blanks
// on those, and adds the rest as untouched leads tagged with the import. The
// counts are kept on the import record (state.imports) and an import can be
// undone, which takes out the leads it added. Both are in the change log.

import { useMemo, useRef, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { newId, useField } from './FieldStore';
import { useActor } from './Actor';
import { Drawer, Hint, Mono, Muted, Select } from './ui';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { dateOf, timeOf } from '../../../lib/sales-ops/field/labels';
import { nameOf } from '../../../lib/sales-ops/field/mock-data';
import type { Campaign, LeadImport, Zone } from '../../../lib/sales-ops/field/types';
import { FIRST_LAST, IMPORT_FIELDS, guessColumns, parseCsv, planImport, readRow, type ColumnMap, type ImportField } from './CampaignCsv';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 20000;

interface Loaded { fileName: string; headers: string[]; rows: string[][] }

function zoneFor(c: Campaign, leads: { campaignId: string; zone: Zone }[]): Zone {
  const counts = new Map<Zone, number>();
  for (const l of leads) if (l.campaignId === c.id) counts.set(l.zone, (counts.get(l.zone) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'east';
}

export default function CampaignImport({ c, onClose, onDone }: { c: Campaign; onClose: () => void; onDone: (msg: string) => void }) {
  const { state, update } = useField();
  const [me] = useActor();
  const [file, setFile] = useState<Loaded | null>(null);
  const [map, setMap] = useState<ColumnMap | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  function read(f: File) {
    setErr(null);
    if (f.size > MAX_BYTES) { setErr('That file is over 5 MB. Split it and bring it in a part at a time.'); return; }
    const r = new FileReader();
    r.onload = () => {
      const all = parseCsv(String(r.result ?? ''));
      if (all.length < 2) { setErr('That file has no rows under the header.'); return; }
      const [headers, ...rows] = all;
      if (rows.length > MAX_ROWS) { setErr(`That file has ${rows.length} rows. Plot takes up to ${MAX_ROWS} at a time.`); return; }
      setFile({ fileName: f.name, headers, rows });
      setMap(guessColumns(headers));
    };
    r.onerror = () => setErr('Could not read that file.');
    r.readAsText(f);
  }

  const zone = zoneFor(c, state.leads);
  const plan = useMemo(() => {
    if (!file || !map) return null;
    return planImport(state, c.id, 'preview', me, file.headers, file.rows, map, zone);
  }, [state, c.id, me, file, map, zone]);

  const ready = !!map && (!!map.phone || !!map.address);

  function commit() {
    if (!file || !map || !ready) return;
    const id = newId('imp');
    update(s => {
      const p = planImport(s, c.id, id, me, file.headers, file.rows, map, zone);
      const columnMap: Record<string, string> = {};
      for (const f of IMPORT_FIELDS) {
        const v = map[f.key];
        if (v) columnMap[f.key] = v === FIRST_LAST ? 'first + last' : file.headers[Number(v)] ?? '';
      }
      const rec: LeadImport = {
        id, fileName: file.fileName, campaignId: c.id, state: 'done', columnMap, rows: file.rows.length,
        added: p.add.length, matched: p.matched, merged: p.merged, skipped: p.skipped, by: me, at: new Date().toISOString(),
      };
      const leads = s.leads.map(l => {
        const fill = p.merges.get(l.id);
        return fill ? { ...l, ...fill } : l;
      });
      return addAudit(
        { ...s, leads: [...leads, ...p.add], imports: [rec, ...s.imports] },
        me, 'leads.import', c.name || 'Untitled',
        `${file.fileName}: ${p.add.length} added, ${p.matched} already here, ${p.merged} filled in, ${p.skipped} skipped`,
      );
    });
    onDone(`Brought in ${plan?.add.length ?? 0} new leads from ${file.fileName}`);
  }

  const preview = file && map ? file.rows.slice(0, 5).map(r => readRow(file.headers, r, map)) : [];
  const colOptions = file ? [{ id: '', label: 'Not in this file' }, ...file.headers.map((h, i) => ({ id: String(i), label: h || `Column ${i + 1}` }))] : [];

  return (
    <Drawer
      title="Import leads"
      sub={`Into ${c.name || 'this campaign'}`}
      onClose={onClose}
      footer={file ? (
        <>
          <FButton variant="ghost" onClick={() => { setFile(null); setMap(null); }} style={{ borderRadius: 2 }}>Pick another file</FButton>
          <FButton onClick={commit} disabled={!ready || !plan || (plan.add.length === 0 && plan.merged === 0)} style={{ borderRadius: 2 }}>
            Bring in {plan?.add.length ?? 0} lead{plan?.add.length === 1 ? '' : 's'}
          </FButton>
        </>
      ) : undefined}
    >
      {!file && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Muted style={{ fontSize: 13 }}>Pick a .csv file with one lead per row and a header row on top. It is read right here in your browser.</Muted>
          <input ref={input} type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={e => { const f = e.target.files?.[0]; if (f) read(f); e.target.value = ''; }} style={{ display: 'none' }} />
          <FButton onClick={() => input.current?.click()} style={{ borderRadius: 2, alignSelf: 'flex-start' }}>Choose a CSV file</FButton>
          {err && <div role="alert" style={{ color: FIELD.bad, fontSize: 13 }}>{err}</div>}
        </div>
      )}
      {file && map && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <div style={{ fontSize: 13, marginBottom: 10 }}><b>{file.fileName}</b> · <Mono>{file.rows.length}</Mono> rows</div>
            <div style={{ fontSize: 11, color: FIELD.inkSubtle, letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 6, display: 'flex' }}>
              Columns<Hint>Plot made a guess. Change any that are wrong. A phone or a street address is needed to match leads.</Hint>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 12px', alignItems: 'center' }}>
              {IMPORT_FIELDS.map(f => (
                <ColumnPick key={f.key} field={f.key} label={f.label} value={map[f.key]} options={f.key === 'name' && file.headers.some(h => /first/i.test(h)) && file.headers.some(h => /last/i.test(h)) ? [...colOptions, { id: FIRST_LAST, label: 'First name + last name' }] : colOptions}
                  onChange={v => setMap({ ...map, [f.key]: v })} />
              ))}
            </div>
            {!ready && <div role="alert" style={{ color: FIELD.warn, fontSize: 13, marginTop: 8 }}>Pick the phone or the street address column.</div>}
          </div>

          <div>
            <div style={{ fontSize: 11, color: FIELD.inkSubtle, letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 6 }}>First rows</div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
                <thead>
                  <tr>{IMPORT_FIELDS.map(f => <th key={f.key} style={{ textAlign: 'left', padding: '4px 8px 4px 0', color: FIELD.inkSubtle, fontWeight: 500, whiteSpace: 'nowrap', borderBottom: `1px solid ${FIELD.lineHi}` }}>{f.label}</th>)}</tr>
                </thead>
                <tbody>
                  {preview.map((v, i) => (
                    <tr key={i}>{IMPORT_FIELDS.map(f => <td key={f.key} style={{ padding: '5px 8px 5px 0', borderBottom: `1px solid ${FIELD.line}`, whiteSpace: 'nowrap', color: v[f.key] ? FIELD.ink : FIELD.inkMuted }}>{v[f.key] || '–'}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {plan && ready && (
            <div style={{ borderLeft: `2px solid ${FIELD.accent}`, padding: '8px 12px', background: FIELD.surfaceSub, fontSize: 13, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 10px' }}>
              <Mono style={{ fontWeight: 700 }}>{plan.add.length}</Mono><span>new, added as not tried</span>
              <Mono style={{ fontWeight: 700 }}>{plan.matched}</Mono><span>already in Plot, left as they are{plan.elsewhere ? ` (${plan.elsewhere} of them in another campaign)` : ''}</span>
              <Mono style={{ fontWeight: 700 }}>{plan.merged}</Mono><span>already here, blanks filled in from the file</span>
              <Mono style={{ fontWeight: 700 }}>{plan.skipped}</Mono><span>skipped: no phone or address, or a repeat in the file</span>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

function ColumnPick({ field, label, value, options, onChange }: { field: ImportField; label: string; value: string; options: Array<{ id: string; label: string }>; onChange: (v: string) => void }) {
  return (
    <>
      <span style={{ fontSize: 13, color: FIELD.inkBody }}>{label}</span>
      <Select ariaLabel={`Column for ${field}`} value={value} onChange={onChange} options={options} style={{ fontSize: 13, padding: '5px 8px', borderRadius: 2, width: '100%' }} />
    </>
  );
}

// Past imports for a campaign, newest first, with undo.
export function ImportHistory({ c, onToast }: { c: Campaign; onToast: (t: string) => void }) {
  const { state, update } = useField();
  const [me] = useActor();
  const list = state.imports.filter(i => i.campaignId === c.id).sort((a, b) => b.at.localeCompare(a.at));
  if (!list.length) return null;

  function undo(imp: LeadImport) {
    const mine = state.leads.filter(l => l.importId === imp.id);
    const worked = mine.filter(l => l.attempts > 0 || state.calls.some(x => x.leadId === l.id)).length;
    const msg = `Undo ${imp.fileName}? This takes out the ${mine.length} lead${mine.length === 1 ? '' : 's'} it added${worked ? `, including ${worked} someone has already called` : ''}. Blanks it filled in on older leads stay filled.`;
    if (!window.confirm(msg)) return;
    update(s => addAudit(
      {
        ...s,
        leads: s.leads.filter(l => l.importId !== imp.id),
        imports: s.imports.map(i => (i.id === imp.id ? { ...i, state: 'canceled' as const } : i)),
      },
      me, 'leads.import_undo', c.name || 'Untitled', `Undid ${imp.fileName}: took out ${mine.length} leads`,
    ));
    onToast(`Took out ${mine.length} leads from ${imp.fileName}`);
  }

  return (
    <div style={{ marginTop: 22 }}>
      <div style={{ fontSize: 11, color: FIELD.inkSubtle, letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 6 }}>Imports</div>
      {list.map(imp => (
        <div key={imp.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0', borderBottom: `1px solid ${FIELD.line}`, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontSize: 14, fontWeight: 600, textDecoration: imp.state === 'canceled' ? 'line-through' : undefined }}>{imp.fileName}</div>
            <Muted>
              {dateOf(imp.at)} {timeOf(imp.at)} by {nameOf(imp.by)} · <Mono>{imp.added}</Mono> added, <Mono>{imp.matched}</Mono> already here, <Mono>{imp.merged}</Mono> filled in, <Mono>{imp.skipped}</Mono> skipped
            </Muted>
          </div>
          {imp.state === 'canceled'
            ? <Muted>Undone</Muted>
            : <FButton small variant="ghost" onClick={() => undo(imp)} style={{ borderRadius: 2 }}>Undo</FButton>}
        </div>
      ))}
    </div>
  );
}
