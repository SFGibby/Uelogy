// GET /api/sales-ops/spend/source/[sourceId]?window=l30
// Returns LeadSourceSpend for a single source.
// Requires: sales_ops_auth=1 cookie AND sales_ops_role=salesops cookie.

import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getRole } from '../../../../../../lib/sales-ops/auth';
import { buildLeadSourceSpend } from '../../../../../../lib/sales-ops/aggregates';
import { MOCK_SOURCES, MOCK_LEADS, MOCK_SPEND_LEDGER } from '../../../../../../lib/sales-ops/fake-spend-data';
import type { LeadSpendOverview } from '../../../../../../lib/sales-ops/types';

export const dynamic = 'force-dynamic';

const VALID_WINDOWS: LeadSpendOverview['window'][] = ['l30', 'l90', 'ytd', 'all', 'qtd', 'last_q'];

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ sourceId: string }> },
) {
  const store = await cookies();
  if (store.get('sales_ops_auth')?.value !== '1') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const role = await getRole();
  if (role !== 'salesops') {
    return NextResponse.json({ error: 'Forbidden: Sales Ops role required' }, { status: 403 });
  }

  const { sourceId } = await params;
  const sourceExists = MOCK_SOURCES.some(s => s.id === sourceId);
  if (!sourceExists) {
    return NextResponse.json({ error: 'Source not found' }, { status: 404 });
  }

  const rawWindow = req.nextUrl.searchParams.get('window') ?? 'l30';
  const window = VALID_WINDOWS.includes(rawWindow as LeadSpendOverview['window'])
    ? (rawWindow as LeadSpendOverview['window'])
    : 'l30';

  const result = buildLeadSourceSpend(sourceId, MOCK_SOURCES, MOCK_LEADS, MOCK_SPEND_LEDGER, window);
  return NextResponse.json(result);
}
