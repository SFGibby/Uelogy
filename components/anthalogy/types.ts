export type Look = 'book' | 'present' | 'gallery';

export interface Pin {
  id: string;
  name: string;
  price: number;
  board: string;
  url: string;
  caption: string;
  image: string;
  w: number;
  h: number;
}

export interface ShopData {
  title: string;
  startingBudget: number;
  hiddenPinBonus: number;
  hiddenPins: number;
  from: string;
  boards: string[];
  pins: Pin[];
}
