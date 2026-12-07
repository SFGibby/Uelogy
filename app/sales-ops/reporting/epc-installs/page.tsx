// /sales-ops/reporting/epc-installs
// 3rd party EPC install scoreboard. Phase 1: reads mock data from
// fake-epc-installs-data. Phase 2: scheduled + actual numbers will pull from
// Merdeka tables (replace getEpcWeek with the live query).
//
// HVAC rolls into a single 'HVAC' row; Empower and EMPWR are separate.

import EpcInstallsPanel from '../../../../components/sales-ops/epc-installs/EpcInstallsPanel';
import { MOCK_EPC_INSTALL_WEEKS, getEpcWeek } from '../../../../lib/sales-ops/fake-epc-installs-data';

export const dynamic = 'force-dynamic';

interface Props {
  searchParams: Promise<{ week?: string }>;
}

export default async function EpcInstallsPage({ searchParams }: Props) {
  const sp = await searchParams;
  // Default week = the one Ashley's CSV screenshot is centered on (WW49).
  const requested = sp.week ?? '2026-W49';
  const initialWeek = getEpcWeek(requested) ?? MOCK_EPC_INSTALL_WEEKS[0];

  return <EpcInstallsPanel initialWeek={initialWeek} />;
}
