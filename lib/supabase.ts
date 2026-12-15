import { createClient } from '@supabase/supabase-js';

// Browser (anon) client. Public-facing key, safe to hardcode: it can only do
// what row level security allows. Kept for exactly two uses:
//   1. leaderboards (lib/leaderboards.ts, components/games/*), which RLS leaves
//      open for public read + append (supabase/rls.sql);
//   2. Grid attachment uploads to the public `grid-attachments` storage bucket
//      (gridDb.storage in lib/grid-db.ts).
// Every private table goes through a server route and lib/supabase-admin.ts.
const SUPABASE_URL = 'https://zusoxekerqrvdlctbkcc.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_rsJEEE17xhg45mkpVDithw_mCwwlDFh';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export interface GridStage {
  id: string;
  name: string;
  color: string;
  position: number;
  created_at: string;
}

// GridType stays as the DB shape (table is still `grid_types` + column `type_id`),
// but semantically it now represents an Owner (person or department).
export interface GridType {
  id: string;
  name: string;
  color: string;
  created_at: string;
}
export type GridOwner = GridType;

export interface GridTaskLink {
  label: string;
  url: string;
}

// Priority: 0 = Critical, 1 = High, 2 = Mid, 3 = Low
export type GridPriority = 0 | 1 | 2 | 3;

export interface GridTask {
  id: string;
  title: string;
  description?: string | null;
  stage_id?: string | null;
  type_id?: string | null;
  priority: GridPriority;
  blocked_reason?: string | null;
  blocker_owner_id?: string | null;
  qna?: string | null;
  attachments?: GridAttachment[];
  position: number;
  due_at?: string | null;
  cost?: number | null;
  links: GridTaskLink[];
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GridAttachment {
  name: string;
  url: string;
  size?: number;
  uploaded_at: string;
}

export interface GridSubtask {
  id: string;
  task_id: string;
  title: string;
  owner_id?: string | null;
  priority: GridPriority;
  blocked_reason?: string | null;
  blocker_owner_id?: string | null;
  due_at?: string | null;
  attachments: GridAttachment[];
  done: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface GridNotebook {
  id: string;
  content: string;
  updated_at: string;
}

export interface GridActivity {
  id: string;
  task_id: string;
  content: string;
  created_at: string;
}

export type BudgetKind = 'income' | 'expense' | 'savings' | 'transfer';
export type BudgetCadence = 'monthly' | 'annual' | 'biennial';

export interface BudgetPayer {
  id: string;
  name: string;
  color: string;
  created_at: string;
}

export interface BudgetCategory {
  id: string;
  name: string;
  color: string;
  kind: BudgetKind;
  is_active: boolean;
  created_at: string;
}

export interface BudgetRecurring {
  id: string;
  name: string;
  amount: number;
  payer_id?: string | null;
  category_id?: string | null;
  cadence: BudgetCadence;
  next_due_date?: string | null;
  remaining_debt?: number | null;
  remaining_payments?: number | null;
  is_active: boolean;
  note?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BudgetTransaction {
  id: string;
  occurred_on: string;
  amount: number;
  payer_id?: string | null;
  category_id?: string | null;
  kind: BudgetKind;
  description: string;
  note?: string | null;
  grid_task_id?: string | null;
  recurring_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GridTaskSavings {
  grid_task_id: string;
  cost: number;
  saved: number;
}

export interface CollectionItem {
  id: string;
  type: 'mtg' | 'pokemon' | 'sports_card' | 'memorabilia' | 'other';
  name: string;
  set_name?: string | null;
  card_number?: string | null;
  year?: string | null;
  brand?: string | null;
  condition?: string | null;
  grade?: string | null;
  is_foil?: boolean | null;
  is_rookie?: boolean | null;
  is_autographed?: boolean | null;
  item_subtype?: string | null;
  player?: string | null;
  sport?: string | null;
  team?: string | null;
  is_authenticated?: boolean | null;
  cert_number?: string | null;
  purchase_price?: number | null;
  purchase_date?: string | null;
  avg_sold_price?: number | null;
  avg_listing_price?: number | null;
  last_price_check?: string | null;
  api_image_url?: string | null;
  image_url?: string | null;
  notes?: string | null;
  quantity?: number | null;
  created_at: string;
}

// Old 'learning' rows stay in the table; the Learning cabinet is gone, so
// nothing reads or writes them anymore.
export type LeaderboardGame = 'grid' | 'tetris';

export interface Leaderboard {
  id: string;
  game: LeaderboardGame;
  player_initials: string;
  score: number;
  is_sam: boolean;
  played_at: string;
}
