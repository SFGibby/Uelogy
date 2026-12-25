import RAW from '../../lib/anthalogy/anthalogy-pins.json';
import AnthalogyClient from '../../components/anthalogy/AnthalogyClient';
import type { ShopData, Look } from '../../components/anthalogy/types';

export const dynamic = 'force-dynamic';

interface PageProps { searchParams: Promise<{ look?: string }> }

export default async function AnthalogyPage({ searchParams }: PageProps) {
  const { look } = await searchParams;
  const l: Look = look === 'salon' ? 'salon' : 'folio';
  // Only what the page needs: Samuel's stock notes stay on the server.
  const data: ShopData = {
    title: RAW.title,
    tokenValue: RAW.tokenValue,
    startingTokens: RAW.startingTokens,
    goldenTokens: RAW.goldenTokens,
    hiddenPins: RAW.hiddenPins,
    from: RAW.from,
    boards: RAW.boards,
    pins: RAW.pins
      .filter(p => p.status !== 'out')
      .map(p => {
        const { id, name, maker, item, material, price, board, url, caption, image, w, h } = p;
        const extra = p as unknown as { options?: ShopData['pins'][number]['options']; maxQty?: number };
        return { id, name, maker, item, material, price, board, url, caption, image, w, h, options: extra.options, maxQty: extra.maxQty };
      }),
  };
  return <AnthalogyClient data={data} look={l} />;
}
