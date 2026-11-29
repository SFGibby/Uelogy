'use client';

// HQ Task Board -- cross-lane priority/project board for all of Samuel's lanes.
// Columns: Today / This Week / In Progress / Blocked / Someday (backlog).
// Drag-drop between columns persists status to Supabase via /api/tasks.
// Lane filter chips at top. Add-task modal.

import { useState, useEffect, useCallback } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Task, TaskLane, TaskStatus, TaskPriority } from '../../lib/tasks';

// ------------------------------------------------------------
// Constants
// ------------------------------------------------------------

const MONO  = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const CYAN  = '#00f0ff';
const CYAN_DIM = 'rgba(0,240,255,0.55)';

const ALL_LANES: TaskLane[] = ['work', 'alf-sites', 'rsu', 'uelogy', 'personal', 'planning'];

// Lane chip palette aligned to the cabinet accents on SamsInterior.
// work=Grid cyan, rsu=Field terra-cotta, alf-sites=Homes dusty coral,
// uelogy=magenta (meta lane), personal=amber, planning=violet.
const LANE_COLOR: Record<TaskLane, { bg: string; text: string }> = {
  'work':     { bg: 'rgba(0,240,255,0.15)',   text: '#00f0ff'  },
  'alf-sites':{ bg: 'rgba(176,122,138,0.15)', text: '#b07a8a'  },
  'rsu':      { bg: 'rgba(196,98,45,0.15)',   text: '#c4622d'  },
  'uelogy':   { bg: 'rgba(255,0,255,0.15)',   text: '#ff6fff'  },
  'personal': { bg: 'rgba(240,160,0,0.15)',   text: '#f0c040'  },
  'planning': { bg: 'rgba(140,100,255,0.15)', text: '#b08cff'  },
};

// 1 = P0 critical, 2 = P1 normal, 3 = P2 low
const PRIORITY_COLOR: Record<TaskPriority, string> = {
  1: '#ff4060',
  2: '#00f0ff',
  3: 'rgba(0,240,255,0.35)',
};
// Dot size in px per priority
const PRIORITY_DOT_SIZE: Record<TaskPriority, number> = { 1: 9, 2: 7, 3: 5 };
// Glow per priority
const PRIORITY_GLOW: Record<TaskPriority, string> = {
  1: '0 0 6px #ff4060, 0 0 12px #ff406088',
  2: '0 0 4px #00f0ff',
  3: 'none',
};
const PRIORITY_LABEL: Record<TaskPriority, string> = { 1: 'P0', 2: 'P1', 3: 'P2' };

type Column = { id: TaskStatus; label: string };
const COLUMNS: Column[] = [
  { id: 'today',       label: 'Today'       },
  { id: 'this_week',   label: 'This Week'   },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'blocked',     label: 'Blocked'     },
  { id: 'backlog',     label: 'Someday'     },
];

// ------------------------------------------------------------
// API helpers (client side)
// ------------------------------------------------------------

async function apiFetch(action: string, payload: Record<string, unknown>) {
  const res = await fetch('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? res.statusText);
  }
  return res.json();
}

// ------------------------------------------------------------
// TaskChip -- sortable card
// ------------------------------------------------------------

interface TaskChipProps {
  task: Task;
  preview?: boolean;
  onComplete: (id: string) => void;
  onDelete: (id: string) => void;
}

