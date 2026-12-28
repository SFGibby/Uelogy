export type Look = 'folio' | 'salon';

export interface Choice {
  id: string;
  label: string;
  price: number; // dollars, added to the pin's price
  note?: string;
  image?: string; // swaps the photo (a bag color)
  url?: string; // that choice's own page on the maker's site
  section?: string; // subheading inside a long list
  photos?: string[]; // more pictures of this pick, to swipe through
  requires?: string[]; // only offered when one of these is picked in the group named by requiresGroup
  about?: string; // a few lines shown under the group when this one is picked
  near?: string[]; // what's around it, shown with the about
}

export interface OptionGroup {
  id: string;
  label: string;
  kind: 'one' | 'many';
  default?: string;
  requiresGroup?: string;
  choices: Choice[];
}

export interface Pin {
  id: string;
  name: string;
  maker: string;
  item: string;
  material: string;
  price: number;
  board: string;
  url: string;
  caption: string;
  image: string;
  w: number;
  h: number;
  options?: OptionGroup[];
  maxQty?: number;
  fromSamuel?: string; // a note from Samuel on this pin
  galleryAspect?: string;
  eta?: string; // delivery note on her board, e.g. "Arriving Thu, Jan 8"
  returnable?: boolean; // she can unlock it from her board and get the tokens back // shape of the closeup photos, when they differ from the tile
  house?: boolean; // a house choice: locking one in earns the house bonus
  gallery?: { title: string; image: string; url: string }[]; // pictures shown in the closeup, each linking out
  galleryTitle?: string;
  ask?: { id: string; label: string; placeholder?: string }[]; // short answers she types in
  credit?: string;
  photos?: string[]; // more pictures of it, to swipe through
  keepTile?: boolean; // the tile keeps its own picture until she locks
  other?: { prompt: string }; // she writes her idea
  donation?: { photo: string; thanks: string }; // she types an amount; tokens = qty
  bonus?: { tokens: number; tag: string; head: string; text: string; done: string; said?: string }; // lock this pin in for extra tokens
}

export interface ShopData {
  title: string;
  tokenValue: number; // dollars per token; never shown
  startingTokens: number;
  goldenTokens: number;
  houseBonus: number;
  houseSaid?: string; // shown after she locks in a house choice
  hiddenPins: number;
  from: string;
  boards: string[];
  pins: Pin[];
}
