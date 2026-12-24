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
    startingBudget: RAW.startingBudget,
    hiddenPinBonus: RAW.hiddenPinBonus,
    hiddenPins: RAW.hiddenPins,
    from: RAW.from,
    boards: RAW.boards,
    pins: RAW.pins
      .filter(p => p.status !== 'out')
      .map(({ id, name, maker, item, material, price, board, url, caption, image, w, h }) => ({ id, name, maker, item, material, price, board, url, caption, image, w, h })),
  };
  return <AnthalogyClient data={data} look={l} />;
}
