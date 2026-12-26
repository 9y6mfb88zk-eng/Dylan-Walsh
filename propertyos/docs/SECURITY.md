# Security

A self-assessment made while building PropertyOS. It isn't an independent penetration test, and one is recommended before launch.

## Checklist

| Risk | What protects against it | Checked by |
| --- | --- | --- |
| One customer seeing another's records | Every query about a customer runs as a database role that row-level security limits to named accounts. Links between records of two accounts are refused by the database. Access is worked out from the signed-in person, never from the request | Tests query every account table without a filter, write across accounts, and try each other's ids for cases, invoices, files and pages |
| Tenants seeing money, notes or other tenants | Separate data shape for the portal, built field by field on the server | Tests search everything sent to a tenant for private text, prices, rent |
| Contractors seeing other jobs | Only assigned jobs. No address or tenant details until they accept. Access ends when unassigned | Tests |
| Staff doing more than their role | Each action names the permission it needs, checked on the server | Tests for viewer, coordinator, manager and owner |
| Password guessing | Eight wrong passwords lock that address's sign-in for 15 minutes from anywhere. Limits per visitor address too. Resetting the password clears it | Browser test |
| Stolen passwords | Optional two-step sign-in with recovery codes, required for administrators. At least 12 characters. Hashed with scrypt | Browser test |
| Finding out who has an account | Registering and resetting give the same answer either way | Browser test |
| Stolen links | Reset, confirmation and invitation links expire and work once. Invitations are stored as hashes and work only for the address invited | Browser tests |
| Stolen sessions | HttpOnly, SameSite and, on HTTPS, Secure cookies. Seven days. Password changes end other sessions. Changing email needs the old address to agree. Deleting needs the password | Tests check cookie flags and session ending |
| Forged requests from other sites | Origin checked on every change, plus SameSite cookies | Tests send requests from another origin |
| Script injection | React escapes text. A content security policy runs only scripts with a code made for that page. One use of raw HTML, for search data, holds no user text | Every page opened in a browser with no policy errors |
| SQL injection | Parameters throughout. No SQL is built from input | Search of the code, tests with hostile ids |
| Harmful uploads | Type decided from contents, not the name. Photos are redrawn, which removes location data. Macros and scripted PDFs are refused where they can be seen. 20 MB limit. Never public, always sent as downloads other than photos. Optional ClamAV | Tests with disguised files |
| Spreadsheet formulas in exports | Cells that start like a formula are marked as text | Test |
| Forged payment events | Stripe's signature is checked, repeats ignored, test events refused in live mode, and subscriptions read again from Stripe | Tests with forged, repeated, late and wrong-mode events |
| Double payments or lost edits | Rows are locked while they change | Tests run changes at the same time |
| Leaked settings | Read only on the server. Not needed to build, and kept out of the image | Browser files searched for secrets, build done with none set |
| Vulnerable packages | Lockfile and `npm audit` in the checks | 0 known on 26 December 2026 |
| Details in errors | People see a plain message. Logs hold the kind of error, not the contents | Code review |
| Abuse of our emails | Invitations limited per account per day. Names can't contain links. The confirmation email carries nothing the sender typed | Test |

Headers on every page: Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy, Cross-Origin-Resource-Policy, and the content security policy.

## Known limits

- **No independent test** has been done.
- **Virus scanning is off** until ClamAV is set up, and that connection has not been tested against a real scanner. The checks on PDFs can't see inside compressed parts.
- **Someone can lock a person's sign-in** for 15 minutes by guessing wrong on purpose. They can still get in by resetting their password.
- **Style attributes are allowed** by the content security policy, because charts need them. Scripts are not.
- **The app's own login owns the tables**, and steps down to the limited role for customer records. Someone who could run code on the server could read everything. Keep the server and its secrets well protected.
- **Files are not encrypted by PropertyOS.** Use a disk or bucket that is encrypted at rest.
- Two-step sign-in is optional for landlords.

## If something goes wrong

1. Contain it: suspend the account or person in `/admin`, or stop the app.
2. Change any secret that may have been seen. Changing `BETTER_AUTH_SECRET` signs everyone out.
3. Save the logs and a backup before cleaning up.
4. If personal data was affected, UK law can require you to tell the ICO within 72 hours of finding out, and the people affected without undue delay. Get advice early. You also need to tell the landlords, because you hold their tenants' details on their behalf.
