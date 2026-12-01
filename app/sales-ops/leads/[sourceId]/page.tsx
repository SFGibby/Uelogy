import { cookies } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
import { getRole } from '../../../../lib/sales-ops/auth';
import {
  MOCK_SOURCES,
  MOCK_LEADS,
  MOCK_SPEND_LEDGER,
} from '../../../../lib/sales-ops/fake-spend-data';
import { buildLeadSourceSpend } from '../../../../lib/sales-ops/aggregates';
import type { LeadSpendOverview } from '../../../../lib/sales-ops/types';
import LeadSourceSpendCard from '../../../../components/sales-ops/lead/LeadSourceSpendCard';
import SalesOpsLockedPlaceholder from '../../../../components/sales-ops/lead/SalesOpsLockedPlaceholder';
import SpendLedger from '../../../../components/sales-ops/lead/SpendLedger';
import LeadTable from '../../../../components/sales-ops/lead/LeadTable';

export const dynamic = 'force-dynamic';

type ValidWindow = LeadSpendOverview['window'];
const VALID_WINDOWS: ValidWindow[] = ['l30', 'l90', 'ytd', 'qtd', 'last_q', 'all'];

function parseWindow(raw: string | undefined): ValidWindow {
  if (raw && (VALID_WINDOWS as string[]).includes(raw)) return raw as ValidWindow;
  return 'all';
}

interface PageProps {
  params: Promise<{ sourceId: string }>;
  searchParams: Promise<{ window?: string }>;
}

export default async function LeadSourceDetailPage({ params, searchParams }: PageProps) {
  // Auth gate
  const store = await cookies();
  if (store.get('sales_ops_auth')?.value !== '1') redirect('/sales-ops');

  // Role gate per Ruling 9
  const role = await getRole();
  if (role !== 'salesops') {
    return <SalesOpsLockedPlaceholder />;
  }

  const { sourceId } = await params;
  const sp = await searchParams;
  const window = parseWindow(sp.window);

  // Validate sourceId exists in mock data
  const source = MOCK_SOURCES.find(s => s.id === sourceId);
  if (!source) notFound();

  const data = buildLeadSourceSpend(
    sourceId,
    MOCK_SOURCES,
    MOCK_LEADS,
    MOCK_SPEND_LEDGER,
    window,
  );

  // Filter leads for this source (all time; SpendLedger is window-independent, lead table shows all)
  const sourceLeads = MOCK_LEADS.filter(l => l.source === sourceId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
      {/* Phase 2 spend + revenue card (KPIs, cohort waterfall, dimension breakdown) */}
      <LeadSourceSpendCard data={data} sourceName={source.name} />

      {/* Phase 3: Full spend ledger for this source (replaces the 10-row preview) */}
      <SpendLedger sourceId={sourceId} />

      {/* Phase 3: Lead table with revenue inline edit */}
      <LeadTable leads={sourceLeads} />
    </div>
  );
}
