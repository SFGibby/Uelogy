-- Scrub real work names from the OLD grid program board (grid_tasks + grid_types).
-- Per HQ rules: work data stays in the work account, not here.
-- The new HQ task board at /grid/tasks uses the separate `tasks` table.
--
-- STATUS: Rename of SunPower type -> 'Work' has been applied.
-- The grid_tasks rows themselves still need Samuel's call: truncate, targeted
-- update, or leave in place. See the three options in the HQ session notes.

-- Already ran (keep for idempotency):
update grid_types
  set name = 'Work'
  where lower(name) = 'sunpower';

-- To truncate the whole OLD board, uncomment and run:
-- truncate grid_tasks cascade;

-- To targeted-scrub rows matching work patterns, uncomment and tune:
-- update grid_tasks
--   set title = 'Work task (scrubbed)',
--       description = 'Content removed. See work account.'
--   where lower(title)       like '%enerflo%'
--      or lower(description) like '%enerflo%'
--      or lower(title)       like '%sunpower%'
--      or lower(description) like '%sunpower%';
