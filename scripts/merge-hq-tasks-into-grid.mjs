// Copy every row of the old HQ `tasks` table into The Grid (`grid_tasks`).
//
//   node --env-file=.env.local scripts/merge-hq-tasks-into-grid.mjs            # run
//   node --env-file=.env.local scripts/merge-hq-tasks-into-grid.mjs --dry-run  # preview
//
// Copies only. Never deletes or edits a row in `tasks`.
// Idempotent: each copied card keeps the same id as its source row, so rows
// already in grid_tasks are skipped on a re-run. Re-run it any time new rows
// land in `tasks` (the HQ sync still writes there) to pull them onto the board.
//
// Field mapping
//   title                  -> title
//   details + project      -> description
//   status today / in_progress / blocked -> stage "Active"
//   status this_week       -> stage "Reactive"
//   status backlog         -> stage "Proactive"
//   status done, or source hq_removed -> archived (shows in the Bin, restorable)
//   blocker                -> blocked_reason
//   priority 1 / 2 / 3 (P0 / P1 / P2) -> 0 Critical / 2 Mid / 3 Low
//   lane                   -> owner (grid_types row named after the lane; created if missing)
//   created_at, updated_at -> kept

import { createClient } from '@supabase/supabase-js';

const DRY = process.argv.includes('--dry-run');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Run with --env-file=.env.local');
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

const STAGE_FOR_STATUS = {
  today: 'Active',
  in_progress: 'Active',
  blocked: 'Active',
  this_week: 'Reactive',
  backlog: 'Proactive',
  done: 'Proactive',
};
const PRIORITY = { 1: 0, 2: 2, 3: 3 };
const LANE_OWNER = {
  work: { name: 'Work', color: '#00f0ff' },
  'alf-sites': { name: 'ALF Sites', color: '#ff9ecd' },
  rsu: { name: 'Ride SU', color: '#00ff7f' },
  uelogy: { name: 'Uelogy', color: '#ff00ff' },
  personal: { name: 'Personal', color: '#ffe000' },
  planning: { name: 'Planning', color: '#f0a000' },
};
const STATUS_LABEL = {
  today: 'Today',
  this_week: 'This week',
  in_progress: 'In progress',
  blocked: 'Blocked',
  backlog: 'Backlog',
  done: 'Done',
};

async function must(promise, what) {
  const { data, error } = await promise;
  if (error) {
    console.error(`${what} failed: ${error.message}`);
    process.exit(1);
  }
  return data;
}

const [hq, gridTasks, stages, owners] = await Promise.all([
  must(sb.from('tasks').select('*').order('created_at'), 'read tasks'),
  must(sb.from('grid_tasks').select('id, stage_id, position'), 'read grid_tasks'),
  must(sb.from('grid_stages').select('*').order('position'), 'read grid_stages'),
  must(sb.from('grid_types').select('*'), 'read grid_types'),
]);

console.log(`before: tasks=${hq.length} grid_tasks=${gridTasks.length}`);

const stageByName = Object.fromEntries(stages.map((s) => [s.name.toLowerCase(), s]));
const fallbackStage = stages[0];
if (!fallbackStage) {
  console.error('grid_stages is empty; add a stage on The Grid first.');
  process.exit(1);
}
const stageFor = (status) => stageByName[(STAGE_FOR_STATUS[status] ?? '').toLowerCase()] ?? fallbackStage;

const existing = new Set(gridTasks.map((t) => t.id));
const todo = hq.filter((t) => !existing.has(t.id));
console.log(`already copied: ${hq.length - todo.length}, to copy: ${todo.length}`);
if (todo.length === 0) process.exit(0);

// Owners for the lanes we need (matched by name, created if missing).
const ownerByName = Object.fromEntries(owners.map((o) => [o.name.toLowerCase(), o]));
async function ownerFor(lane) {
  const spec = LANE_OWNER[lane] ?? { name: lane, color: '#9999ff' };
  const hit = ownerByName[spec.name.toLowerCase()];
  if (hit) return hit.id;
  if (DRY) {
    console.log(`  would create owner "${spec.name}"`);
    ownerByName[spec.name.toLowerCase()] = { id: `(new ${spec.name})` };
    return null;
  }
  const row = await must(
    sb.from('grid_types').insert({ name: spec.name, color: spec.color }).select().single(),
    `create owner ${spec.name}`,
  );
  ownerByName[spec.name.toLowerCase()] = row;
  console.log(`  created owner "${spec.name}"`);
  return row.id;
}

// New cards go after whatever is already in each stage, most urgent first.
const nextPos = {};
for (const t of gridTasks) {
  nextPos[t.stage_id] = Math.max(nextPos[t.stage_id] ?? -1, t.position);
}
todo.sort((a, b) => a.priority - b.priority || a.created_at.localeCompare(b.created_at));

const rows = [];
for (const t of todo) {
  const stage = stageFor(t.status);
  const archived =
    t.status === 'done' || t.source === 'hq_removed'
      ? t.completed_at ?? t.updated_at ?? new Date().toISOString()
      : null;
  const pos = (nextPos[stage.id] ?? -1) + 1;
  nextPos[stage.id] = pos;

  const notes = [];
  if (t.details) notes.push(t.details.trim());
  const meta = [];
  if (t.project) meta.push(`Project: ${t.project}`);
  meta.push(`HQ status: ${STATUS_LABEL[t.status] ?? t.status}`);
  notes.push(meta.join(' | '));

  rows.push({
    id: t.id,
    title: t.title,
    description: notes.join('\n\n'),
    stage_id: stage.id,
    type_id: await ownerFor(t.lane),
    priority: PRIORITY[t.priority] ?? 3,
    blocked_reason: t.blocker || (t.status === 'blocked' ? 'Blocked (no reason given in HQ)' : null),
    position: pos,
    links: [],
    attachments: [],
    archived_at: archived,
    created_at: t.created_at,
    updated_at: t.updated_at,
  });
}

for (const r of rows) {
  const where = r.archived_at ? 'Bin' : stages.find((s) => s.id === r.stage_id)?.name;
  console.log(`  ${DRY ? 'would copy' : 'copy'} [${where}] P${r.priority} ${r.title}`);
}

if (DRY) {
  console.log(`dry run: ${rows.length} rows would be copied`);
  process.exit(0);
}

// ignoreDuplicates keeps this safe even if two runs overlap.
await must(
  sb.from('grid_tasks').upsert(rows, { onConflict: 'id', ignoreDuplicates: true }),
  'insert grid_tasks',
);

const { count: after } = await sb.from('grid_tasks').select('id', { count: 'exact', head: true });
const { count: hqAfter } = await sb.from('tasks').select('id', { count: 'exact', head: true });
console.log(`after: tasks=${hqAfter} grid_tasks=${after}`);
