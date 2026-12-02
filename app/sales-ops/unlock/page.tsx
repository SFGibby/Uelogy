import SalesOpsUnlock from '../../../components/sales-ops/SalesOpsUnlock';

export const dynamic = 'force-dynamic';

// Internal login for Sales Ops edit access. Public reporting is at
// /sales-ops/reporting/bookings and does not require this.
export default function SalesOpsUnlockPage() {
  return <SalesOpsUnlock />;
}
