import { clearSiteSession } from '../../../../lib/site-auth';

export async function POST() {
  await clearSiteSession();
  return Response.json({ ok: true });
}
