import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

// Hub landing: default to the shareable Big Board. No login required.
export default function SalesOpsPage() {
  redirect('/sales-ops/reporting/bookings');
}
