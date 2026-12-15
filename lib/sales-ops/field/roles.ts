// Field Desk roles and permission groups. Our own list and wording.
// Every grant carries a scope: own work, their team, or everyone.

import type { PermissionGroup, RoleDef } from './types';

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: 'doors', label: 'Doors',
    perms: [
      { key: 'doors.knock', label: 'Log knocks', description: 'Tap a home and record what happened at the door.' },
      { key: 'doors.book', label: 'Book from the door', description: 'Put a visit on the calendar while standing at the home.' },
      { key: 'doors.statuses', label: 'Edit door statuses', description: 'Change the list of door results reps can tap.' },
      { key: 'doors.areas', label: 'Hand out areas', description: 'Give reps or teams a set of streets to work.' },
    ],
  },
  {
    id: 'phones', label: 'Phones',
    perms: [
      { key: 'phones.queue', label: 'Work the call queue', description: 'Pull the next lead and log call results.' },
      { key: 'phones.templates', label: 'Edit text templates', description: 'Change the follow-up text sent after a missed call.' },
      { key: 'phones.reassign', label: 'Move leads between callers', description: 'Hand a lead from one caller to another.' },
      { key: 'phones.dnc_lift', label: 'Lift do not contact', description: 'Take a household off the do-not-contact list.', highRisk: true },
    ],
  },
  {
    id: 'calendar', label: 'Calendar and dispatch',
    perms: [
      { key: 'cal.view', label: 'See the calendar', description: 'View visits and who is running them.' },
      { key: 'cal.book', label: 'Book visits', description: 'Add a visit by hand.' },
      { key: 'cal.assign', label: 'Assign closers', description: 'Put a closer on a visit or take them off.' },
      { key: 'cal.dispatch', label: 'Send the day', description: 'Build tomorrow and send it to every closer.' },
    ],
  },
  {
    id: 'closing', label: 'Closing',
    perms: [
      { key: 'close.work', label: 'Run visits', description: 'Take visits and file the in-home report.' },
      { key: 'close.report_edit', label: 'Fix a filed report', description: 'Edit a report after the closer sent it.', highRisk: true },
    ],
  },
  {
    id: 'deals', label: 'Deals and money',
    perms: [
      { key: 'deals.view', label: 'See deals', description: 'Open deals with contract value, size and lender.' },
      { key: 'deals.status', label: 'Change deal status', description: 'Move a deal forward or mark it lost. Writes back to Enerflo.', highRisk: true },
      { key: 'deals.costs', label: 'See lead costs', description: 'Spend per lead, per visit and per close.' },
    ],
  },
  {
    id: 'admin', label: 'Admin',
    perms: [
      { key: 'admin.users', label: 'Invite and pause people', description: 'Add users and turn off access.', highRisk: true },
      { key: 'admin.roles', label: 'Edit roles', description: 'Change what each role can do.', highRisk: true },
      { key: 'admin.campaigns', label: 'Run campaigns', description: 'Create territories and set booking caps.' },
    ],
  },
];

export const ROLES: RoleDef[] = [
  {
    id: 'owner', label: 'Owner', summary: 'Everything, everywhere.',
    grants: Object.fromEntries(PERMISSION_GROUPS.flatMap(g => g.perms.map(p => [p.key, 'company' as const]))),
  },
  {
    id: 'area_manager', label: 'Area manager', summary: 'Runs a division. Sees money, can fix reports.',
    grants: {
      'doors.knock': 'team', 'doors.book': 'team', 'doors.statuses': 'company', 'doors.areas': 'team',
      'phones.queue': 'team', 'phones.reassign': 'team',
      'cal.view': 'team', 'cal.book': 'team', 'cal.assign': 'team', 'cal.dispatch': 'team',
      'close.report_edit': 'team',
      'deals.view': 'team', 'deals.status': 'team', 'deals.costs': 'team',
      'admin.campaigns': 'team',
    },
  },
  {
    id: 'dispatcher', label: 'Dispatcher', summary: 'Builds the closer schedule each night.',
    grants: { 'cal.view': 'company', 'cal.book': 'company', 'cal.assign': 'company', 'cal.dispatch': 'company', 'deals.view': 'company' },
  },
  {
    id: 'call_desk_lead', label: 'Call desk lead', summary: 'Owns the phones and the do-not-contact list.',
    grants: {
      'phones.queue': 'team', 'phones.templates': 'company', 'phones.reassign': 'team', 'phones.dnc_lift': 'company',
      'cal.view': 'team', 'cal.book': 'team', 'deals.view': 'team',
    },
  },
  {
    id: 'team_lead', label: 'Team lead', summary: 'Leads a door team in the field.',
    grants: { 'doors.knock': 'team', 'doors.book': 'team', 'doors.areas': 'team', 'cal.view': 'team', 'deals.view': 'team' },
  },
  {
    id: 'closer', label: 'Closer', summary: 'Runs visits and files reports.',
    grants: { 'cal.view': 'self', 'close.work': 'self', 'deals.view': 'self' },
  },
  {
    id: 'door_setter', label: 'Door setter', summary: 'Knocks doors and books visits.',
    grants: { 'doors.knock': 'self', 'doors.book': 'self', 'cal.view': 'self', 'deals.view': 'self' },
  },
  {
    id: 'phone_setter', label: 'Phone setter', summary: 'Works the call queue and books visits.',
    grants: { 'phones.queue': 'self', 'cal.book': 'self', 'cal.view': 'self', 'deals.view': 'self' },
  },
];
