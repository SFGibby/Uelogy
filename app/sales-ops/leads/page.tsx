import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getRole } from '../../../lib/sales-ops/auth';
import {
  MOCK_SOURCES,
  MOCK_LEADS,
  MOCK_SPEND_LEDGER,
} from '../../../lib/sales-ops/fake-spend-data';
import { buildLeadSpendOverview } from '../../../lib/sales-ops/aggregates';
import type { LeadSpendOverview } from '../../../lib/sales-ops/types';
import LeadSpendOverviewCard from '../../../components/sales-ops/lead/LeadSpendOverviewCard';
import SalesOpsLockedPlaceholder from '../../../components/sales-ops/lead/SalesOpsLockedPlaceholder';
import SpendLedger from '../../../components/sales-ops/lead/SpendLedger';

export const dynamic = 'force-dynamic';

type ValidWindow = LeadSpendOverview['window'];
const VALID_WINDOWS: ValidWindow[] = ['l30', 'l90', 'ytd', 'qtd', 'last_q', 'all'];

function parseWindow(raw: string | undefined): ValidWindow {
  if (raw && (VALID_WINDOWS as string[]).includes(raw)) return raw as ValidWindow;
  return 'all';
}

interface PageProps {
  searchParams: Promise<{ window?: string }>;
}

export default async function LeadsOverviewPage({ searchParams }: PageProps) {
  // Auth gate is enforced by the layout. Double-check here for direct access.
  const store = await cookies();
  if (store.get('sales_ops_auth')?.value !== '1') redirect('/sales-ops');

  // Role gate per Ruling 9: Sales Ops only.
  const role = await getRole();
  if (role !== 'salesops') {
    return <SalesOpsLockedPlaceholder />;
  }

  const params = await searchParams;
  const window = parseWindow(params.window);

  const data = buildLeadSpendOverview(
    MOCK_SOURCES,
    MOCK_LEADS,
    MOCK_SPEND_LEDGER,
    window,
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
      {/* Phase 2: overview card with KPIs, by-source table, cohort waterfall */}
      <LeadSpendOverviewCard data={data} />

      {/* Phase 3: Full spend ledger across all sources */}
      <SpendLedger />
    </div>
  );
}
