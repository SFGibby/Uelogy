// GET /api/sales-ops/spend/source/[sourceId]?window=l30
// Returns LeadSourceSpend for a single source.
// Open, no login (see lib/sales-ops/config.ts).

import { NextRequest, NextResponse } from 'next/server';
import { buildLeadSourceSpend } from '../../../../../../lib/sales-ops/aggregates';
import { MOCK_SOURCES, MOCK_LEADS, MOCK_SPEND_LEDGER } from '../../../../../../lib/sales-ops/fake-spend-data';
import type { LeadSpendOverview } from '../../../../../../lib/sales-ops/types';

export const dynamic = 'force-dynamic';

const VALID_WINDOWS: LeadSpendOverview['window'][] = ['l30', 'l90', 'ytd', 'all', 'qtd', 'last_q'];

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ sourceId: string }> },
) {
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
