// Phase 1 config flag.
// MOCK_MODE = true: lead.revenue is editable, all data is synthetic, writes are in-memory.
// MOCK_MODE = false: requires wiring real ASP source, real pullthrough, and real spend ledger
// persistence. That path lives in WIN / Big Board. Do not set false here until that port is done.
export const MOCK_MODE = true;

// Role gate bypass.
// BYPASS_ROLE_GATE = true: everyone sees Sales Ops surfaces and controls, no cookie needed.
// Flip to false to re-enable the sales_ops_role cookie gate on reads, writes, and UI affordances.
// Intended for demo and dev. Do not ship to production with this true.
export const BYPASS_ROLE_GATE = true;
