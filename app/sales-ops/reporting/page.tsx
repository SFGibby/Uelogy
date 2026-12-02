import { redirect } from 'next/navigation';

// The Reporting hub defaults to the Bookings tab.
export default function ReportingPage() {
  redirect('/sales-ops/reporting/bookings');
}
