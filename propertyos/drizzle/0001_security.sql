-- Customer isolation.
--
-- The application signs in as the role that owns these tables, then switches to `propertyos_app`
-- for every query about a customer's records, naming the accounts it is working for in `app.org_ids`.
-- `propertyos_app` cannot sign in by itself, and the policies below limit it to those accounts,
-- so a query that forgets its own account filter still cannot return another customer's rows.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'propertyos_app') THEN
    CREATE ROLE propertyos_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  EXECUTE format('GRANT propertyos_app TO %I', current_user);
END $$;
--> statement-breakpoint
CREATE FUNCTION app_org_ids() RETURNS uuid[] LANGUAGE sql STABLE AS $$
  SELECT coalesce(string_to_array(nullif(current_setting('app.org_ids', true), ''), ',')::uuid[], '{}')
$$;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO propertyos_app;
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'memberships','invitations','properties','property_dates','tenants','contractors','cases','quotes','visits','case_events',
    'files','documents','invoices','invoice_lines','payments','reviewed_findings','notifications','reminders_sent'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY own_account ON %I TO propertyos_app USING (org_id = ANY ((SELECT app_org_ids())::uuid[])) WITH CHECK (org_id = ANY ((SELECT app_org_ids())::uuid[]))', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO propertyos_app', t);
  END LOOP;
  -- Billing is written only by confirmed Stripe events.
  FOREACH t IN ARRAY ARRAY['subscriptions','billing_invoices'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY own_account ON %I FOR SELECT TO propertyos_app USING (org_id = ANY ((SELECT app_org_ids())::uuid[]))', t);
    EXECUTE format('GRANT SELECT ON %I TO propertyos_app', t);
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE organisations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY own_account ON organisations TO propertyos_app USING (id = ANY ((SELECT app_org_ids())::uuid[]));
--> statement-breakpoint
GRANT SELECT, UPDATE ON organisations TO propertyos_app;
--> statement-breakpoint
-- Entries can be added and read, never changed or removed.
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY own_account ON audit_log TO propertyos_app USING (org_id = ANY ((SELECT app_org_ids())::uuid[])) WITH CHECK (org_id = ANY ((SELECT app_org_ids())::uuid[]));
--> statement-breakpoint
GRANT SELECT, INSERT ON audit_log TO propertyos_app;
--> statement-breakpoint
GRANT USAGE ON SEQUENCE audit_log_id_seq TO propertyos_app;
--> statement-breakpoint
ALTER TABLE email_outbox ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY own_account ON email_outbox TO propertyos_app USING (org_id = ANY ((SELECT app_org_ids())::uuid[])) WITH CHECK (org_id = ANY ((SELECT app_org_ids())::uuid[]));
--> statement-breakpoint
GRANT SELECT, INSERT ON email_outbox TO propertyos_app;
--> statement-breakpoint
-- A contractor's business is visible only to accounts that have it in their directory.
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY linked ON businesses TO propertyos_app USING (EXISTS (SELECT 1 FROM contractors c WHERE c.business_id = businesses.id));
--> statement-breakpoint
GRANT SELECT, UPDATE (next_invoice_number) ON businesses TO propertyos_app;
--> statement-breakpoint
-- Names and addresses of people connected to the account. Never passwords, sessions or two-factor secrets.
ALTER TABLE "user" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY connected ON "user" FOR SELECT TO propertyos_app USING (
  EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = "user".id)
  OR EXISTS (SELECT 1 FROM tenants t WHERE t.user_id = "user".id)
  OR EXISTS (SELECT 1 FROM contractors c JOIN businesses b ON b.id = c.business_id WHERE b.owner_id = "user".id)
);
--> statement-breakpoint
GRANT SELECT (id, name, email, kind, muted_emails, suspended_at) ON "user" TO propertyos_app;
