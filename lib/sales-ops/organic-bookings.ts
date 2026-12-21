// Organic leads that booked a deal: Merdeka's All Time Organic leads matched to
// Merdeka projects (name, then email / phone / ZIP + house number). Built by
// scripts/load-organic-bookings.py. No customer details: lead IDs are the same
// hashes the Lead Tracker uses, so a booked lead shows which campaign set it.

import RAW from './organic-bookings.json';

export interface OrganicBooking {
  deal: string;          // Merdeka project number
  booked_date: string;   // Merdeka submitted date
  lead_date: string | null; // day the organic lead came in (null: Enerflo deal, lead not in Merdeka)
  state: string | null;
  status: string;        // Active, Completed, Pending cancel, Cancelled, On hold
  product: string;
  rep: string;
  campaign: string | null; // cobalt | guiding_light | null (worked by our own reps)
  matched_on: string;
  lead_ids: string[];
}

const DATA = RAW as unknown as { generated: string; deals: OrganicBooking[] };
export const ORGANIC_BOOKINGS = DATA.deals;
export const ORGANIC_BOOKINGS_GENERATED = DATA.generated;

/** Lead hash -> the deal it booked. */
export const BOOKED_BY_LEAD = new Map<string, OrganicBooking>(
  DATA.deals.flatMap(d => d.lead_ids.map(h => [h, d] as const)),
);
