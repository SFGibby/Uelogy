import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import {
  fetchAllTasks,
  createTask,
  updateTaskStatus,
  completeTask,
  updateTask,
  deleteTask,
} from '../../../lib/tasks';
import type { CreateTaskInput, UpdateStatusInput, TaskStatus, TaskLane, TaskPriority } from '../../../lib/tasks';

export const dynamic = 'force-dynamic';

async function checkAuth() {
  const store = await cookies();
  return store.get('grid_auth')?.value === '1';
}

// GET /api/tasks
// Returns all non-done tasks. Requires grid_auth cookie.
export async function GET() {
  if (!(await checkAuth())) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  try {
    const tasks = await fetchAllTasks();
    return Response.json({ tasks });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return Response.json({ error: msg }, { status: 500 });
  }
}

// POST /api/tasks  { action: 'create', ...CreateTaskInput }
//                 { action: 'update_status', id, status, blocker? }
//                 { action: 'complete', id }
//                 { action: 'update', id, patch }
//                 { action: 'delete', id }
export async function POST(request: NextRequest) {
  if (!(await checkAuth())) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'bad json' }, { status: 400 });
  }

  const action = body.action as string;

  try {
    switch (action) {
      case 'create': {
        const input: CreateTaskInput = {
          title:    String(body.title ?? '').trim(),
          lane:     body.lane as TaskLane,
          details:  body.details ? String(body.details) : undefined,
          project:  body.project ? String(body.project) : undefined,
          status:   (body.status as TaskStatus) ?? 'backlog',
          priority: (body.priority as TaskPriority) ?? 2,
          blocker:  body.blocker ? String(body.blocker) : undefined,
          source:   'manual',
        };
        if (!input.title) return Response.json({ error: 'title required' }, { status: 400 });
        const task = await createTask(input);
        return Response.json({ task });
      }

      case 'update_status': {
        const input: UpdateStatusInput = {
          id:      String(body.id),
          status:  body.status as TaskStatus,
          blocker: body.blocker != null ? String(body.blocker) : null,
        };
        const task = await updateTaskStatus(input);
        return Response.json({ task });
      }

      case 'complete': {
        const task = await completeTask(String(body.id));
        return Response.json({ task });
      }

      case 'update': {
        const ALLOWED_PATCH_FIELDS: ReadonlySet<string> = new Set([
          'title', 'lane', 'project', 'status', 'priority',
          'blocker', 'details', 'completed_at',
        ]);
        const rawPatch = body.patch;
        if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) {
          return Response.json({ error: 'patch must be an object' }, { status: 400 });
        }
        const unknownKeys = Object.keys(rawPatch as object).filter((k) => !ALLOWED_PATCH_FIELDS.has(k));
        if (unknownKeys.length > 0) {
          return Response.json(
            { error: `unknown patch fields: ${unknownKeys.join(', ')}` },
            { status: 400 }
          );
        }
        const task = await updateTask(String(body.id), rawPatch as Parameters<typeof updateTask>[1]);
        return Response.json({ task });
      }

      case 'delete': {
        await deleteTask(String(body.id));
        return Response.json({ ok: true });
      }

      default:
        return Response.json({ error: 'unknown action' }, { status: 400 });
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return Response.json({ error: msg }, { status: 500 });
  }
}
