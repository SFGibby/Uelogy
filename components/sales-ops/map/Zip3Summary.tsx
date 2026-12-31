'use client';

// Zip3Summary -- persistent sidebar panel for the drilled ZIP3.
// Companion to StateSummary. When the map is drilled into a ZIP3 (filter.zip3
// is set), this renders at the top of the aside with the same depth of detail
// the hover tooltip shows -- but it stays on screen while the rep explores.
//
// Mirrors StateSummary's visual language: dark card, mono kickers, SUN accent
// on the title, and a compact grid of values.

import { useMemo } from 'react';
import type { FilterState, Agg, EpcIndex, Zip3Meta } from './types';
import { METRIC_INDEX } from './types';
import { getAgg, pickMetric, installCount } from './heat';
import { useEnerfloCoverage, type EnerfloCoverage } from './useMapData';
import { GIBSON } from '../../../lib/sales-ops/reporting-design';
import ZipGroupHelp from './ZipGroupHelp';

const SANS = GIBSON.fontSans;
const MONO = GIBSON.fontMono;
const SURFACE = GIBSON.surface;
const LINE = GIBSON.line;
const LINE_HI = GIBSON.lineHi;
const TEXT = GIBSON.text;
const SUBTLE = GIBSON.subtle;
const MUTED = GIBSON.muted;
const SUN = GIBSON.sun;

interface Props {
  filter: FilterState;
  agg: Agg;
  esIndex: EpcIndex;
  zip3: Zip3Meta[];
  onClear?: () => void;
}

export default function Zip3Summary({ filter, agg, esIndex, zip3, onClear }: Props) {
  const enerflo = useEnerfloCoverage();
  const p = filter.zip3;
  if (!p) return null;

  const meta = useMemo<Zip3Meta | undefined>(
    () => zip3.find(z => z.p === p),
    [p, zip3],
  );

  const row = useMemo(() => getAgg(agg, 'Z3', filter, p), [agg, filter, p]);
  const med = pickMetric(row, 'med');
  // National/company median under the current filter -- same key pattern used
  // by MapCanvas.companyMedian (section "T", scope "ALL").
  const companyMed = useMemo<number | null>(() => {
    const inc = filter.channel === 'E' ? filter.inc : 0;
    const key = `T|${filter.window}|${filter.channel}|${inc}|ALL|`;
    const r = agg[key] ?? null;
    return pickMetric(r, 'med');
  }, [agg, filter.window, filter.channel, filter.inc]);
  const volume = installCount(row);

  // Enerflo eligibility at ZIP3 grain: true if any ZIP5 in this prefix is
  // covered under the user's zipLookup (ZIP5 -> market metadata).
  const inEnerflo = useMemo(() => {
    if (!enerflo) return false;
    for (const [zip5] of enerflo.zipLookup) {
      if (zip5.startsWith(p)) return true;
    }
    return false;
  }, [enerflo, p]);

  // Top 5 EPCs operating in this ZIP3 under the current channel filter.
  const epcs = useMemo(() => {
    if (!p || filter.channel !== 'E' || !meta) return [];
    const key = `${filter.window}|${filter.inc}|${p}`;
    const rows = esIndex.get(key) ?? [];
    return [...rows]
      .map(r => ({
        epc: r.epc,
        installs: Number(r.row[0] ?? 0),
        median: r.row[METRIC_INDEX.med] as number | null,
      }))
      .filter(r => r.installs > 0)
      .sort((a, b) => b.installs - a.installs)
      .slice(0, 5);
  }, [p, filter.channel, filter.window, filter.inc, esIndex, meta]);

  if (!meta) return null;

  const vsCompany = med != null && companyMed != null ? Math.round(med - companyMed) : null;
  const vsLabel = vsCompany == null
    ? '--'
    : vsCompany === 0
      ? 'on pace'
      : vsCompany < 0
        ? `${Math.abs(vsCompany)}d faster`
        : `${vsCompany}d slower`;
  const vsColor = vsCompany == null ? MUTED : vsCompany <= 0 ? '#5EE493' : '#FF8A70';

  return (
    <section
      style={{
        background: SURFACE,
        border: `1px solid ${LINE_HI}`,
        borderRadius: 12,
        padding: '18px 20px',
        marginBottom: 14,
        fontFamily: SANS,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.24em', color: MUTED, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 8 }}>
            Zip Group · {meta.st} <ZipGroupHelp />
          </div>
          <div style={{ fontFamily: MONO, fontSize: 22, color: SUN, letterSpacing: '0.06em', marginTop: 4 }}>
            {p}xx
          </div>
          <div style={{ fontSize: 13, color: SUBTLE, marginTop: 2 }}>
            {meta.city}
          </div>
        </div>
        {onClear && (
          <button
            onClick={onClear}
            style={{
              background: 'transparent',
              border: `1px solid ${LINE_HI}`,
              color: SUBTLE,
              borderRadius: 999,
              padding: '5px 10px',
              fontFamily: MONO,
              fontSize: 10,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              cursor: 'pointer',
              flexShrink: 0,
            }}
            title="Clear Zip Group"
          >
            Clear
          </button>
        )}
      </div>

      <div
        style={{
          marginTop: 14,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))',
          gap: 12,
          borderTop: `1px solid ${LINE}`,
          paddingTop: 14,
        }}
      >
        <Stat label="Median" value={med != null ? `${Math.round(med)}d` : '--'} tone={TEXT} />
        <Stat label="Company" value={companyMed != null ? `${Math.round(companyMed)}d` : '--'} tone={SUBTLE} />
        <Stat label="vs Company" value={vsLabel} tone={vsColor} />
        <Stat label="Installs" value={volume.toLocaleString()} tone={TEXT} />
      </div>

      <div
        style={{
          marginTop: 12,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 10px',
          borderRadius: 999,
          background: inEnerflo ? 'rgba(94,228,147,0.12)' : 'rgba(255,255,255,0.05)',
          border: `1px solid ${inEnerflo ? 'rgba(94,228,147,0.35)' : LINE_HI}`,
          color: inEnerflo ? '#5EE493' : MUTED,
          fontFamily: MONO,
          fontSize: 10,
          letterSpacing: '0.18em',
          textTransform: 'uppercase',
        }}
      >
        {inEnerflo ? 'In Enerflo market' : 'Outside Enerflo market'}
      </div>

      {epcs.length > 0 && (
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${LINE}` }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.22em', color: MUTED, textTransform: 'uppercase', marginBottom: 8 }}>
            Top EPCs here
          </div>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {epcs.map(e => (
              <li key={e.epc} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 13, color: TEXT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {e.epc}
                </span>
                <span style={{ fontFamily: MONO, fontSize: 11, color: SUBTLE, whiteSpace: 'nowrap' }}>
                  {e.installs.toLocaleString()} {e.median != null ? `\u00b7 ${Math.round(e.median)}d` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div>
      <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.22em', color: MUTED, textTransform: 'uppercase', marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontFamily: MONO, fontSize: 16, color: tone, letterSpacing: '0.02em' }}>
        {value}
      </div>
    </div>
  );
}
