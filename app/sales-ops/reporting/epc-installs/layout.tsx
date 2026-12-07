// Sub-nav wrapper for the EPC Installs section: Weekly / WIP / Pipeline /
// Plan / Bookings / Holds. Lives under the main Big Board shell.

import type { ReactNode } from 'react';
import EpcSubNav from '../../../../components/sales-ops/epc-installs/EpcSubNav';

export default function EpcInstallsLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <EpcSubNav />
      {children}
    </div>
  );
}
