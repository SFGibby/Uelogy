import type { Metadata } from 'next';
import Theodolite from './Theodolite';

export const metadata: Metadata = { title: 'Plot: Theodolite', robots: { index: false, follow: false } };

export default function Page() {
  return <Theodolite />;
}