function TaskChip({ task, preview = false, onComplete, onDelete }: TaskChipProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: task.id, disabled: preview });

  const lc = LANE_COLOR[task.lane] ?? { bg: 'rgba(0,240,255,0.1)', text: CYAN_DIM };
  const pc = PRIORITY_COLOR[task.priority as TaskPriority] ?? CYAN_DIM;
  const pSize = PRIORITY_DOT_SIZE[task.priority as TaskPriority] ?? 7;
  const pGlow = PRIORITY_GLOW[task.priority as TaskPriority] ?? 'none';
  const isBlocked = task.status === 'blocked';

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    background: isBlocked ? 'rgba(255,32,64,0.08)' : lc.bg,
    border: `1px solid ${isBlocked ? 'rgba(255,32,64,0.4)' : 'rgba(0,240,255,0.18)'}`,
    borderRadius: 4,
    padding: '8px 10px',
    marginBottom: 6,
    cursor: preview ? 'grabbing' : 'grab',
    userSelect: 'none',
  };

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      {/* Title row */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, marginBottom: 4 }}>
        {/* Priority dot */}
        <span
          style={{
            flexShrink: 0,
            marginTop: 2,
            width: pSize,
            height: pSize,
            borderRadius: '50%',
            background: pc,
            boxShadow: pGlow,
            alignSelf: 'center',
          }}
          title={PRIORITY_LABEL[task.priority as TaskPriority]}
        />
        <span
          style={{
            fontFamily: MONO,
            fontSize: 12,
            color: 'rgba(0,240,255,0.9)',
            lineHeight: 1.4,
            flexGrow: 1,
            wordBreak: 'break-word',
          }}
        >
          {task.title}
        </span>
        {/* Complete button */}
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onComplete(task.id); }}
          title="Mark done"
          style={{
            flexShrink: 0,
            background: 'transparent',
            border: 'none',
            color: 'rgba(0,255,100,0.5)',
            cursor: 'pointer',
            fontSize: 14,
            lineHeight: 1,
            padding: '0 2px',
          }}
        >
          &#10003;
        </button>
      </div>

      {/* Meta row: lane chip + project */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <span
          style={{
            fontFamily: MONO,
            fontSize: 9,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            padding: '2px 6px',
            borderRadius: 3,
            background: lc.bg,
            color: lc.text,
          }}
        >
          {task.lane}
        </span>
        {task.project && (
          <span
            style={{
              fontFamily: MONO,
              fontSize: 9,
              color: 'rgba(0,240,255,0.4)',
              letterSpacing: '0.08em',
            }}
          >
            {task.project}
          </span>
        )}
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onDelete(task.id); }}
          title="Delete task"
          style={{
            marginLeft: 'auto',
            background: 'transparent',
            border: 'none',
            color: 'rgba(255,32,64,0.3)',
            cursor: 'pointer',
            fontSize: 10,
            lineHeight: 1,
            padding: '0 2px',
          }}
        >
          &#x2715;
        </button>
      </div>

      {/* Blocker text */}
      {isBlocked && task.blocker && (
        <div
          style={{
            marginTop: 6,
            fontFamily: MONO,
            fontSize: 10,
            color: '#ff7060',
            lineHeight: 1.4,
          }}
        >
          Blocked: {task.blocker}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// KanbanColumn
// ------------------------------------------------------------

interface KanbanColumnProps {
  col: Column;
  tasks: Task[];
  onComplete: (id: string) => void;
  onDelete: (id: string) => void;
}

function KanbanColumn({ col, tasks, onComplete, onDelete }: KanbanColumnProps) {
  const isBlocked = col.id === 'blocked';

  return (
    <div
      style={{
        minWidth: 220,
        maxWidth: 260,
        flex: '1 1 220px',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Column header */}
      <div
        style={{
          fontFamily: MONO,
          fontSize: 10,
          letterSpacing: '0.3em',
          textTransform: 'uppercase',
          color: isBlocked ? '#ff4060' : CYAN_DIM,
          borderBottom: `1px solid ${isBlocked ? 'rgba(255,64,96,0.35)' : 'rgba(0,240,255,0.2)'}`,
          paddingBottom: 8,
          marginBottom: 10,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
        }}
      >
        <span>{col.label}</span>
        <span style={{ opacity: 0.5, fontSize: 9 }}>{tasks.length}</span>
      </div>

      {/* Drop zone */}
      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          id={`col:${col.id}`}
          style={{
            flexGrow: 1,
            minHeight: 60,
            padding: '4px 2px',
          }}
        >
          {tasks.map((t) => (
            <TaskChip
              key={t.id}
              task={t}
              onComplete={onComplete}
              onDelete={onDelete}
            />
          ))}
          {tasks.length === 0 && (
            <div
              style={{
                fontFamily: MONO,
                fontSize: 10,
                color: 'rgba(0,240,255,0.2)',
                textAlign: 'center',
                paddingTop: 20,
                letterSpacing: '0.15em',
              }}
            >
              empty
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
}

// ------------------------------------------------------------
// AddTaskModal
// ------------------------------------------------------------

interface AddTaskModalProps {
  onClose: () => void;
  onCreated: (t: Task) => void;
}

function AddTaskModal({ onClose, onCreated }: AddTaskModalProps) {
  const [title, setTitle]     = useState('');
  const [lane, setLane]       = useState<TaskLane>('personal');
  const [project, setProject] = useState('');
  const [status, setStatus]   = useState<TaskStatus>('today');
  const [priority, setPriority] = useState<TaskPriority>(2);
  const [blocker, setBlocker] = useState('');
  const [saving, setSaving]   = useState(false);
  const [err, setErr]         = useState('');

  async function submit() {
    if (!title.trim()) { setErr('title required'); return; }
    setSaving(true);
    setErr('');
    try {
      const { task } = await apiFetch('create', {
        title: title.trim(),
        lane,
        project: project.trim() || undefined,
        status,
        priority,
        blocker: blocker.trim() || undefined,
      });
      onCreated(task as Task);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    fontFamily: MONO,
    fontSize: 12,
    background: 'rgba(0,240,255,0.06)',
    border: '1px solid rgba(0,240,255,0.25)',
    color: CYAN,
    padding: '7px 10px',
    width: '100%',
    boxSizing: 'border-box',
    outline: 'none',
    borderRadius: 3,
  };

  const labelStyle: React.CSSProperties = {
    fontFamily: MONO,
    fontSize: 10,
    letterSpacing: '0.2em',
    textTransform: 'uppercase',
    color: CYAN_DIM,
    display: 'block',
    marginBottom: 4,
  };

  const selectStyle: React.CSSProperties = {
    ...inputStyle,
    cursor: 'pointer',
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 200,
      }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        style={{
          background: '#060c10',
          border: '1px solid rgba(0,240,255,0.3)',
          padding: '28px 28px 24px',
          width: 420,
          maxWidth: '95vw',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            fontFamily: MONO,
            fontSize: 11,
            letterSpacing: '0.3em',
            textTransform: 'uppercase',
            color: CYAN_DIM,
            marginBottom: 20,
          }}
        >
          New Task
        </div>

        <div style={{ marginBottom: 14 }}>
          <label style={labelStyle}>Title *</label>
          <input
            style={inputStyle}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs doing"
            autoFocus
            onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') onClose(); }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div>
            <label style={labelStyle}>Lane *</label>
            <select
              style={selectStyle}
              value={lane}
              onChange={(e) => setLane(e.target.value as TaskLane)}
            >
              {ALL_LANES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Status</label>
            <select
              style={selectStyle}
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
            >
              {COLUMNS.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div>
            <label style={labelStyle}>Project</label>
            <input
              style={inputStyle}
              value={project}
              onChange={(e) => setProject(e.target.value)}
              placeholder="optional"
            />
          </div>
          <div>
            <label style={labelStyle}>Priority</label>
            <select
              style={selectStyle}
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value) as TaskPriority)}
            >
              <option value={1}>P0 -- critical</option>
              <option value={2}>P1 -- normal</option>
              <option value={3}>P2 -- low</option>
            </select>
          </div>
        </div>

        {status === 'blocked' && (
          <div style={{ marginBottom: 14 }}>
            <label style={labelStyle}>Blocker</label>
            <input
              style={inputStyle}
              value={blocker}
              onChange={(e) => setBlocker(e.target.value)}
              placeholder="What's blocking this"
            />
          </div>
        )}

        {err && (
          <div
            style={{
              fontFamily: MONO,
              fontSize: 11,
              color: '#ff6060',
              marginBottom: 12,
            }}
          >
            {err}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            style={{
              fontFamily: MONO,
              fontSize: 10,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              background: 'transparent',
              border: '1px solid rgba(0,240,255,0.25)',
              color: CYAN_DIM,
              padding: '8px 16px',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={saving}
            style={{
              fontFamily: MONO,
              fontSize: 10,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              background: saving ? 'rgba(0,240,255,0.1)' : 'rgba(0,240,255,0.15)',
              border: '1px solid rgba(0,240,255,0.5)',
              color: saving ? CYAN_DIM : CYAN,
              padding: '8px 16px',
              cursor: saving ? 'default' : 'pointer',
            }}
          >
            {saving ? 'Saving...' : 'Add Task'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// TasksBoard (main export)
// ------------------------------------------------------------

// Pending blocked drag: awaiting user to supply a blocker reason.
interface PendingBlockedDrag {
  taskId: string;
  prevStatus: TaskStatus;
}

export default function TasksBoard() {
  const [tasks, setTasks]           = useState<Task[]>([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);
  const [activeLanes, setActiveLanes] = useState<Set<TaskLane>>(new Set(ALL_LANES));
  const [addOpen, setAddOpen]       = useState(false);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [blockerPrompt, setBlockerPrompt] = useState<PendingBlockedDrag | null>(null);
  const [blockerInput, setBlockerInput] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/tasks');
      if (!res.ok) {
        const e = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(e.error ?? res.statusText);
      }
      const { tasks: data } = await res.json();
      setTasks(data as Task[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Filtered task list by active lanes
  const filteredTasks = tasks.filter((t) => activeLanes.has(t.lane));

  // Group by status column
  const byStatus = COLUMNS.reduce<Record<TaskStatus, Task[]>>((acc, col) => {
    acc[col.id] = filteredTasks
      .filter((t) => t.status === col.id)
      .sort((a, b) => a.priority - b.priority || a.created_at.localeCompare(b.created_at));
    return acc;
  }, {} as Record<TaskStatus, Task[]>);

  function toggleLane(lane: TaskLane) {
    setActiveLanes((prev) => {
      const next = new Set(prev);
      if (next.has(lane)) {
        // Keep at least one lane active
        if (next.size > 1) next.delete(lane);
      } else {
        next.add(lane);
      }
      return next;
    });
  }

  async function handleComplete(id: string) {
    // Optimistic: remove from board
    setTasks((prev) => prev.filter((t) => t.id !== id));
    try {
      await apiFetch('complete', { id });
    } catch (e) {
      console.error('complete failed', e);
      load(); // reload on failure
    }
  }

  function handleDelete(id: string) {
    setDeleteConfirmId(id);
  }

  async function confirmDelete() {
    if (!deleteConfirmId) return;
    const id = deleteConfirmId;
    setDeleteConfirmId(null);
    setTasks((prev) => prev.filter((t) => t.id !== id));
    try {
      await apiFetch('delete', { id });
    } catch (e) {
      console.error('delete failed', e);
      load();
    }
  }

  function cancelDelete() {
    setDeleteConfirmId(null);
  }

  function handleDragStart(e: DragStartEvent) {
    const t = tasks.find((t) => t.id === e.active.id);
    setActiveTask(t ?? null);
  }

  async function handleDragEnd(e: DragEndEvent) {
    setActiveTask(null);
    const { active, over } = e;
    if (!over || active.id === over.id) return;

    const draggedTask = tasks.find((t) => t.id === active.id);
    if (!draggedTask) return;

    // Determine target column -- over.id is either a task id or "col:<status>"
    let targetStatus: TaskStatus | null = null;
    const overId = String(over.id);

    if (overId.startsWith('col:')) {
      targetStatus = overId.slice(4) as TaskStatus;
    } else {
      const overTask = tasks.find((t) => t.id === overId);
      if (overTask) targetStatus = overTask.status;
    }

    if (!targetStatus || targetStatus === draggedTask.status) return;

    // When dropping into Blocked, prompt for a reason before committing.
    if (targetStatus === 'blocked') {
      // Optimistic: move visually so the card lands in Blocked.
      setTasks((prev) =>
        prev.map((t) => t.id === draggedTask.id ? { ...t, status: 'blocked' } : t)
      );
      setBlockerInput(draggedTask.blocker ?? '');
      setBlockerPrompt({ taskId: draggedTask.id, prevStatus: draggedTask.status });
      return;
    }

    // All other columns: optimistic update and persist immediately.
    setTasks((prev) =>
      prev.map((t) => t.id === draggedTask.id ? { ...t, status: targetStatus! } : t)
    );

    try {
      await apiFetch('update_status', {
        id: draggedTask.id,
        status: targetStatus,
        blocker: null,
      });
    } catch (e) {
      console.error('status update failed', e);
      load();
    }
  }

  async function confirmBlocker() {
    if (!blockerPrompt) return;
    const { taskId, prevStatus: _prevStatus } = blockerPrompt;
    setBlockerPrompt(null);
    const reason = blockerInput.trim();
    // Update the in-memory task with the reason.
    setTasks((prev) =>
      prev.map((t) => t.id === taskId ? { ...t, blocker: reason || null } : t)
    );
    try {
      await apiFetch('update_status', { id: taskId, status: 'blocked', blocker: reason || null });
    } catch (e) {
      console.error('blocked status update failed', e);
      load();
    }
  }

  function cancelBlocker() {
    if (!blockerPrompt) return;
    const { taskId, prevStatus } = blockerPrompt;
    // Snap back to previous column.
    setTasks((prev) =>
      prev.map((t) => t.id === taskId ? { ...t, status: prevStatus } : t)
    );
    setBlockerPrompt(null);
    setBlockerInput('');
  }

  // ---- Render ----

  const btnBase: React.CSSProperties = {
    fontFamily: MONO,
    fontSize: 9,
    letterSpacing: '0.2em',
    textTransform: 'uppercase',
    background: 'transparent',
    border: '1px solid rgba(0,240,255,0.25)',
    color: CYAN_DIM,
    padding: '6px 12px',
    cursor: 'pointer',
    borderRadius: 3,
  };

  if (loading) {
    return (
      <div style={{ padding: 40, color: CYAN_DIM, fontFamily: MONO, fontSize: 12, letterSpacing: '0.22em' }}>
        LOADING TASKS...
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{
          padding: '24px 28px',
          color: '#ff7060',
          fontFamily: MONO,
          fontSize: 12,
          border: '1px solid rgba(255,112,96,0.4)',
          background: 'rgba(40,8,8,0.5)',
        }}
      >
        <div style={{ letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 8 }}>
          Connection Error
        </div>
        <div style={{ fontSize: 13, color: 'rgba(255,200,200,0.85)' }}>{error}</div>
        <div style={{ fontSize: 11, marginTop: 10, color: 'rgba(255,200,200,0.55)' }}>
          Run supabase/tasks-schema.sql in the Supabase SQL editor to create the tasks table.
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Toolbar: lane filters + add button */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
          marginBottom: 20,
        }}
      >
        {ALL_LANES.map((lane) => {
          const active = activeLanes.has(lane);
          const lc = LANE_COLOR[lane];
          return (
            <button
              key={lane}
              onClick={() => toggleLane(lane)}
              style={{
                fontFamily: MONO,
                fontSize: 9,
                letterSpacing: '0.15em',
                textTransform: 'uppercase',
                padding: '5px 10px',
                borderRadius: 3,
                border: `1px solid ${active ? lc.text : 'rgba(0,240,255,0.08)'}`,
                background: active ? lc.bg : 'transparent',
                color: active ? lc.text : 'rgba(0,240,255,0.25)',
                opacity: active ? 1 : 0.4,
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >
              {lane}
            </button>
          );
        })}
        <span
          style={{
            fontFamily: MONO,
            fontSize: 9,
            color: 'rgba(0,240,255,0.3)',
            letterSpacing: '0.12em',
            marginLeft: 2,
          }}
        >
          {activeLanes.size === ALL_LANES.length
            ? 'ALL LANES'
            : `${activeLanes.size} of ${ALL_LANES.length} LANES`}
        </span>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontFamily: MONO, fontSize: 9, color: 'rgba(0,240,255,0.3)', letterSpacing: '0.15em' }}>
            {filteredTasks.length} tasks
          </span>
          <button
            onClick={() => setAddOpen(true)}
            style={{
              ...btnBase,
              border: '1px solid rgba(0,240,255,0.5)',
              color: CYAN,
              background: 'rgba(0,240,255,0.08)',
            }}
          >
            + Add Task
          </button>
          <button onClick={load} style={btnBase} title="Refresh">
            Refresh
          </button>
        </div>
      </div>

      {/* Kanban columns */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div
          className="tasks-columns"
          style={{
            display: 'flex',
            gap: 16,
            overflowX: 'auto',
            paddingBottom: 24,
            alignItems: 'flex-start',
          }}
        >
          {COLUMNS.map((col) => (
            <KanbanColumn
              key={col.id}
              col={col}
              tasks={byStatus[col.id] ?? []}
              onComplete={handleComplete}
              onDelete={handleDelete}
            />
          ))}
        </div>

        <DragOverlay>
          {activeTask && (
            <TaskChip
              task={activeTask}
              preview
              onComplete={() => {}}
              onDelete={() => {}}
            />
          )}
        </DragOverlay>
      </DndContext>

      {addOpen && (
        <AddTaskModal
          onClose={() => setAddOpen(false)}
          onCreated={(t) => {
            setTasks((prev) => [t, ...prev]);
            setAddOpen(false);
          }}
        />
      )}

      {/* Delete confirm modal -- themed inline, replaces window.confirm() */}
      {deleteConfirmId && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 400,
          }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) cancelDelete(); }}
          onKeyDown={(e) => { if (e.key === 'Escape') cancelDelete(); }}
        >
          <div
            style={{
              background: '#060c10',
              border: '1px solid rgba(255,32,64,0.4)',
              padding: '24px 24px 20px',
              width: 340,
              maxWidth: '95vw',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: '0.3em',
                textTransform: 'uppercase',
                color: '#ff7060',
                marginBottom: 12,
              }}
            >
              Delete task?
            </div>
            <div
              style={{
                fontFamily: MONO,
                fontSize: 11,
                color: 'rgba(255,200,200,0.6)',
                marginBottom: 20,
              }}
            >
              This cannot be undone.
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                autoFocus
                onClick={cancelDelete}
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  letterSpacing: '0.2em',
                  textTransform: 'uppercase',
                  background: 'transparent',
                  border: '1px solid rgba(0,240,255,0.25)',
                  color: CYAN_DIM,
                  padding: '8px 16px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  letterSpacing: '0.2em',
                  textTransform: 'uppercase',
                  background: 'rgba(255,32,64,0.15)',
                  border: '1px solid rgba(255,32,64,0.6)',
                  color: '#ff4060',
                  padding: '8px 16px',
                  cursor: 'pointer',
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Blocker reason prompt -- shown when a card is dragged into the Blocked column */}
      {blockerPrompt && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 300,
          }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) cancelBlocker(); }}
        >
          <div
            style={{
              background: '#060c10',
              border: '1px solid rgba(255,32,64,0.4)',
              padding: '24px 24px 20px',
              width: 380,
              maxWidth: '95vw',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: '0.3em',
                textTransform: 'uppercase',
                color: '#ff7060',
                marginBottom: 16,
              }}
            >
              Blocked -- why?
            </div>
            <input
              autoFocus
              style={{
                fontFamily: MONO,
                fontSize: 12,
                background: 'rgba(255,32,64,0.06)',
                border: '1px solid rgba(255,32,64,0.3)',
                color: '#ff9080',
                padding: '8px 10px',
                width: '100%',
                boxSizing: 'border-box',
                outline: 'none',
                borderRadius: 3,
                marginBottom: 14,
              }}
              placeholder="What is blocking this (optional)"
              value={blockerInput}
              onChange={(e) => setBlockerInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmBlocker();
                if (e.key === 'Escape') cancelBlocker();
              }}
            />
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button
                onClick={cancelBlocker}
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  letterSpacing: '0.2em',
                  textTransform: 'uppercase',
                  background: 'transparent',
                  border: '1px solid rgba(255,32,64,0.25)',
                  color: 'rgba(255,112,96,0.6)',
                  padding: '7px 14px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={confirmBlocker}
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  letterSpacing: '0.2em',
                  textTransform: 'uppercase',
                  background: 'rgba(255,32,64,0.12)',
                  border: '1px solid rgba(255,32,64,0.5)',
                  color: '#ff7060',
                  padding: '7px 14px',
                  cursor: 'pointer',
                }}
              >
                Mark Blocked
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @media (max-width: 720px) {
          .tasks-columns {
            flex-direction: column !important;
            overflow-x: unset !important;
          }
          .tasks-columns > * {
            min-width: unset !important;
            max-width: unset !important;
            width: 100% !important;
          }
        }
      `}</style>
    </>
  );
}
