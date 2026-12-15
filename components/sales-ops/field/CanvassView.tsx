'use client';

// Plot / Canvass
// Real street map. Pins are homes, colored by the last door result. Tap a pin
// to log a knock; tap any building or spot to add a home there (the address is
// looked up automatically). Filter pins by result or rep, find yourself, and
// outline campaign territories right on the map.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip, FTable } from './primitives';
import { newId, useField } from './FieldStore';
import BookVisitForm from './BookVisitForm';
import MapView from './MapView';
import { AddressLink, Drawer, Empty, FilterChip, Hint, Label, Muted, Mono, SectionHeader, Segmented, Select, Toast, inputStyle, useToast } from './ui';
import { DOOR_COLORS, dayKey, doorSetters, nameOf } from '../../../lib/sales-ops/field/mock-data';
import { timeOf } from '../../../lib/sales-ops/field/labels';
import { bounds, inRing, meters, type LngLat } from '../../../lib/sales-ops/field/geo';
import { SATELLITE_AVAILABLE, type Basemap, type MapArea, type MapFocus, type MapPin, type MapTap } from '../../../lib/sales-ops/field/map-provider';
import { DEMO_CENTER } from '../../../lib/sales-ops/field/demo-homes';
import { directionsUrl } from '../../../lib/sales-ops/field/directions';
import type { CallLog, CallOutcome, Campaign, DoorAction, DoorStatus, FieldState, Home, Knock, Lead } from '../../../lib/sales-ops/field/types';
import { CALL_OUTCOME } from '../../../lib/sales-ops/field/labels';
import { smsHref, telHref, toE164 } from '../../../lib/sales-ops/field/dialer';
import { useIsNarrow } from '../useBreakpoint';

const ACTION_LABEL: Record<DoorAction, string> = {
  none: 'Just log it',
  capture: 'Ask for name and phone',
  book: 'Book a visit',
  block: 'Never knock again',
};

const AREA_COLORS = ['#1a73e8', '#d93025', '#188038', '#e37400', '#9334e6', '#007b83'];
const UNTOUCHED = '__untouched';

export function homeAddress(h: Pick<Home, 'number' | 'street'>): string {
  return `${h.number} ${h.street}`.trim() || 'Address not set';
}

// The territory a point falls in, if any.
function campaignAt(campaigns: Campaign[], p: LngLat): string {
  return campaigns.find(c => c.area && inRing(p, c.area))?.id ?? '';
}

type Draft = { lat: number; lng: number; number: string; street: string; city: string; zip: string; looking: boolean; note?: string };

