import { createClient } from '@supabase/supabase-js';

// Server-side only: use service role key so RLS is bypassed (tasks table denies anon).
// Never import this in a client component directly -- use the API route instead.
// For client-side reads, we go through /api/tasks which runs server-side.

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function getServiceClient() {
  return createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false },
  });
}

// ------------------------------------------------------------
// Types
// ------------------------------------------------------------

export type TaskLane   = 'work' | 'alf-sites' | 'rsu' | 'uelogy' | 'personal' | 'planning';
export type TaskStatus = 'backlog' | 'today' | 'this_week' | 'in_progress' | 'blocked' | 'done';
export type TaskSource = 'hq' | 'imessage' | 'manual';

/** 1 = P0 critical, 2 = P1 normal, 3 = P2 low */
export type TaskPriority = 1 | 2 | 3;

export interface Task {
  id:           string;
  title:        string;
  details?:     string | null;
  lane:         TaskLane;
  project?:     string | null;
  status:       TaskStatus;
  priority:     TaskPriority;
  blocker?:     string | null;
  source:       TaskSource;
  created_at:   string;
  updated_at:   string;
  completed_at?: string | null;
}

export interface CreateTaskInput {
  title:    string;
  lane:     TaskLane;
  details?: string;
  project?: string;
  status?:  TaskStatus;
  priority?: TaskPriority;
  blocker?: string;
  source?:  TaskSource;
}

export interface UpdateStatusInput {
  id:      string;
  status:  TaskStatus;
  blocker?: string | null;
}

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

export async function fetchAllTasks(): Promise<Task[]> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from('tasks')
    .select('*')
    .neq('status', 'done')
    .order('priority', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Task[];
}

export async function fetchTasksByLane(lane: TaskLane): Promise<Task[]> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from('tasks')
    .select('*')
    .eq('lane', lane)
    .neq('status', 'done')
    .order('priority', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Task[];
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from('tasks')
    .insert({
      title:    input.title,
      lane:     input.lane,
      details:  input.details  ?? null,
      project:  input.project  ?? null,
      status:   input.status   ?? 'backlog',
      priority: input.priority ?? 2,
      blocker:  input.blocker  ?? null,
      source:   input.source   ?? 'manual',
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Task;
}

export async function updateTaskStatus(input: UpdateStatusInput): Promise<Task> {
  const sb = getServiceClient();
  const patch: Partial<Task> = { status: input.status };
  if (input.blocker !== undefined) patch.blocker = input.blocker;
  const { data, error } = await sb
    .from('tasks')
    .update(patch)
    .eq('id', input.id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Task;
}

export async function completeTask(id: string): Promise<Task> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from('tasks')
    .update({ status: 'done', completed_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Task;
}

export async function updateTask(id: string, patch: Partial<Omit<Task, 'id' | 'created_at'>>): Promise<Task> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from('tasks')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Task;
}

export async function deleteTask(id: string): Promise<void> {
  const sb = getServiceClient();
  const { error } = await sb.from('tasks').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
