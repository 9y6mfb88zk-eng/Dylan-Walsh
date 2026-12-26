# Database schema

SQLite, one file (`jarvis.db`). Changes are numbered files in `server/migrations/`; they run once, in order, after an automatic copy of the database is saved to `backups/`. Never edit a migration that has shipped; add the next number.

- Money is integer pence. AI cost is integer millionths of a US dollar.
- Dates are ISO text. Lists and structured values are JSON text.
- Deleting a project, client or run removes what belongs only to it (`ON DELETE CASCADE`).
- 84 tables, plus `schema_migrations`, which records the changes already made. The interface redesign added none. Version 7.3 added one (`ai_permits`).

| Table | Since | Holds | Columns |
|---|---|---|---|
| `activity` | 007 |  | id, at, kind, summary, detail, device_id |
| `agent_runs` | 011 | the agent queue and results | id, parent_id, step_key, depends_on, agent, objective, input, project_id, permission_level, priority, status, status_reason, phase, origin, idempotency_key, attempts, max_attempts, not_before, lease_owner, lease_until, steps, max_steps, budget_micros, system_prompt, model, checkpoint, container_id, plan, question, answer, output, verification, error, created_at, started_at, finished_at, updated_at, paid_ok (014: a person agreed to its cost) |
| `ai_permits` | 014 | each question asked before a paid request, the answer, and the most it may cost | id, created_at, purpose, what, reason, model, estimate_micros, max_micros, fingerprint, device_id, status, granted_by, decided_at, expires_at |
| `ai_usage` | 011 | one row per Claude request with real token counts | id, at, purpose, scope, model, run_id, project_id, input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, web_searches, cost_micros, priced, partial, permit_id (014) |
| `alarm_events` | 007 |  | id, alarm_id, label, scheduled_for, event, device_id, detail, at |
| `alarm_sounds` | 007 |  | id, name, file, mime, size, created_at |
| `alarms` | 007 |  | id, label, time, repeat, days, date, enabled, sound, volume, gradual, snooze_minutes, message, next_at, snoozed_until, created_at, updated_at |
| `api_calls` | 007 |  | id, at, provider, model, purpose, latency_ms, ok, error |
| `approvals` | 011 | exact actions waiting for or given approval | id, run_id, tool_use_id, agent, action, title, reason, payload, payload_hash, consequences, cost_note, reversible, status, expires_at, decided_at, decided_by, decision_note, executed_at, result, created_at |
| `audit_log` | 002 | security events | id, at, device_id, action, detail, ip |
| `backtests` | 011 |  | id, strategy_id, series_id, config, result, run_id, at |
| `bills` | 005 |  | id, name, amount, kind, frequency, day_of_month, month, weekday, date, certainty, match_text, category, active, created_at |
| `briefings` | 007 |  | id, kind, text, facts, sources, created_at |
| `budgets` | 005 |  | category, amount |
| `business_expenses` | 007 |  | id, business_id, description, amount, category, date, created_at, project_id, tax_category |
| `businesses` | 007 |  | id, name, description, website, created_at |
| `clients` | 007 |  | id, business_id, name, company, email, phone, stage, value, next_follow_up, source, notes, created_at, updated_at |
| `connections` | 005 | encrypted bank/calendar tokens | id, provider, status, access_token_enc, refresh_token_enc, expires_at, scope, external_user_id, created_at, last_sync_at, last_error |
| `conversations` | 003 |  | id, title, summary, summarized_until, created_at, updated_at |
| `debts` | 007 |  | id, name, balance, apr, min_payment, due_day, created_at, updated_at |
| `devices` | 002 | each signed-in browser, phone or laptop | id, user_id, name, kind, user_agent, created_at, last_seen, last_ip, revoked_at |
| `diag_history` | 007 |  | id, at, check_name, status, latency_ms, detail |
| `diagnostic_runs` | 008 |  | id, at, level, overall, duration_ms, summary, narration |
| `documents` | 007 |  | id, name, mime, size, file, text, summary, folder, created_at |
| `error_log` | 007 |  | id, at, source, message, detail |
| `events` | 006 |  | id, source, external_id, title, start, end, all_day, location, notes, important, updated_at, recurrence |
| `fin_accounts` | 005 |  | id, connection_id, name, type, currency, balance, total_balance, shared, closed, updated_at |
| `fin_pots` | 005 |  | id, account_id, name, balance, currency, deleted, updated_at |
| `fin_transactions` | 005 | bank and manual transactions | id, account_id, created, amount, currency, description, merchant, provider_category, category, category_override, internal, pot_transfer, declined, settled, matched_id, note |
| `focus_sessions` | 007 |  | id, label, kind, planned_minutes, started_at, ends_at, ended_at, completed, notified |
| `goal_milestones` | 007 |  | id, goal_id, title, due, done, sort |
| `goals` | 007 |  | id, title, kind, description, target_date, progress, status, created_at, updated_at |
| `habit_checks` | 007 |  | habit_id, date, count |
| `habits` | 007 |  | id, name, frequency, target, reminder_time, active, created_at |
| `ideas` | 001 | suggested ideas | id, title, pitch, why_now, mvp, first_move, budget, added_to_tasks, created_at |
| `income` | 011 |  | id, date, kind, description, amount, tax_amount, tax_category, client_id, product_id, subscription_id, invoice_id, project_id, reference, created_at |
| `interactions` | 007 |  | id, client_id, kind, summary, at |
| `invoices` | 007 |  | id, number, business_id, client_id, items, total, currency, status, issued, due, paid_at, notes, created_at, project_id, subtotal, tax_rate, tax_amount, seller |
| `kv` | 001 | settings and small state | k, v |
| `market_series` | 011 | saved price histories | id, symbol, name, source, interval, currency, bars, fetched_at, days, checked_at, error (012) |
| `market_snapshots` | 011 |  | id, subject_id, run_id, findings, at |
| `market_subjects` | 011 |  | id, kind, name, url, focus, profile, last_run_id, last_checked_at, created_at, updated_at |
| `memories` | 001 |  | id, fact, created_at, category, sensitive, status, source, embedding, updated_at, pinned, topic |
| `messages` | 001 |  | id, role, content, created_at, conversation_id, device_id, client_id, sources, meta |
| `milestones` | 004 |  | id, project_id, title, due, done, sort |
| `notes` | 007 |  | id, title, body, tags, pinned, created_at, updated_at |
| `notifications` | 007 |  | id, kind, title, body, url, data, created_at, read_at, dismissed_at, snooze_until |
| `oauth_states` | 005 |  | state_hash, provider, device_id, verifier, created_at, expires_at |
| `op_records` | 009 |  | id, op, kind, title, status, data, tags, notes, lat, lon, created_at, updated_at |
| `opportunities` | 011 | scored business ideas | id, title, summary, target_customer, problem, revenue_model, status, status_reason, scores, overall, evidence, report, run_id, project_id, origin, created_at, updated_at |
| `opportunity_validation` | 011 |  | id, opportunity_id, kind, date, result, signal, people, amount, created_at |
| `pairing_codes` | 002 |  | code_hash, short_code, created_by, expires_at, used_at, used_by |
| `paper_accounts` | 011 |  | id, name, currency, start_cash, cash, created_at |
| `paper_trades` | 011 | simulated trades only | id, account_id, series_id, side, quantity, quote, quote_date, price, fee, note, at |
| `pending_actions` | 006 |  | id, kind, payload, summary, status, result, created_at, expires_at |
| `products` | 011 |  | id, name, description, price, billing, project_id, active, created_at |
| `projects` | 004 | projects of every kind, including creative ideas | id, title, goal, status, notes, created_at, updated_at, kind, deadline, opportunity_id |
| `proposals` | 007 |  | id, client_id, title, body, amount, status, created_at, updated_at |
| `push_subs` | 001 |  | endpoint, sub, created_at, device_id |
| `recovery_codes` | 011 | hashed one-time recovery codes | id, user_id, code_hash, created_at, used_at |
| `reminders` | 001 |  | id, text, due_at, fired, fired_at, created_at, client_id, repeat, times_fired |
| `research` | 006 |  | id, query, report, sources, status, error, created_at, folder, kind |
| `routine_runs` | 007 |  | id, routine_id, trigger, started_at, finished_at, status, output, error |
| `routines` | 007 |  | id, name, description, enabled, schedule, actions, builtin, last_run_at, next_run_at, created_at, updated_at, trigger_phrase |
| `run_events` | 011 |  | id, run_id, at, kind, message, detail |
| `run_sources` | 011 |  | id, run_id, url, title, retrieved_at, cited |
| `run_tool_calls` | 011 | every tool call, so none runs twice | tool_use_id, run_id, tool, input, level, status, result, started_at, finished_at |
| `saved_locations` | 007 |  | id, name, lat, lon, timezone, country, created_at |
| `saved_sources` | 007 |  | id, url, title, note, folder, research_id, created_at |
| `savings_goals` | 007 |  | id, name, target, saved, deadline, created_at |
| `service_status` | 006 |  | name, last_run, last_ok, last_error, last_error_at, detail |
| `sessions` | 002 | session token hashes and expiry | token_hash, device_id, created_at, last_seen, expires_at, absolute_expires_at, rotated_at, revoked_at |
| `smart_devices` | 007 |  | entity_id, name, domain, state, allowed, updated_at |
| `strategies` | 011 |  | id, name, kind, params, notes, created_at |
| `studio_blobs` | 011 |  | hash, size, content |
| `studio_checks` | 011 |  | id, studio_id, commit_id, ok, results, log, duration_ms, run_id, at |
| `studio_commits` | 011 | version history of studio projects | id, studio_id, parent, message, author, run_id, manifest, at |
| `studio_projects` | 011 | games, sites and apps (design holds genre and cover) | id, project_id, type, design, budget, preview_token, published_slug, published_commit, published_at, head, created_at, updated_at |
| `subscriptions` | 011 |  | id, client_id, product_id, project_id, amount, interval, status, started, cancelled_on, notes, created_at |
| `tasks` | 001 |  | id, title, notes, due, done, source, created_at, completed_at, client_id, project_id, milestone_id, priority, updated_at, category, progress |
| `market_quotes` | 012 | the latest price, kept apart from history | symbol, price, currency, source, quoted_at, fetched_at |
| `content_items` | 012 | video and content ideas, and everything prepared for them | id, title, format, status, channel, premise, audience, originality, competition, difficulty, potential, titles, thumbnail, outline, script, storyboard, production, description, tags, results, evidence, publish_on, project_id, run_id, origin, created_at, updated_at |
| `trading_journal` | 011 |  | id, title, body, mood, backtest_id, trade_id, author, at |
| `users` | 002 | the one owner account | id, username, password_hash, password_changed_at, created_at |

## Small state in `kv`

The AI settings (who answers, the model, when to ask) are part of `settings`. The last look at the computer is `ai.hardware`, speed tests are `ai.benchmarks`, the last measured speed is `ai.lastSpeed`, and `ai.noCredit` holds the time Claude's credit ran out. The models themselves are kept by Ollama, outside the database.
