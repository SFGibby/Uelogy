import type { Metadata } from 'next';
import BlockBook from './BlockBook';

export const metadata: Metadata = { title: 'Plot: Block Book', robots: { index: false, follow: false } };

export default function Page() {
  return <BlockBook />;
}