export default function CanvassView() {
  const { state, update, today } = useField();
  const narrow = useIsNarrow();
  const setters = doorSetters().filter(u => u.status === 'active');
  const [rep, setRep] = useState(() => doorSetters().find(u => u.status === 'active')?.id ?? '');
  const [homeId, setHomeId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState(false);
  const [toast, showToast] = useToast();
  const [basemap, setBasemap] = useState<Basemap>('map');
  const [resultFilter, setResultFilter] = useState<Set<string>>(new Set());
  const [repFilter, setRepFilter] = useState('');
  const [me, setMe] = useState<{ lng: number; lat: number; accuracy: number } | null>(null);
  const [watchId, setWatchId] = useState<number | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [drawing, setDrawing] = useState<LngLat[] | null>(null);
  const [savingArea, setSavingArea] = useState(false);

  const homes = state.homes;
  const statusById = useMemo(() => new Map(state.doorStatuses.map(s => [s.id, s])), [state.doorStatuses]);

  // Latest knock per home, how many knocks, and who knocked it.
  const byHome = useMemo(() => {
    const last = new Map<string, Knock>();
    const n = new Map<string, number>();
    const reps = new Map<string, Set<string>>();
    for (const k of [...state.knocks].sort((a, b) => a.at.localeCompare(b.at))) {
      last.set(k.homeId, k);
      n.set(k.homeId, (n.get(k.homeId) ?? 0) + 1);
      if (!reps.has(k.homeId)) reps.set(k.homeId, new Set());
      reps.get(k.homeId)!.add(k.repId);
    }
    return { last, n, reps };
  }, [state.knocks]);

  const visibleHomes = homes.filter(h => {
    const k = byHome.last.get(h.id);
    if (resultFilter.size && !resultFilter.has(k ? k.statusId : UNTOUCHED)) return false;
    if (repFilter && !byHome.reps.get(h.id)?.has(repFilter)) return false;
    return true;
  });

  const pins: MapPin[] = visibleHomes.map(h => {
    const k = byHome.last.get(h.id);
    return {
      id: h.id, lng: h.lng, lat: h.lat,
      color: k ? statusById.get(k.statusId)?.color ?? '#8B91B5' : null,
      count: byHome.n.get(h.id) ?? 0,
      selected: h.id === homeId,
    };
  });
  if (draft) pins.push({ id: '__draft', lng: draft.lng, lat: draft.lat, color: null, count: 0, selected: true });

  const areas: MapArea[] = state.campaigns.filter(c => c.area && c.area.length >= 3).map((c, i) => ({ id: c.id, label: c.name, ring: c.area!, color: AREA_COLORS[i % AREA_COLORS.length] }));

  const tKey = dayKey(today);
  const todayKnocks = state.knocks.filter(k => dayKey(new Date(k.at)) === tKey);
  const perRep = doorSetters().map(u => {
    const ks = todayKnocks.filter(k => k.repId === u.id);
    return {
      u,
      doors: ks.length,
      contacts: ks.filter(k => statusById.get(k.statusId)?.countsAsContact).length,
      booked: ks.filter(k => statusById.get(k.statusId)?.action === 'book').length,
    };
  }).filter(r => r.doors > 0 || r.u.status === 'active').sort((a, b) => b.doors - a.doors);

  const myLast = [...state.knocks].filter(k => k.repId === rep && k.id.startsWith('kn-')).sort((a, b) => b.at.localeCompare(a.at))[0];

  function undo() {
    if (!myLast) return;
    const h = homes.find(x => x.id === myLast.homeId);
    update(s => {
      const knocks = s.knocks.filter(k => k.id !== myLast.id);
      // A home added with this knock goes away with it.
      const orphan = h?.addedBy === rep && !knocks.some(k => k.homeId === myLast.homeId) && h.addedAt === myLast.at;
      return {
        ...s,
        knocks,
        homes: orphan ? s.homes.filter(x => x.id !== myLast.homeId) : s.homes,
        appointments: myLast.apptId ? s.appointments.filter(a => a.id !== myLast.apptId) : s.appointments,
      };
    });
    showToast(`Removed ${statusById.get(myLast.statusId)?.label ?? 'knock'} at ${h ? homeAddress(h) : 'that home'}`);
  }

  const onPinTap = (id: string) => {
    if (id === '__draft') return;
    setDraft(null);
    setHomeId(id);
  };

  const onMapTap = (t: MapTap) => {
    if (drawing) {
      setDrawing(d => [...(d ?? []), [t.lng, t.lat]]);
      return;
    }
    const at: LngLat = t.building ? [t.building.lng, t.building.lat] : [t.lng, t.lat];
    // A tap right on top of a known home opens it instead of adding a twin.
    const near = homes.find(h => meters([h.lng, h.lat], at) < 10);
    if (near) { setDraft(null); setHomeId(near.id); return; }
    setHomeId(null);
    setDraft({ lng: at[0], lat: at[1], number: '', street: '', city: '', zip: '', looking: true });
    fetch(`/api/sales-ops/field/geocode?lat=${at[1].toFixed(6)}&lng=${at[0].toFixed(6)}`)
      .then(r => r.ok ? r.json() : r.json().then(j => Promise.reject(new Error(j.error ?? 'lookup failed'))))
      .then((a: { number: string; street: string; city: string; zip: string }) => {
        setDraft(d => d && d.lng === at[0] && d.lat === at[1] ? { ...d, number: a.number, street: a.street, city: a.city, zip: a.zip, looking: false } : d);
      })
      .catch((e: Error) => {
        setDraft(d => d && d.lng === at[0] && d.lat === at[1] ? { ...d, looking: false, note: `${e.message}. Type the address in.` } : d);
      });
  };

  function locate() {
    if (!('geolocation' in navigator)) { showToast('This browser cannot share location.'); return; }
    if (watchId != null) {
      if (me) setFocus({ key: Date.now(), lng: me.lng, lat: me.lat, zoom: 18 });
      return;
    }
    let first = true;
    const id = navigator.geolocation.watchPosition(
      p => {
        const pos = { lng: p.coords.longitude, lat: p.coords.latitude, accuracy: p.coords.accuracy };
        setMe(pos);
        if (first) { first = false; setFocus({ key: Date.now(), lng: pos.lng, lat: pos.lat, zoom: 18 }); }
      },
      err => {
        showToast(err.code === err.PERMISSION_DENIED ? 'Location is blocked for this site. Allow it in your browser settings.' : 'Could not find your location.');
        navigator.geolocation.clearWatch(id);
        setWatchId(null);
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
    setWatchId(id);
  }

  function toggleResult(id: string) {
    setResultFilter(f => {
      const n = new Set(f);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  const knocked = homes.filter(h => byHome.last.has(h.id)).length;
  const home = homeId ? homes.find(h => h.id === homeId) ?? null : null;
  const mapH = narrow ? 'calc(100svh - 230px)' : 600;
  const allPoints: LngLat[] = homes.map(h => [h.lng, h.lat]);

  return (
    <div>
      <SectionHeader
        label="Canvass"
        sub={<><Mono>{knocked}/{homes.length}</Mono> knocked<Hint>Tap a pin to log a knock. Tap any building or spot to add a home there; the address fills in by itself. Hollow pins are not knocked yet.</Hint></>}
        right={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Muted>Knocking as</Muted>
            <Select ariaLabel="Knocking as" value={rep} onChange={setRep} options={setters.map(u => ({ id: u.id, label: u.name }))} />
            <FButton variant="ghost" small onClick={undo} disabled={!myLast}>Undo last knock</FButton>
          </div>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) 320px', gap: 16, alignItems: 'start' }}>
        <FCard noPad>
          {/* Toolbar */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '10px 12px', borderBottom: `1px solid ${FIELD.line}`, overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <FButton small onClick={locate} style={{ whiteSpace: 'nowrap' }}>{watchId != null ? 'Center on me' : 'Locate me'}</FButton>
            {SATELLITE_AVAILABLE && (
              <Segmented<Basemap> options={[{ id: 'map', label: 'Map' }, { id: 'satellite', label: 'Satellite' }]} value={basemap} onChange={setBasemap} />
            )}
            <Select
              ariaLabel="Show homes knocked by"
              value={repFilter}
              onChange={setRepFilter}
              options={[{ id: '', label: 'All reps' }, ...doorSetters().map(u => ({ id: u.id, label: u.name }))]}
              style={{ fontSize: 13, padding: '5px 8px', flexShrink: 0 }}
            />
            <FButton small variant="ghost" onClick={() => setFocus({ key: Date.now(), lng: DEMO_CENTER[0], lat: DEMO_CENTER[1], bounds: bounds(allPoints) ?? undefined })} style={{ whiteSpace: 'nowrap' }}>
              Fit all homes
            </FButton>
            <FButton small variant="ghost" onClick={() => { setDrawing([]); setHomeId(null); setDraft(null); }} disabled={!!drawing} style={{ whiteSpace: 'nowrap' }}>
              Draw territory
            </FButton>
          </div>
          <div style={{ display: 'flex', gap: 6, padding: '8px 12px', borderBottom: `1px solid ${FIELD.line}`, overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <FilterChip active={resultFilter.size === 0} onClick={() => setResultFilter(new Set())}>All results</FilterChip>
            <FilterChip active={resultFilter.has(UNTOUCHED)} onClick={() => toggleResult(UNTOUCHED)}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}><Dot color={null} />Not knocked</span>
            </FilterChip>
            {state.doorStatuses.filter(s => s.visible).map(s => (
              <FilterChip key={s.id} active={resultFilter.has(s.id)} onClick={() => toggleResult(s.id)}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}><Dot color={s.color} />{s.label}</span>
              </FilterChip>
            ))}
          </div>

          <div style={{ position: 'relative' }}>
            <MapView
              initialCenter={DEMO_CENTER}
              initialZoom={16.3}
              basemap={basemap}
              pins={pins}
              areas={areas}
              draft={drawing}
              me={me}
              focus={focus}
              onPinTap={onPinTap}
              onMapTap={onMapTap}
              height={mapH}
            />
            {drawing && (
              <div style={{ position: 'absolute', left: 10, right: 10, top: 10, background: FIELD.surface, border: `1px solid ${FIELD.lineHi}`, borderRadius: FIELD.radiusCard, padding: '10px 12px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', boxShadow: FIELD.shadowDrawer }}>
                <span style={{ fontSize: 13, flex: 1, minWidth: 160 }}>
                  Tap the map to outline the territory. <Mono>{drawing.length}</Mono> points.
                </span>
                <FButton small variant="ghost" onClick={() => setDrawing(d => (d ?? []).slice(0, -1))} disabled={drawing.length === 0}>Undo point</FButton>
                <FButton small variant="ghost" onClick={() => setDrawing(null)}>Cancel</FButton>
                <FButton small onClick={() => setSavingArea(true)} disabled={drawing.length < 3}>Finish</FButton>
              </div>
            )}
          </div>
          <div style={{ padding: '6px 12px', fontSize: 12, color: FIELD.inkSubtle }}>
            <Mono>{visibleHomes.length}</Mono> of <Mono>{homes.length}</Mono> shown
          </div>
        </FCard>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <FCard title="Knocks today" titleRight={<Mono style={{ fontSize: 13 }}>{todayKnocks.length}</Mono>} noPad>
            <FTable
              compact
              headers={[{ label: 'Rep', align: 'left' }, { label: 'Doors', mono: true }, { label: 'Talked', mono: true }, { label: 'Booked', mono: true }]}
              rows={perRep.map(r => ({
                cells: [
                  <span key="n" style={{ fontWeight: r.u.id === rep ? 700 : 400 }}>{r.u.name}</span>,
                  r.doors, r.contacts, r.booked,
                ],
              }))}
            />
          </FCard>
          <TerritoryList state={state} onShow={c => { const b = bounds(c.area ?? []); if (b) setFocus({ key: Date.now(), lng: 0, lat: 0, bounds: b }); }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <FButton small variant="ghost" onClick={() => setEditing(true)} style={{ borderRadius: 2 }}>Edit door results</FButton>
            <Hint>The buttons a rep sees at the door: name, pin color and what each one does. Changes reach every phone within a few seconds.</Hint>
          </div>
        </div>
      </div>

      {(home || draft) && (
        <HomeDrawer
          key={home?.id ?? `draft-${draft!.lng}-${draft!.lat}`}
          home={home}
          draft={home ? null : draft}
          setDraft={setDraft}
          rep={rep}
          knocks={home ? state.knocks.filter(k => k.homeId === home.id).sort((a, b) => b.at.localeCompare(a.at)) : []}
          statuses={state.doorStatuses}
          onClose={() => { setHomeId(null); setDraft(null); }}
          onLogged={msg => { showToast(msg); setHomeId(null); setDraft(null); }}
        />
      )}
      {savingArea && drawing && (
        <SaveAreaDrawer
          ring={drawing}
          onClose={() => setSavingArea(false)}
          onSaved={msg => { setSavingArea(false); setDrawing(null); showToast(msg); }}
        />
      )}
      {editing && <StatusEditor onClose={() => setEditing(false)} />}
      <Toast text={toast} />
    </div>
  );
}

function Dot({ color }: { color: string | null }) {
  return <span style={{ width: 10, height: 10, borderRadius: 999, background: color ?? 'transparent', border: color ? 'none' : `1.5px solid ${FIELD.inkMuted}`, flexShrink: 0 }} />;
}

function TerritoryList({ state, onShow }: { state: FieldState; onShow: (c: Campaign) => void }) {
  const withArea = state.campaigns.filter(c => c.area && c.area.length >= 3);
  const knockedIds = new Set(state.knocks.map(k => k.homeId));
  return (
    <FCard title="Territories" titleRight={<Mono style={{ fontSize: 13 }}>{withArea.length}</Mono>} noPad>
      {withArea.length === 0 ? <div style={{ padding: 12 }}><Muted>None yet<Hint>Use Draw territory above the map, tap the corners, then Finish.</Hint></Muted></div> : withArea.map((c, i) => {
        const inside = state.homes.filter(h => inRing([h.lng, h.lat], c.area!));
        const done = inside.filter(h => knockedIds.has(h.id)).length;
        return (
          <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderBottom: `1px solid ${FIELD.line}` }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: AREA_COLORS[i % AREA_COLORS.length], flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{c.name}</div>
              <Muted>{inside.length} homes inside, {done} knocked</Muted>
            </div>
            <FButton small variant="ghost" onClick={() => onShow(c)}>Show</FButton>
          </div>
        );
      })}
    </FCard>
  );
}

function SaveAreaDrawer({ ring, onClose, onSaved }: { ring: LngLat[]; onClose: () => void; onSaved: (msg: string) => void }) {
  const { state, update } = useField();
  const [target, setTarget] = useState<string>('__new');
  const [name, setName] = useState('');
  const inside = state.homes.filter(h => inRing([h.lng, h.lat], ring)).length;
  const ok = target !== '__new' || name.trim().length > 0;

  function save() {
    if (target === '__new') {
      const c: Campaign = {
        id: newId('cp'), name: name.trim(), territory: '', zips: [], homes: 0, addedByHand: 0, overlap: 0,
        inventory: { untouched: 0, backInPool: 0, working: 0, paused: 0, visitBooked: 0, exhausted: 0, blocked: 0, won: 0 },
        teamIds: [], spend: 0, appts: 0, closes: 0, leads: 0, hourlyCap: 4, refreshedDaysAgo: 0, notes: '', shape: [], area: ring,
      };
      update(s => ({ ...s, campaigns: [...s.campaigns, c] }));
      onSaved(`${c.name} saved with ${inside} homes inside`);
    } else {
      update(s => ({ ...s, campaigns: s.campaigns.map(c => c.id === target ? { ...c, area: ring } : c) }));
      onSaved(`Territory updated, ${inside} homes inside`);
    }
  }

  return (
    <Drawer title="Save territory" sub={`${ring.length} points, ${inside} homes inside`} onClose={onClose} footer={<><FButton variant="ghost" onClick={onClose}>Back</FButton><FButton disabled={!ok} onClick={save}>Save</FButton></>}>
      <Label>Use it for</Label>
      <Select
        ariaLabel="Campaign"
        value={target}
        onChange={setTarget}
        options={[{ id: '__new', label: 'A new campaign' }, ...state.campaigns.map(c => ({ id: c.id, label: `${c.name}${c.area ? ' (replace its territory)' : ''}` }))]}
        style={{ width: '100%', marginBottom: 12 }}
      />
      {target === '__new' && (
        <div><Label>Campaign name</Label><input value={name} onChange={e => setName(e.target.value)} style={inputStyle} placeholder="Gilbert north blitz" maxLength={80} /></div>
      )}
    </Drawer>
  );
}

function HomeDrawer({
  home, draft, setDraft, rep, knocks, statuses, onClose, onLogged,
}: {
  home: Home | null;
  draft: Draft | null;
  setDraft: (fn: (d: Draft | null) => Draft | null) => void;
  rep: string;
  knocks: Knock[];
  statuses: DoorStatus[];
  onClose: () => void;
  onLogged: (msg: string) => void;
}) {
  const { update, state } = useField();
  const [pending, setPending] = useState<DoorStatus | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const statusById = new Map(statuses.map(s => [s.id, s]));
  const blocked = knocks.some(k => statusById.get(k.statusId)?.action === 'block');
  const captured = knocks.find(k => k.contactName);
  const owner = home?.ownerName ?? '';
  const homeCalls = home ? callsForHome(state, home, knocks) : [];

  // Make sure the home exists before anything is logged against it.
  function ensureHome(s: FieldState, at: string): { s: FieldState; h: Home } {
    if (home) return { s, h: home };
    const d = draft!;
    const h: Home = {
      id: newId('hm'), lat: d.lat, lng: d.lng, number: d.number.trim(), street: d.street.trim(), city: d.city.trim(), zip: d.zip.trim(),
      campaignId: campaignAt(s.campaigns, [d.lng, d.lat]), ownerName: '', hasSolar: false, addedBy: rep, addedAt: at,
    };
    return { s: { ...s, homes: [...s.homes, h] }, h };
  }

  function log(st: DoorStatus, extra: Partial<Knock> = {}, more?: (s: FieldState, h: Home) => FieldState) {
    const at = new Date().toISOString();
    let label = '';
    update(s0 => {
      const { s, h } = ensureHome(s0, at);
      label = homeAddress(h);
      const knock: Knock = { id: newId('kn'), homeId: h.id, statusId: st.id, repId: rep, at, ...extra };
      const s1 = { ...s, knocks: [...s.knocks, knock] };
      return more ? more(s1, h) : s1;
    });
    onLogged(`${st.label} logged at ${label}`);
  }

  function tap(st: DoorStatus) {
    if (st.action === 'none') log(st);
    else setPending(st);
  }

  const addrOk = !!home || (!!draft && !draft.looking && draft.street.trim().length > 0);
  const title = home ? homeAddress(home) : draft?.looking ? 'Finding address' : draft?.street ? homeAddress(draft) : 'New home';
  const city = home ?? draft;

  return (
    <Drawer title={title} sub={home ? `${knocks.length} knock${knocks.length === 1 ? '' : 's'}, ${homeCalls.length} call${homeCalls.length === 1 ? '' : 's'}` : 'New home, saved when you log a result'} onClose={onClose}>
      {draft && !home && (
        <div style={{ marginBottom: 14 }}>
          {draft.note && <div style={{ fontSize: 13, color: FIELD.warn, marginBottom: 8 }}>{draft.note}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 8 }}>
            <div><Label>Number</Label><input aria-label="Number" value={draft.number} onChange={e => { const v = e.target.value; setDraft(d => d && { ...d, number: v }); }} style={inputStyle} inputMode="numeric" maxLength={12} disabled={draft.looking} /></div>
            <div><Label>Street</Label><input aria-label="Street" value={draft.street} onChange={e => { const v = e.target.value; setDraft(d => d && { ...d, street: v }); }} style={inputStyle} maxLength={80} disabled={draft.looking} placeholder={draft.looking ? 'Looking it up' : 'Street name'} /></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8, marginTop: 8 }}>
            <div><Label>City</Label><input aria-label="City" value={draft.city} onChange={e => { const v = e.target.value; setDraft(d => d && { ...d, city: v }); }} style={inputStyle} maxLength={60} disabled={draft.looking} /></div>
            <div><Label>ZIP</Label><input aria-label="ZIP" value={draft.zip} onChange={e => { const v = e.target.value; setDraft(d => d && { ...d, zip: v }); }} style={inputStyle} inputMode="numeric" maxLength={10} disabled={draft.looking} /></div>
          </div>
        </div>
      )}
      {blocked && (
        <div style={{ background: FIELD.chipBg.bad, color: FIELD.chipText.bad, padding: '8px 12px', borderRadius: FIELD.radius, fontSize: 13, marginBottom: 12 }}>
          This home is marked do not knock. Leave it alone.
        </div>
      )}
      {home && (
        <div style={{ marginBottom: 12, fontSize: 14 }}>
          <AddressLink href={directionsUrl({ lat: home.lat, lng: home.lng })}>{`${homeAddress(home)}, ${home.city}`}</AddressLink>
        </div>
      )}
      {home?.hasSolar && <div style={{ marginBottom: 10 }}><FChip variant="warn">Panels seen on roof</FChip></div>}
      {home && !pending && <HomePhone home={home} rep={rep} knocks={knocks} onLogged={onLogged} />}

      {!pending && (
        <>
          <Label>What happened at the door</Label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 18 }}>
            {statuses.filter(s => s.visible).map(s => (
              <button
                key={s.id}
                type="button"
                disabled={blocked || !addrOk}
                onClick={() => tap(s)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '12px 10px', minHeight: 48,
                  border: `1px solid ${FIELD.lineHi}`, borderLeft: `5px solid ${s.color}`, borderRadius: FIELD.radius,
                  background: FIELD.surface, color: FIELD.ink, fontFamily: FIELD.fontSans, fontSize: 14, fontWeight: 600,
                  textAlign: 'left', cursor: blocked || !addrOk ? 'not-allowed' : 'pointer', opacity: blocked || !addrOk ? 0.5 : 1,
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </>
      )}

      {pending?.action === 'capture' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
          <div style={{ fontWeight: 700 }}>{pending.label}</div>
          <div><Label>Name</Label><input value={name} onChange={e => setName(e.target.value)} style={inputStyle} placeholder="Homeowner name" maxLength={80} /></div>
          <div><Label>Phone</Label><input value={phone} onChange={e => setPhone(e.target.value)} style={inputStyle} inputMode="tel" placeholder="(480) 555-0100" maxLength={20} /></div>
          <Muted>Adds them to the call list.</Muted>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <FButton variant="ghost" onClick={() => setPending(null)}>Back</FButton>
            <FButton disabled={!name.trim()} onClick={() => log(pending, { contactName: name.trim(), contactPhone: phone.trim() }, (s, h) => {
              if (!phone.trim()) return { ...s, homes: s.homes.map(x => x.id === h.id ? { ...x, ownerName: name.trim() } : x) };
              const lead: Lead = {
                id: newId('ld'), name: name.trim(), phone: phone.trim(), address: homeAddress(h), city: h.city, zone: 'east',
                campaignId: h.campaignId || s.campaigns[0]?.id || '', attempts: 0, monthlyBill: 0, utility: '',
              };
              return { ...s, leads: [...s.leads, lead], homes: s.homes.map(x => x.id === h.id ? { ...x, ownerName: name.trim() } : x) };
            })}>Save</FButton>
          </div>
        </div>
      )}

      {pending?.action === 'block' && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 14, marginBottom: 12 }}>Mark this home so nobody on any team knocks it again?</div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <FButton variant="ghost" onClick={() => setPending(null)}>Back</FButton>
            <FButton variant="destructive" onClick={() => log(pending)}>Mark do not knock</FButton>
          </div>
        </div>
      )}

      {pending?.action === 'book' && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Book a visit from the door</div>
          <Muted>Door set for {nameOf(rep)}. Goes on the Calendar.</Muted>
          <div style={{ height: 10 }} />
          <div><Label>Homeowner</Label><input aria-label="Homeowner" value={name || captured?.contactName || owner} onChange={e => setName(e.target.value)} style={inputStyle} maxLength={80} /></div>
          <div style={{ height: 10 }} />
          <div><Label optional>Phone</Label><input aria-label="Phone" value={phone || captured?.contactPhone || ''} onChange={e => setPhone(e.target.value)} style={inputStyle} inputMode="tel" maxLength={20} /></div>
          <div style={{ height: 10 }} />
          <BookVisitForm
            campaignId={home?.campaignId || campaignAt(state.campaigns, [city!.lng, city!.lat]) || state.campaigns[0]?.id || ''}
            onCancel={() => setPending(null)}
            onBook={({ start, notes, closerId }) => {
              const apptId = newId('apn');
              log(pending, { apptId }, (s, h) => ({
                ...s,
                appointments: [...s.appointments, {
                  id: apptId,
                  homeowner: (name || captured?.contactName || owner || 'Homeowner').trim(),
                  phone: (phone || captured?.contactPhone || '').trim(),
                  address: homeAddress(h),
                  city: h.city,
                  zone: 'east',
                  campaignId: h.campaignId || s.campaigns[0]?.id || '',
                  setterId: rep,
                  source: 'door',
                  closerId,
                  start,
                  createdAt: new Date().toISOString(),
                  state: closerId ? 'booked' : 'open',
                  utility: '',
                  monthlyBill: 0,
                  hasBattery: false,
                  notes,
                }],
              }));
            }}
          />
        </div>
      )}

      {home && (
        <>
          <Label>History at this home</Label>
          {knocks.length === 0 && homeCalls.length === 0 ? <Empty>No one has knocked or called here yet.</Empty> : (
            <div style={{ border: `1px solid ${FIELD.line}`, borderRadius: FIELD.radius }}>
              {[
                ...knocks.map(k => ({ at: k.at, key: k.id, kind: 'knock' as const, k })),
                ...homeCalls.map(c => ({ at: c.at, key: c.id, kind: 'call' as const, c })),
              ].sort((x, y) => y.at.localeCompare(x.at)).map(row => {
                const st = row.kind === 'knock' ? statusById.get(row.k.statusId) : null;
                const who = row.kind === 'knock' ? row.k.repId : row.c.dialerId;
                return (
                  <div key={row.key} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 10px', borderBottom: `1px solid ${FIELD.lineLight}`, fontSize: 13 }}>
                    {row.kind === 'knock'
                      ? <span style={{ width: 10, height: 10, borderRadius: 999, background: st?.color ?? FIELD.inkMuted, flexShrink: 0 }} />
                      : <span aria-hidden style={{ width: 10, height: 10, borderRadius: 2, border: `2px solid ${FIELD.inkSubtle}`, flexShrink: 0 }} />}
                    <span style={{ fontWeight: 600 }}>{row.kind === 'knock' ? (st?.label ?? 'Removed result') : `Call: ${CALL_OUTCOME[row.c.outcome].label}`}</span>
                    {row.kind === 'knock' && row.k.contactName && <Muted>{row.k.contactName}</Muted>}
                    <span style={{ marginLeft: 'auto', color: FIELD.inkSubtle, whiteSpace: 'nowrap' }}>{nameOf(who).split(' ')[0]}, {new Date(row.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} {timeOf(row.at)}</span>
                  </div>
                );
              })}
            </div>
          )}
          {owner && <div style={{ marginTop: 14, fontSize: 12, color: FIELD.inkSubtle }}>Owner on record: {owner}.</div>}
        </>
      )}
    </Drawer>
  );
}

// ---------------------------------------------------------------------------
// Phone on a pin: tap to call from your own phone (iPhone, or a Mac through
// the iPhone). The tap is logged as a call right away, so the pin's call count
// is right even if nobody picks a result; picking one updates that same row.

const norm = (p: string | undefined) => (p ? toE164(p) : '');

// Leads on the call list that belong to this home (same address, or a number seen here).
function leadsForHome(state: FieldState, home: Home, knocks: Knock[]): Lead[] {
  const phones = new Set([home.phone, ...knocks.map(k => k.contactPhone)].map(norm).filter(Boolean));
  const addr = homeAddress(home).toLowerCase();
  return state.leads.filter(l => (l.address.toLowerCase() === addr && (!l.city || !home.city || l.city === home.city)) || phones.has(norm(l.phone)));
}

function phonesForHome(state: FieldState, home: Home, knocks: Knock[]): string[] {
  const addr = homeAddress(home).toLowerCase();
  const all = [
    home.phone,
    ...[...knocks].reverse().map(k => k.contactPhone),
    ...leadsForHome(state, home, knocks).map(l => l.phone),
    ...state.appointments.filter(a => a.address.toLowerCase() === addr).map(a => a.phone),
  ].filter((p): p is string => !!p && p.trim().length > 0);
  const seen = new Set<string>();
  return all.filter(p => { const n = norm(p); if (seen.has(n)) return false; seen.add(n); return true; });
}

export function callsForHome(state: FieldState, home: Home, knocks: Knock[]): CallLog[] {
  const leadIds = new Set(leadsForHome(state, home, knocks).map(l => l.id));
  const phones = new Set(phonesForHome(state, home, knocks).map(norm));
  return state.calls.filter(c => c.homeId === home.id || (c.leadId && leadIds.has(c.leadId)) || (c.phone && phones.has(c.phone)));
}

const PIN_RESULTS: CallOutcome[] = ['connected', 'no_answer', 'voicemail', 'not_interested', 'bad_number', 'do_not_contact'];

function HomePhone({ home, rep, knocks, onLogged }: { home: Home; rep: string; knocks: Knock[]; onLogged: (msg: string) => void }) {
  const { state, update } = useField();
  const phones = phonesForHome(state, home, knocks);
  const calls = callsForHome(state, home, knocks).sort((a, b) => b.at.localeCompare(a.at));
  const lead = leadsForHome(state, home, knocks)[0];
  const dnc = !!lead?.dnc;
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState('');
  const phone = phones[0];

  function dialed(p: string) {
    const call: CallLog = { id: newId('call'), leadId: lead?.id ?? '', homeId: home.id, phone: toE164(p), dialerId: rep, outcome: 'dialed', at: new Date().toISOString(), provider: 'manual' };
    setPendingId(call.id);
    update(s => ({ ...s, calls: [...s.calls, call], leads: s.leads.map(l => l.id === lead?.id ? { ...l, attempts: l.attempts + 1 } : l) }));
  }
  function result(o: CallOutcome) {
    const id = pendingId;
    if (!id) return;
    setPendingId(null);
    const at = new Date().toISOString();
    update(s => ({
      ...s,
      calls: s.calls.map(c => c.id === id ? { ...c, outcome: o } : c),
      leads: o === 'do_not_contact' ? s.leads.map(l => l.id === lead?.id ? { ...l, dnc: { by: rep, at, reason: 'Asked us to stop calling' } } : l) : s.leads,
    }));
    onLogged(`${CALL_OUTCOME[o].label} logged at ${homeAddress(home)}`);
  }
  function savePhone() {
    const p = val.trim();
    if (!p) return;
    update(s => ({ ...s, homes: s.homes.map(h => h.id === home.id ? { ...h, phone: p } : h) }));
    setEditing(false);
    setVal('');
  }

  const last = calls[0];
  const linkBtn = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '0 18px', borderRadius: FIELD.radius, fontSize: 15, fontWeight: 700, textDecoration: 'none' } as const;

  return (
    <div style={{ marginBottom: 16 }}>
      <Label>Phone</Label>
      {phone && !editing ? (
        <>
          {dnc ? (
            <div style={{ background: FIELD.chipBg.bad, color: FIELD.chipText.bad, padding: '8px 12px', borderRadius: FIELD.radius, fontSize: 13 }}>Do not call. Calling and texting are off for this household.</div>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <a href={telHref(phone)} onClick={() => dialed(phone)} style={{ ...linkBtn, background: FIELD.accent, color: FIELD.accentInk }}>Call {phone}</a>
              <a href={smsHref(phone, '')} style={{ ...linkBtn, border: `1px solid ${FIELD.lineHi}`, color: FIELD.ink, fontWeight: 600 }}>Text</a>
              <button type="button" onClick={() => { setVal(phone); setEditing(true); }} style={{ background: 'none', border: 'none', color: FIELD.inkSubtle, fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>Change</button>
            </div>
          )}
          {phones.length > 1 && <Muted>Other numbers seen here: {phones.slice(1).join(', ')}</Muted>}
          <div style={{ marginTop: 8, fontSize: 13, color: FIELD.inkBody }}>
            {calls.length === 0 ? 'Not called yet.' : `Called ${calls.length} time${calls.length === 1 ? '' : 's'}. Last: ${new Date(last.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${CALL_OUTCOME[last.outcome].label.toLowerCase()}, by ${nameOf(last.dialerId).split(' ')[0]}.`}
          </div>
          {pendingId && (
            <div style={{ marginTop: 10, padding: 10, border: `1px solid ${FIELD.lineHi}`, borderRadius: FIELD.radius }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>How did the call go?</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {PIN_RESULTS.map(o => <FButton key={o} small variant={o === 'do_not_contact' ? 'destructive' : 'ghost'} onClick={() => result(o)}>{CALL_OUTCOME[o].label}</FButton>)}
              </div>
              <Muted>The call is already counted. Pick a result or close this.</Muted>
            </div>
          )}
        </>
      ) : (
        <div style={{ display: 'flex', gap: 8 }}>
          <input aria-label="Phone number" value={val} onChange={e => setVal(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') savePhone(); }} style={inputStyle} inputMode="tel" placeholder="(480) 555-0100" maxLength={20} />
          <FButton disabled={!val.trim()} onClick={savePhone}>Save</FButton>
          {editing && <FButton variant="ghost" onClick={() => setEditing(false)}>Cancel</FButton>}
        </div>
      )}
    </div>
  );
}

function StatusEditor({ onClose }: { onClose: () => void }) {
  const { state, update } = useField();
  const list = state.doorStatuses;

  function patch(id: string, p: Partial<DoorStatus>) {
    update(s => ({ ...s, doorStatuses: s.doorStatuses.map(d => d.id === id ? { ...d, ...p } : d) }));
  }
  function move(i: number, dir: -1 | 1) {
    update(s => {
      const arr = [...s.doorStatuses];
      const j = i + dir;
      if (j < 0 || j >= arr.length) return s;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { ...s, doorStatuses: arr };
    });
  }
  function add() {
    update(s => ({ ...s, doorStatuses: [...s.doorStatuses, { id: newId('ds'), label: 'New result', color: '#2DD4BF', action: 'none', countsAsContact: true, visible: true }] }));
  }

  return (
    <Drawer title="Door results" sub="Order here is the order reps see." onClose={onClose} footer={<FButton onClick={add}>Add a result</FButton>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {list.map((d, i) => (
          <div key={d.id} style={{ border: `1px solid ${FIELD.lineHi}`, borderLeft: `5px solid ${d.color}`, borderRadius: FIELD.radius, padding: 10, opacity: d.visible ? 1 : 0.6 }}>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input aria-label="Name" value={d.label} onChange={e => patch(d.id, { label: e.target.value })} style={{ ...inputStyle, fontSize: 14, padding: '6px 8px' }} maxLength={40} />
              <FButton small variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">Up</FButton>
              <FButton small variant="ghost" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Move down">Down</FButton>
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', margin: '8px 0' }}>
              {DOOR_COLORS.map(c => (
                <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => patch(d.id, { color: c })}
                  style={{ width: 22, height: 22, borderRadius: 999, background: c, border: d.color === c ? `2px solid ${FIELD.ink}` : '2px solid transparent', outline: d.color === c ? `2px solid ${FIELD.paper}` : 'none', outlineOffset: -4, cursor: 'pointer' }} />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
              <Select ariaLabel="What it does" value={d.action} onChange={v => patch(d.id, { action: v })} options={(Object.keys(ACTION_LABEL) as DoorAction[]).map(a => ({ id: a, label: ACTION_LABEL[a] }))} style={{ fontSize: 13, padding: '4px 8px' }} />
              <label style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                <input type="checkbox" checked={d.countsAsContact} onChange={e => patch(d.id, { countsAsContact: e.target.checked })} /> Counts as talked
              </label>
              <label style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                <input type="checkbox" checked={d.visible} onChange={e => patch(d.id, { visible: e.target.checked })} /> Show to reps
              </label>
            </div>
          </div>
        ))}
      </div>
    </Drawer>
  );
}
