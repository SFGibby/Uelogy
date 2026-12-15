import { isSiteAuthed } from '../../lib/site-auth';
import { redirect } from 'next/navigation';
import GridEntry from '../../components/grid/GridEntry';

export const dynamic = 'force-dynamic';

export default async function GridPage() {
  const ok = await isSiteAuthed();
  if (!ok) redirect('/');
  return <GridEntry />;
}
