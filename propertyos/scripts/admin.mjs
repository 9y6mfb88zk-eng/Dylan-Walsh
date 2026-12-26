// Gives or removes platform administrator access. The person must already have registered and confirmed their email.
//   node scripts/admin.mjs grant someone@your-company.co.uk
//   node scripts/admin.mjs revoke someone@your-company.co.uk
import pg from "pg";

const [action, email] = process.argv.slice(2);
if (!["grant", "revoke"].includes(action) || !email) {
  console.error("Use: node scripts/admin.mjs grant|revoke <email>");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL first.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const { rows } = await client.query('update "user" set platform_admin = $1 where email = $2 and email_verified returning id', [action === "grant", email.trim().toLowerCase()]);
  if (!rows.length) {
    console.error("Nobody with that confirmed email address was found.");
    process.exitCode = 1;
  } else {
    await client.query("insert into audit_log (user_id, actor, action) values ($1, 'Command line', $2)", [rows[0].id, `admin.${action}`]);
    console.log(action === "grant" ? "Done. They need to turn on two-step sign-in before the admin area opens." : "Done. Admin access removed.");
  }
} finally {
  await client.end();
}
