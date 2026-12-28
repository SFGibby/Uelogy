// Field Desk display labels and chip colors. All copy is ours.

import type { BigBoardChipVariant } from '../reporting-design';
import type { ApptState, CallOutcome, DealStatus, FieldRole, PermScope } from './types';

export const APPT_STATE: Record<ApptState, { label: string; chip: BigBoardChipVariant }> = {
  open:       { label: 'Needs a closer', chip: 'bad' },
  booked:     { label: 'Closer set',     chip: 'acc' },
  confirmed:  { label: 'Confirmed',      chip: 'acc' },
  on_the_way: { label: 'Driving',        chip: 'warn' },
  sitting:    { label: 'In the home',    chip: 'warn' },
  report_due: { label: 'Report due',     chip: 'warn' },
  signed:     { label: 'Signed',         chip: 'good' },
  no_sale:    { label: 'No sale',        chip: 'mute' },
  not_home:   { label: 'Not home',       chip: 'mute' },
  moved:      { label: 'Moved',          chip: 'mute' },
  canceled:   { label: 'Canceled',       chip: 'mute' },
  no_show:    { label: 'No show',        chip: 'bad' },
};

export const ACTIVE_APPT: ApptState[] = ['open', 'booked', 'confirmed', 'on_the_way', 'sitting', 'report_due'];
export const DONE_APPT: ApptState[] = ['signed', 'no_sale', 'not_home', 'moved', 'canceled', 'no_show'];

export const DEAL_STATUS: Record<DealStatus, { label: string; chip: BigBoardChipVariant; pull: number; group: 'open' | 'won' | 'lost' }> = {
  visit_booked:  { label: 'Visit booked',    chip: 'acc',  pull: 0.15, group: 'open' },
  return_visit:  { label: 'Return visit',    chip: 'warn', pull: 0.35, group: 'open' },
  reschedule:    { label: 'Needs new time',  chip: 'warn', pull: 0.2,  group: 'open' },
  signed:        { label: 'Signed',          chip: 'good', pull: 0.7,  group: 'won' },
  site_survey:   { label: 'Site survey',     chip: 'good', pull: 0.78, group: 'won' },
  permitting:    { label: 'Permitting',      chip: 'good', pull: 0.88, group: 'won' },
  installed:     { label: 'Installed',       chip: 'good', pull: 1,    group: 'won' },
  lost_credit:   { label: 'Lost, credit',    chip: 'bad',  pull: 0,    group: 'lost' },
  lost_roof:     { label: 'Lost, roof',      chip: 'bad',  pull: 0,    group: 'lost' },
  lost_bill:     { label: 'Lost, bill',      chip: 'bad',  pull: 0,    group: 'lost' },
  lost_interest: { label: 'Lost, no interest', chip: 'bad', pull: 0,  group: 'lost' },
  canceled:      { label: 'Canceled',        chip: 'mute', pull: 0,    group: 'lost' },
};

export const CALL_OUTCOME: Record<CallOutcome, { label: string; chip: BigBoardChipVariant }> = {
  dialed:         { label: 'Called',           chip: 'mute' },
  connected:      { label: 'Talked',           chip: 'acc' },
  no_answer:      { label: 'No answer',        chip: 'mute' },
  voicemail:      { label: 'Left voicemail',   chip: 'mute' },
  bad_number:     { label: 'Bad number',       chip: 'warn' },
  not_interested: { label: 'Not interested',   chip: 'warn' },
  callback:       { label: 'Call back',        chip: 'acc' },
  booked:         { label: 'Booked a visit',   chip: 'good' },
  do_not_contact: { label: 'Do not contact',   chip: 'bad' },
};

export const ROLE_LABEL: Record<FieldRole, string> = {
  owner: 'Owner',
  area_manager: 'Area manager',
  team_lead: 'Team lead',
  dispatcher: 'Dispatcher',
  call_desk_lead: 'Call desk lead',
  closer: 'Closer',
  door_setter: 'Door setter',
  phone_setter: 'Phone setter',
};

export const SCOPE_LABEL: Record<PermScope, string> = {
  self: 'Own work',
  team: 'Their team',
  company: 'Everyone',
};

export function money(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

export function moneyShort(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `$${Math.round(n / 1000)}K`;
  return money(n);
}

export function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function dateOf(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
