import RAW from '../../lib/anthalogy/anthalogy-pins.json';
import AnthalogyClient from '../../components/anthalogy/AnthalogyClient';
import type { ShopData, Look } from '../../components/anthalogy/types';
import { cookies } from 'next/headers';
import { enterShop, gateToken, stillShut } from './gate';
import g from './gate.module.css';


export const dynamic = 'force-dynamic';

interface PageProps { searchParams: Promise<{ look?: string; preview?: string; nope?: string }> }

export default async function AnthalogyPage({ searchParams }: PageProps) {
  const { look, preview, nope } = await searchParams;
  if (await stillShut()) {
    const has = (await cookies()).get('anthalogy_gate')?.value;
    const okKey = !!process.env.ANTHALOGY_PREVIEW_KEY && preview === process.env.ANTHALOGY_PREVIEW_KEY;
    if (!okKey && has !== (await gateToken())) return <Gate wrong={nope === '1'} />;
  }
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
    hiddenPins: RAW.hiddenPins,
    from: RAW.from,
    boards: RAW.boards,
    pins: RAW.pins
      .filter(p => p.status !== 'out')
      .map(p => {
        const { id, name, maker, item, material, price, board, url, caption, image, w, h } = p;
        const extra = p as unknown as { options?: ShopData['pins'][number]['options']; maxQty?: number; house?: boolean; fromSamuel?: string; bonus?: ShopData['pins'][number]['bonus']; gallery?: ShopData['pins'][number]['gallery']; galleryTitle?: string; donation?: ShopData['pins'][number]['donation']; other?: ShopData['pins'][number]['other']; keepTile?: boolean; ask?: ShopData['pins'][number]['ask']; photos?: string[] };
        return { id, name, maker, item, material, price, board, url, caption, image, w, h, options: extra.options, maxQty: extra.maxQty, house: extra.house, fromSamuel: extra.fromSamuel, bonus: extra.bonus, gallery: extra.gallery, galleryTitle: extra.galleryTitle, donation: extra.donation, other: extra.other, keepTile: extra.keepTile, ask: extra.ask, photos: extra.photos };
      }),
  };
  return <AnthalogyClient data={data} look={l} preview={canPreview} />;
}

function Gate({ wrong }: { wrong: boolean }) {
  return (
    <main className={g.gate}>
      <div className={g.book}>
        <div className={g.label}>
          <span className={g.seal}>A</span>
          <span className={g.title}>Anthalogy</span>
        </div>
      </div>
      <p className={g.when}>Opens Christmas morning at 8.</p>
      <form action={enterShop} className={g.form}>
        <input name="password" type="password" placeholder="Password" autoCapitalize="none" autoCorrect="off" aria-label="Password" className={g.input} />
        <button type="submit" className={g.btn}>Open</button>
      </form>
      {wrong && <p className={g.nope}>Not yet. Go back to sleep.</p>}
    </main>
  );
}
