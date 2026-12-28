import RAW from '../../lib/anthalogy/anthalogy-pins.json';
import AnthalogyClient from '../../components/anthalogy/AnthalogyClient';
import type { ShopData, Look } from '../../components/anthalogy/types';


export const dynamic = 'force-dynamic';

interface PageProps { searchParams: Promise<{ look?: string; preview?: string }> }

export default async function AnthalogyPage({ searchParams }: PageProps) {
  const { look, preview } = await searchParams;
  // Samuel's way in from any screen: ?preview=<ANTHALOGY_PREVIEW_KEY>. Everyone else needs an unfolded phone.
  const key = process.env.ANTHALOGY_PREVIEW_KEY;
  const canPreview = !!key && preview === key;
  const l: Look = look === 'salon' ? 'salon' : 'folio';
  // Only what the page needs: Samuel's stock notes stay on the server.
  const data: ShopData = {
    title: RAW.title,
    tokenValue: RAW.tokenValue,
    startingTokens: RAW.startingTokens,
    goldenTokens: RAW.goldenTokens,
    houseBonus: RAW.houseBonus,
    houseSaid: RAW.houseSaid,
    hiddenPins: RAW.hiddenPins,
    from: RAW.from,
    boards: RAW.boards,
    pins: RAW.pins
      .filter(p => p.status !== 'out')
      .map(p => {
        const { id, name, maker, item, material, price, board, url, caption, image, w, h } = p;
        const extra = p as unknown as { options?: ShopData['pins'][number]['options']; maxQty?: number; house?: boolean; fromSamuel?: string; bonus?: ShopData['pins'][number]['bonus']; gallery?: ShopData['pins'][number]['gallery']; galleryTitle?: string; donation?: ShopData['pins'][number]['donation']; other?: ShopData['pins'][number]['other']; keepTile?: boolean; ask?: ShopData['pins'][number]['ask']; photos?: string[]; galleryAspect?: string; eta?: string; returnable?: boolean };
        return { id, name, maker, item, material, price, board, url, caption, image, w, h, options: extra.options, maxQty: extra.maxQty, house: extra.house, fromSamuel: extra.fromSamuel, bonus: extra.bonus, gallery: extra.gallery, galleryTitle: extra.galleryTitle, donation: extra.donation, other: extra.other, keepTile: extra.keepTile, ask: extra.ask, photos: extra.photos, galleryAspect: extra.galleryAspect, eta: extra.eta, returnable: extra.returnable };
      }),
  };
  return <AnthalogyClient data={data} look={l} preview={canPreview} opensAt={0} />;
}
