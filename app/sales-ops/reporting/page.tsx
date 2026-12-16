import { redirect } from 'next/navigation';

// The Reporting hub defaults to the first tab in funnel order, Lead Tracker.
export default function ReportingPage() {
  redirect('/sales-ops/reporting/leads');
}
