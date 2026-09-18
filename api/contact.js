// Vercel Serverless Function — receives the contact form, verifies Turnstile, emails you.
// Lives at api/contact.js in your repo root. Vercel exposes it at /api/contact automatically.
//
// Environment variables (Vercel > Project > Settings > Environment Variables):
//   TURNSTILE_SECRET  from Cloudflare Turnstile (secret key)
//   RESEND_API_KEY    from resend.com
//   TO_EMAIL          your real inbox — never appears in the page
//   FROM_EMAIL        e.g. site@albaki.com (domain verified in Resend)

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("method not allowed");

  const body = req.body || {};
  const name = String(body.name || "").slice(0, 200);
  const email = String(body.email || "").slice(0, 200);
  const message = String(body.message || "").slice(0, 5000);

  // honeypot: bots fill this, humans never see it. Pretend success.
  if (body.website) return res.status(200).send("ok");
  if (!name || !email || !message) return res.status(400).send("missing fields");

  if (process.env.TURNSTILE_SECRET) {
    const verify = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          secret: process.env.TURNSTILE_SECRET,
          response: body["cf-turnstile-response"],
          remoteip: req.headers["x-forwarded-for"],
        }),
      }
    ).then((r) => r.json());
    if (!verify.success) return res.status(403).send("captcha failed");
  }

  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.FROM_EMAIL,
      to: [process.env.TO_EMAIL],
      reply_to: email,
      subject: `Portfolio contact — ${name}`,
      text: `From: ${name} <${email}>\n\n${message}`,
    }),
  });

  if (!sent.ok) return res.status(502).send("send failed");
  return res.status(200).send("ok");
}
