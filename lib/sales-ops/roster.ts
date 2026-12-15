// Master roster: the one list of divisions, teams and reps that every Sales Ops
// surface reads (search, Scorecard, Reporting). On screen these are
// "Divisions"; code keys stay `region`.
//
// Data: roster.json, built from the Big Board bookings load by
// scripts/build-roster.py (load-big-board.py runs it on every load). A rep sits
// in the division and team where most of their bookings land. Small on purpose
// so client components (search in the nav) can import it.

import RAW from './roster.json';

export interface RosterTeam { name: string; division: string }
export interface RosterRep { name: string; division: string; team: string | null; state: string | null }

interface RosterFile {
  generated: string;
  source: string;
  divisions: string[];
  teams: RosterTeam[];
  reps: RosterRep[];
}

const DATA = RAW as RosterFile;

export const ROSTER_NOTE = `${DATA.generated}. ${DATA.source}`;

/** Divisions, alphabetical. Same set as the Bookings forecast table (Company and Unassigned left out). */
export const DIVISIONS: string[] = DATA.divisions;
export const TEAMS: RosterTeam[] = DATA.teams;
export const REPS: RosterRep[] = DATA.reps;

export const TEAMS_BY_DIVISION: Record<string, string[]> = Object.fromEntries(
  DIVISIONS.map(d => [d, TEAMS.filter(t => t.division === d).map(t => t.name)]),
);

const teamIndex = new Map(TEAMS.map(t => [t.name, t]));
const repIndex = new Map(REPS.map(r => [r.name, r]));

export const divisionOfTeam = (team: string): string | null => teamIndex.get(team)?.division ?? null;
export const findRep = (name: string): RosterRep | null => repIndex.get(name) ?? null;

// ---------------------------------------------------------------------------
// Scorecard links. HubGibson reads ?region= (division), ?team= and ?rep=.
// ---------------------------------------------------------------------------

const SCORECARD = '/sales-ops/scorecard';
const enc = encodeURIComponent;

export const divisionHref = (division: string) => `${SCORECARD}?region=${enc(division)}`;
export const teamHref = (team: string) => {
  const d = divisionOfTeam(team);
  return `${SCORECARD}?${d ? `region=${enc(d)}&` : ''}team=${enc(team)}`;
};
export const repHref = (rep: string) => `${SCORECARD}?rep=${enc(rep)}`;
