// Mock signature envelopes for the Big Board Signatures tab.
// Shape mirrors SignuDoc's envelope model so the port to a real data source
// (Vercel-deployed SignuDoc instance -> Neon Postgres) stays trivial: the
// table columns and type names line up.
//
// No real homeowner names, no real emails, no real documents. Safe to commit.

export type SignatureStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'signed'
  | 'declined'
  | 'voided'
  | 'completed';

export interface SignatureRecipient {
  name: string;
  email: string;
  signedAt: string | null;   // ISO datetime
  viewedAt: string | null;   // ISO datetime
}

export interface SignatureEnvelope {
  id: string;                      // uuid
  docName: string;                 // document title
  recipients: SignatureRecipient[];
  status: SignatureStatus;
  createdAt: string;               // ISO datetime
  sentAt: string | null;           // ISO datetime
  completedAt: string | null;      // ISO datetime (all signers done)
  link: string;                    // URL to the envelope in SignuDoc
  updatedAt: string;               // ISO datetime
  notes?: string;                  // optional sender note
}

const BASE = 'https://signudoc.example.com/envelopes';

export const MOCK_SIGNATURES: SignatureEnvelope[] = [
  {
    id: 'env-0001',
    docName: 'Battery backup install consent',
    recipients: [
      { name: 'Homeowner 1', email: 'h1@example.com', viewedAt: '2026-12-02T14:12:00-07:00', signedAt: '2026-12-02T14:18:00-07:00' },
    ],
    status: 'completed',
    createdAt: '2026-12-01T09:30:00-07:00',
    sentAt:    '2026-12-01T09:31:00-07:00',
    completedAt: '2026-12-02T14:18:00-07:00',
    updatedAt:   '2026-12-02T14:18:00-07:00',
    link: `${BASE}/env-0001`,
    notes: 'Primary + backup disconnect scope',
  },
  {
    id: 'env-0002',
    docName: 'NLITN pricing addendum',
    recipients: [
      { name: 'Homeowner 2', email: 'h2@example.com', viewedAt: '2026-12-03T10:05:00-07:00', signedAt: null },
      { name: 'Co-signer',   email: 'cs2@example.com', viewedAt: null, signedAt: null },
    ],
    status: 'viewed',
    createdAt: '2026-12-03T09:55:00-07:00',
    sentAt:    '2026-12-03T09:56:00-07:00',
    completedAt: null,
    updatedAt:   '2026-12-03T10:05:00-07:00',
    link: `${BASE}/env-0002`,
  },
  {
    id: 'env-0003',
    docName: 'Palmetto Energy Backup rider',
    recipients: [
      { name: 'Homeowner 3', email: 'h3@example.com', viewedAt: null, signedAt: null },
    ],
    status: 'sent',
    createdAt: '2026-12-04T11:40:00-07:00',
    sentAt:    '2026-12-04T11:41:00-07:00',
    completedAt: null,
    updatedAt:   '2026-12-04T11:41:00-07:00',
    link: `${BASE}/env-0003`,
  },
  {
    id: 'env-0004',
    docName: 'Scope change -- panel count 20 -> 22',
    recipients: [
      { name: 'Homeowner 4', email: 'h4@example.com', viewedAt: '2026-12-04T15:22:00-07:00', signedAt: null },
    ],
    status: 'declined',
    createdAt: '2026-12-04T15:00:00-07:00',
    sentAt:    '2026-12-04T15:01:00-07:00',
    completedAt: null,
    updatedAt:   '2026-12-04T15:25:00-07:00',
    link: `${BASE}/env-0004`,
    notes: 'Declined -- requested call instead',
  },
  {
    id: 'env-0005',
    docName: 'Welcome Verification Call script ack',
    recipients: [
      { name: 'Homeowner 5', email: 'h5@example.com', viewedAt: null, signedAt: null },
    ],
    status: 'draft',
    createdAt: '2026-12-05T08:12:00-07:00',
    sentAt: null,
    completedAt: null,
    updatedAt: '2026-12-05T08:12:00-07:00',
    link: `${BASE}/env-0005`,
  },
];
