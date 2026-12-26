-- The start-up screen opens SABLE by itself from 7.2. Saving any setting used to store every default with it, so accounts
-- from earlier versions carry the old "wait for a tap". Changed once here; Settings → Startup can still turn it off.
UPDATE kv SET v = json_set(v, '$.startup.autoOpen', json('true'), '$.startup.fullDiagnostics', json('false'))
WHERE k = 'settings' AND json_valid(v) AND json_type(v, '$.startup') = 'object';
