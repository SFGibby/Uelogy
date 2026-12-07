// /sales-ops/reporting/epc-installs
// 3rd party EPC install scoreboard. Phase 1: reads mock data from
// fake-epc-installs-data. Phase 2: scheduled + actual numbers will pull from
// Merdeka tables (replace getEpcWeek with the live query).
//
// HVAC rolls into a single 'HVAC' row; Empower and EMPWR are separate.

import EpcInstallsPanel from '../../../../components/sales-ops/epc-installs/EpcInstallsPanel';
import { getEpcWeek } from '../../../../lib/sales-ops/fake-epc-installs-data';
import { currentEpcWeek } from '../../../../lib/sales-ops/epc-money';

export const dynamic = 'force-dynamic';

interface Props {
  searchParams: Promise<{ week?: string }>;
}

export default async function EpcInstallsPage({ searchParams }: Props) {
  const sp = await searchParams;
  // Default to the current calendar week so the page always opens on "now".
  const initialWeek = (sp.week && getEpcWeek(sp.week)) || currentEpcWeek();

  return <EpcInstallsPanel initialWeek={initialWeek} />;
}
