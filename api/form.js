// One function handles every form on the site.
//   - "list" and "blog-list" forms: add the person to the welcome sequence.
//   - everything else (contact, reading, visit, talk): email Susan the message.
//
// Environment variables (set in Vercel, never in this file):
//   RESEND_API_KEY   re_...   (required)
//   FROM_EMAIL       "Susan Parker <susan@yourdomain.com>"  (until the domain is verified: onboarding@resend.dev)
//   NOTIFY_EMAIL     where messages go (Susan's inbox)
//   SITE_URL         https://www.serendipitoussynchronicities.com  (no trailing slash)
//   MAILING_ADDRESS  Susan's mailing address for the email footer
//   YOUTUBE_URL      optional, defaults to her channel

import { EMAILS, esc } from './_emails.js';

const RESEND = 'https://api.resend.com/emails';
const LIST_FORMS = new Set(['list', 'blog-list']);

async function send(payload) {
  const r = await fetch(RESEND, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
  return r.json();
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

  // Bots fill the hidden field. Pretend it worked.
  if (body.hp) return res.status(200).json({ ok: true });

  const form = String(body.form || '').slice(0, 40);
  const fields = (Array.isArray(body.fields) ? body.fields : []).slice(0, 12).map((f) => ({
    label: String(f.label || '').slice(0, 80),
    type: String(f.type || ''),
    value: String(f.value || '').slice(0, 4000),
  }));
  if (!form || !fields.length) return res.status(400).json({ error: 'Missing form' });
  if (!process.env.RESEND_API_KEY) return res.status(500).json({ error: 'Email is not set up yet' });

  const from = process.env.FROM_EMAIL || 'onboarding@resend.dev';
  const notify = process.env.NOTIFY_EMAIL;
  const site = (process.env.SITE_URL || `https://${req.headers.host}`).replace(/\/$/, '');
  const address = process.env.MAILING_ADDRESS || '';
  const youtube = process.env.YOUTUBE_URL || 'https://www.youtube.com/@SerendipitousSynchronicities';

  try {
    if (LIST_FORMS.has(form)) {
      const emailField = fields.find((f) => f.type === 'email');
      const nameField = fields.find((f) => /name/i.test(f.label) && f.type !== 'email');
      const email = emailField && emailField.value.trim();
      if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Valid email needed' });
      const first = ((nameField && nameField.value.trim()) || '').split(/\s+/)[0];

      // Schedule the whole sequence now. Resend sends each one at its time.
      const now = Date.now();
      for (const e of EMAILS) {
        const payload = {
          from,
          to: [email],
          reply_to: notify || undefined,
          headers: notify ? { 'List-Unsubscribe': `<mailto:${notify}?subject=unsubscribe>` } : undefined,
          subject: e.subject,
          html: e.html({ first, site, address, youtube }),
        };
        if (e.delayDays > 0) payload.scheduled_at = new Date(now + e.delayDays * 86400000).toISOString();
        await send(payload);
      }
      if (notify) {
        await send({ from, to: [notify], subject: 'New email list signup', html: `<p>${esc(first || 'Someone')} (${esc(email)}) asked for The Daisy Reflection and is on the welcome sequence.</p>` });
      }
      return res.status(200).json({ ok: true });
    }

    // Contact-style form: email it to Susan.
    if (!notify) return res.status(500).json({ error: 'No notify address' });
    const emailField = fields.find((f) => f.type === 'email');
    const rows = fields.map((f) => `<p><b>${esc(f.label)}</b><br>${esc(f.value).replace(/\n/g, '<br>')}</p>`).join('');
    await send({
      from,
      to: [notify],
      reply_to: emailField && emailField.value ? emailField.value : undefined,
      subject: `New message from your website (${form})`,
      html: `<p>Sent from the "${esc(form)}" form on ${esc(String(body.page || '/'))}.</p>${rows}`,
    });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Could not send' });
  }
};
