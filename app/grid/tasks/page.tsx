import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import TasksView from './TasksView';

export const dynamic = 'force-dynamic';

export default async function TasksPage() {
  const store = await cookies();
  const ok = store.get('grid_auth')?.value === '1';
  if (!ok) redirect('/');
  return <TasksView />;
}
