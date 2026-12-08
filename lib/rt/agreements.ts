// RT Management agreements: templates and the envelope list.
// Phase 1: envelopes are placeholders so the page can be reviewed. Phase 2
// reads them from the SignuDoc instance (SIGNUDOC_URL) once it's deployed.
// No real names, emails or tax numbers live in this file.

export type TemplateId = 'consultant-agreement' | 'w9' | 'addendum';

export interface TemplateField {
  label: string;
  who: 'Consultant' | 'RT Management';
  kind: 'text' | 'checkbox' | 'tin' | 'signature' | 'date';
  required: boolean;
  note?: string;
}

export interface AgreementTemplate {
  id: TemplateId;
  name: string;
  purpose: string;
  status: 'ready' | 'needs-file' | 'needs-signudoc';
  statusNote: string;
  signers: string[];
  fields?: TemplateField[];
}

// IRS Form W-9 (Rev. March 2024). Field list follows the form's own line
// numbers so the SignuDoc template lines up 1:1 with the PDF.
export const W9_FIELDS: TemplateField[] = [
  { label: '1. Name (as shown on your income tax return)', who: 'Consultant', kind: 'text', required: true },
  { label: '2. Business name / disregarded entity name', who: 'Consultant', kind: 'text', required: false },
  { label: '3a. Federal tax classification', who: 'Consultant', kind: 'checkbox', required: true, note: 'Individual/sole proprietor, C corp, S corp, Partnership, Trust/estate, LLC (with tax class), Other' },
  { label: '3b. Foreign partners, owners or beneficiaries', who: 'Consultant', kind: 'checkbox', required: false, note: 'Only for partnerships, trusts and estates' },
  { label: '4. Exemptions (payee code, FATCA code)', who: 'Consultant', kind: 'text', required: false },
  { label: '5. Address', who: 'Consultant', kind: 'text', required: true },
  { label: '6. City, state and ZIP', who: 'Consultant', kind: 'text', required: true },
  { label: '7. Account number(s)', who: 'Consultant', kind: 'text', required: false },
  { label: "Requester's name and address", who: 'RT Management', kind: 'text', required: false, note: 'Pre-filled: RTSLR Management LLC' },
  { label: 'Part I. SSN or EIN', who: 'Consultant', kind: 'tin', required: true, note: 'Masked on entry. Stored only in SignuDoc, never on uelogy' },
  { label: 'Part II. Signature of U.S. person', who: 'Consultant', kind: 'signature', required: true },
  { label: 'Part II. Date', who: 'Consultant', kind: 'date', required: true, note: 'Auto-filled on signing' },
];

export const TEMPLATES: AgreementTemplate[] = [
  {
    id: 'consultant-agreement',
    name: 'Consultant Agreement',
    purpose: 'The main contract a new consultant signs with RT Management.',
    status: 'needs-signudoc',
    statusNote: 'Consultant attaches a photo ID and a voided check. Then Isaac or Sanjeev countersigns page 11, whoever gets to it first. Field map is ready; goes in as the template once SignuDoc is live.',
    signers: ['Consultant', 'RT Management'],
  },
  {
    id: 'w9',
    name: 'W-9',
    purpose: 'Taxpayer ID and certification, so RT Management can issue a 1099.',
    status: 'needs-signudoc',
    statusNote: 'Current IRS form (Rev. March 2024) is mapped, with RTSLR Management LLC pre-filled as requester. Goes in as the template once SignuDoc is live.',
    signers: ['Consultant'],
    fields: W9_FIELDS,
  },
  {
    id: 'addendum',
    name: 'Addendum',
    purpose: 'Changes or adds terms to a signed Consultant Agreement.',
    status: 'needs-signudoc',
    statusNote: 'Needs the addendum wording and SignuDoc.',
    signers: ['Consultant', 'RT Management'],
  },
];

export type EnvelopeStatus = 'draft' | 'sent' | 'viewed' | 'signed' | 'declined';

export interface Envelope {
  id: string;
  template: TemplateId;
  recipient: string;
  status: EnvelopeStatus;
  sentAt: string | null;
  updatedAt: string;
}

// Sample rows so the list renders. Replaced by SignuDoc data in phase 2.
export const SAMPLE_ENVELOPES: Envelope[] = [
  { id: 'sample-1', template: 'consultant-agreement', recipient: 'Sample Consultant A', status: 'signed', sentAt: '2026-12-01', updatedAt: '2026-12-02' },
  { id: 'sample-2', template: 'w9', recipient: 'Sample Consultant A', status: 'viewed', sentAt: '2026-12-02', updatedAt: '2026-12-05' },
  { id: 'sample-3', template: 'consultant-agreement', recipient: 'Sample Consultant B', status: 'sent', sentAt: '2026-12-07', updatedAt: '2026-12-07' },
  { id: 'sample-4', template: 'addendum', recipient: 'Sample Consultant C', status: 'draft', sentAt: null, updatedAt: '2026-12-08' },
];
