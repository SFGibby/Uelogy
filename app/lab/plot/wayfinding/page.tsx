import type { Metadata } from 'next';
import Wayfinding from './Wayfinding';

export const metadata: Metadata = { title: 'Plot: Wayfinding', robots: { index: false, follow: false } };

export default function Page() {
  return <Wayfinding />;
}
