'use client';
// Client-only: everything depends on localStorage and the phone's fold, so
// there's nothing useful to render on the server.
import dynamic from 'next/dynamic';
import type { ShopData, Look } from './types';

const Anthalogy = dynamic(() => import('./Anthalogy'), { ssr: false, loading: () => <div style={{ minHeight: '100vh', background: '#efe6d6' }} /> });

export default function AnthalogyClient(props: { data: ShopData; look: Look; preview: boolean; opensAt: number }) {
  return <Anthalogy {...props} />;
}
