// Phase 1 config flag.
// MOCK_MODE = true: lead.revenue is editable, all data is synthetic, writes are in-memory.
// MOCK_MODE = false: requires wiring real ASP source, real pullthrough, and real spend ledger
// persistence. That path lives in WIN / Big Board. Do not set false here until that port is done.
export const MOCK_MODE = true;
