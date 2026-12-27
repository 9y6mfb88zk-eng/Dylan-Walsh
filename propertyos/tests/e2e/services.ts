import { createServer } from "node:http";
import { simpleParser } from "mailparser";
import { SMTPServer } from "smtp-server";

/**
 * Stand-ins for the outside world, so the tests never send a real email or touch a real Stripe account:
 * an SMTP server that keeps what it receives, and the few Stripe endpoints the app calls.
 */
interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}
const mails: Mail[] = [];

new SMTPServer({
  authOptional: true,
  disabledCommands: ["STARTTLS"],
  onData(stream, session, done) {
    simpleParser(stream).then((m) => {
      mails.push({ to: session.envelope.rcptTo.map((r) => r.address).join(","), subject: m.subject ?? "", text: m.text ?? "", html: String(m.html || "") });
      done();
    }, done);
  },
}).listen(2526, "127.0.0.1");

const subscriptions = new Map<string, unknown>();
let made = 0;

createServer((request, response) => {
  let body = "";
  request.on("data", (d) => (body += d));
  request.on("end", () => {
    const url = new URL(request.url!, "http://localhost");
    const send = (data: unknown, status = 200) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(data));
    };
    const sent = new URLSearchParams(body);
    if (url.pathname === "/ready") return send({ ok: true });
    if (url.pathname === "/mail") return send(mails.filter((m) => m.to === url.searchParams.get("to")));
    if (url.pathname === "/test/subscription") {
      const s = JSON.parse(body) as { id: string };
      subscriptions.set(s.id, s);
      return send({ ok: true });
    }
    if (url.pathname === "/v1/customers") return send({ id: `cus_test_${++made}`, object: "customer" });
    if (url.pathname === "/v1/checkout/sessions") return send({ id: `cs_test_${++made}`, object: "checkout.session", url: `${sent.get("success_url")}&customer=${sent.get("customer")}&price=${sent.get("line_items[0][price]")}` });
    if (url.pathname === "/v1/billing_portal/sessions") return send({ id: `bps_${++made}`, object: "billing_portal.session", url: `${sent.get("return_url")}&portal=1` });
    const s = /^\/v1\/subscriptions\/(.+)$/.exec(url.pathname);
    if (s && subscriptions.has(s[1])) return send(subscriptions.get(s[1]));
    send({ error: { message: `Not part of the test stand-in: ${request.method} ${url.pathname}`, type: "invalid_request_error" } }, 404);
  });
}).listen(12112, "127.0.0.1", () => console.log("Test services ready"));
