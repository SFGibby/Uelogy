// Sub-nav wrapper for the EPC Installs section: Weekly / WIP / Pipeline /
// Plan / Bookings / Holds. Lives under the main Big Board shell.

import type { ReactNode } from 'react';
import EpcSubNav from '../../../../components/sales-ops/epc-installs/EpcSubNav';
import MoneyRail from '../../../../components/sales-ops/epc-installs/MoneyRail';

export const dynamic = 'force-dynamic';

export default function EpcInstallsLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <EpcSubNav />
      <MoneyRail />
      {children}
    </div>
  );
}
