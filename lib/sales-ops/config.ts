// Phase 1 config flag.
// MOCK_MODE = true: lead.revenue is editable, all data is synthetic, writes are in-memory.
// MOCK_MODE = false: requires wiring real ASP source, real pullthrough, and real spend ledger
// persistence. That path lives in WIN / Big Board. Do not set false here until that port is done.
export const MOCK_MODE = true;

// Access: Sales Ops (/sales-ops and /api/sales-ops) has no login and no
// barrier for now. Reads and writes are open; only the per-IP rate limits in
// rate-limit.ts apply. When Sales Ops moves into the company's single system,
// an access barrier must be built in there.
