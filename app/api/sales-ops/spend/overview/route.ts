// GET /api/sales-ops/spend/overview?window=l30
// Returns LeadSpendOverview for all sources.
// Open, no login (see lib/sales-ops/config.ts).

import { NextRequest, NextResponse } from 'next/server';
import { buildLeadSpendOverview } from '../../../../../lib/sales-ops/aggregates';
import { MOCK_SOURCES, MOCK_LEADS, MOCK_SPEND_LEDGER } from '../../../../../lib/sales-ops/fake-spend-data';
import type { LeadSpendOverview } from '../../../../../lib/sales-ops/types';

export const dynamic = 'force-dynamic';

const VALID_WINDOWS: LeadSpendOverview['window'][] = ['l30', 'l90', 'ytd', 'all', 'qtd', 'last_q'];

export async function GET(req: NextRequest) {
  const rawWindow = req.nextUrl.searchParams.get('window') ?? 'l30';
  const window = VALID_WINDOWS.includes(rawWindow as LeadSpendOverview['window'])
    ? (rawWindow as LeadSpendOverview['window'])
    : 'l30';

  const overview = buildLeadSpendOverview(MOCK_SOURCES, MOCK_LEADS, MOCK_SPEND_LEDGER, window);
  return NextResponse.json(overview);
}
