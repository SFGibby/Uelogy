import { isSiteAuthed } from '../../../lib/site-auth';
import { redirect } from 'next/navigation';
import TasksView from './TasksView';

export const dynamic = 'force-dynamic';

export default async function TasksPage() {
  const ok = await isSiteAuthed();
  if (!ok) redirect('/');
  return <TasksView />;
}
