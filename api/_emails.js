// The four welcome emails (day 0, 2, 7, 10) for The Daisy Reflection.
// Colors come from Susan's logo. Fonts are email-safe (Georgia and Arial) because
// web fonts do not load in most inboxes.

const PURPLE = '#6A0DAD';
const DEEP = '#4A0B78';
const CREAM = '#FDF1E2';
const MINT = '#BCE3E8';
const ORANGE = '#F28C38';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function shell({ site, address, preheader, body }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Susan Parker</title></head>
<body style="margin:0;padding:0;background:#EFE9F5;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#EFE9F5;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EFE9F5;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${CREAM};border-radius:6px;overflow:hidden;">
<tr><td style="padding:24px 36px 18px;border-bottom:1px solid #e7d9ee;">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="padding-right:14px;"><img src="${site}/assets/logo-mark.png" width="52" height="52" alt="" style="display:block;border:0;"></td>
    <td style="font-family:Georgia,'Times New Roman',serif;font-weight:bold;font-size:19px;line-height:1.15;color:${PURPLE};">Serendipitous<br>Synchronicities</td>
  </tr></table>
</td></tr>
<tr><td style="padding:32px 38px 26px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.65;color:${DEEP};">
${body}
</td></tr>
<tr><td style="background:${PURPLE};padding:22px 38px 24px;font-family:Arial,Helvetica,sans-serif;font-size:12.5px;line-height:1.6;color:#ffffff;">
  <div style="font-family:Georgia,'Times New Roman',serif;font-weight:bold;font-size:15px;margin-bottom:4px;">Susan Parker &middot; Serendipitous Synchronicities, Ltd.</div>
  You're getting this because you asked for The Daisy Reflection.<br>
  ${address ? esc(address) + '<br>' : ''}
  To stop these emails, reply with the word unsubscribe. <a href="${site}/privacy" style="color:#ffffff;">Privacy Policy</a>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

const h1 = (t) => `<h1 style="margin:0 0 18px;font-family:Georgia,'Times New Roman',serif;font-weight:bold;font-size:30px;line-height:1.15;color:${PURPLE};">${t}</h1>`;
const p = (t, extra = '') => `<p style="margin:0 0 16px;${extra}">${t}</p>`;
const btn = (href, label) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 22px;"><tr><td style="background:${ORANGE};border:2px solid ${PURPLE};border-radius:99px;"><a href="${href}" style="display:inline-block;padding:14px 30px;font-family:Arial,Helvetica,sans-serif;font-weight:bold;font-size:16px;color:${DEEP};text-decoration:none;">${label}</a></td></tr></table>`;
const sign = (t) => `<p style="margin:22px 0 4px;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-weight:bold;font-size:19px;line-height:1.3;color:${PURPLE};">${t}</p>`;
const ps = (t) => `<p style="margin:22px 0 0;padding-top:16px;border-top:1px dashed #cdb3e0;font-size:15px;">${t}</p>`;
const box = (t) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;"><tr><td style="background:${MINT};border-radius:12px;padding:16px 20px;font-size:15px;color:${DEEP};">${t}</td></tr></table>`;
const link = (href, t) => `<a href="${href}" style="color:${PURPLE};font-weight:bold;text-decoration:underline;">${t}</a>`;
const pic = (src, alt) => `<img src="${src}" width="524" alt="${esc(alt)}" style="display:block;width:100%;max-width:524px;height:auto;border:2px solid ${PURPLE};border-radius:12px;margin:0 0 22px;">`;

// Each email: { delayDays, subject, preheader, html(ctx) }
// ctx = { first, site, address, youtube }
const hi = (first) => p(`Hi ${esc(first || 'there')},`);

const EMAILS = [
  {
    key: 'guide',
    delayDays: 0,
    subject: 'Your Daisy Reflection is here',
    preheader: 'Start with just one question tonight.',
    html: (c) =>
      shell({
        site: c.site, address: c.address, preheader: 'Start with just one question tonight.',
        body:
          `<div style="text-align:center;margin:0 0 20px;"><img src="${c.site}/assets/free-gift-cover.png" width="170" alt="Cover of The Daisy Reflection" style="border:2px solid ${PURPLE};border-radius:4px 10px 10px 4px;"></div>` +
          h1('Your Daisy Reflection is here.') + hi(c.first) +
          p("Thank you for asking for The Daisy Reflection. I'm so glad it found you.") +
          p('Here it is:') + btn(`${c.site}/assets/The-Daisy-Reflection.pdf`, 'Download your guide') +
          p("You don't need to do it all at once. Tonight, read the first question and write down whatever comes up. Don't edit it or make it sound wise. A messy answer is a true one.") +
          p('When you finish, hit reply and tell me one thing that surprised you. I read every response myself.') +
          sign('With love and a little synchronicity,<br>Susan') +
          ps(`<b>P.S.</b> I share short videos on YouTube too. ${link(c.youtube, 'Watch on YouTube')}`),
      }),
  },
  {
    key: 'daisy',
    delayDays: 2,
    subject: "The horse who couldn't be ridden",
    preheader: "By the world's measure, Daisy had no use at all.",
    html: (c) =>
      shell({
        site: c.site, address: c.address, preheader: "By the world's measure, Daisy had no use at all.",
        body:
          pic(`${c.site}/assets/photos/susan-and-daisy.jpg`, 'Susan with Daisy') +
          h1("The horse who couldn't be ridden.") + hi(c.first) +
          p("Daisy was born with cerebellar abiotrophy, a neurological condition. She could never be ridden. By the world's measure, a horse like that has no use at all.") +
          p("Daisy never had a job. She had a pasture, a herd and her own way of being. She taught me what twenty years in a lab never did: our worth isn't tied to how useful we are.") +
          p("In 2017 I founded Daisy Chain Sanctuary in her honor. Today you can spend time with the herd in Boulder. It's groundwork only, so there's no riding and no horse experience needed. All ages are welcome, babies included.") +
          p('Thirty minutes with a horse will change your life. Guests have given it 23 five-star reviews on Airbnb.') +
          btn(`${c.site}/experiences.html`, 'Come meet the herd') +
          p(`Also on ${link('https://www.airbnb.com/experiences/6319666', 'Airbnb')} and ${link('https://www.viator.com/tours/Boulder/Meet-Groom-and-Bond-with-Sanctuary-Horses-in-Boulder/d22773-5671202P1', 'Viator')}.`, 'font-size:14px;margin-top:-8px;') +
          box('Part of every horse session goes to Daisy Chain Sanctuary to care for the herd.') +
          sign('Susan') +
          ps("<b>P.S.</b> If you've filled in your Daisy Reflection, bring it along. The horses are good listeners."),
      }),
  },
  {
    key: 'body',
    delayDays: 7,
    subject: 'What your body remembers',
    preheader: 'Four small phrases for an old hurt.',
    html: (c) =>
      shell({
        site: c.site, address: c.address, preheader: 'Four small phrases for an old hurt.',
        body:
          h1('What your body remembers.') + hi(c.first) +
          p('A horse feels a change in the herd before anything has happened, and her whole body answers. Then the moment passes, she lowers her head and she goes back to grazing.') +
          p('We feel things in our bodies too, but we tend to carry them for years.') +
          p('So think of something small that got a reaction out of you this week, maybe a comment, a tone of voice or an email. Where did you feel it? Was it anger in your jaw, anxiety in your belly or fear in your chest?') +
          p('Put your hand there and ask, &ldquo;When have I felt this before?&rdquo; If an earlier moment comes, let it come. If nothing does, the feeling itself is enough to work with.') +
          p("Then offer that younger you the four phrases many people know from ho'oponopono, a Hawaiian practice of making things right:") +
          box(`<span style="font-family:Georgia,'Times New Roman',serif;font-weight:bold;font-size:18px;color:${PURPLE};">I'm sorry. Please forgive me. Thank you. I love you.</span>`) +
          p("You aren't saying that what happened was okay. You're letting the part of you that has been holding it finally rest.") +
          p("And this is how we learn to respond instead of react. The next time that comment or that tone of voice comes along, you may still feel it in your jaw or your belly, but now you know what it is, and there's room for a breath before you choose what to do with it.") +
          p('If something big comes up, stop there, feel your feet on the floor and reach out to someone you trust or a licensed professional. The tender places deserve company.') +
          p("I believe gratitude and forgiveness are the true beginnings of inner peace and happiness. If you'd like company with yours, hit reply and we'll find a time to talk about soul coaching.") +
          sign('With love and a little synchronicity,<br>Susan') +
          `<p style="margin:14px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;color:${PURPLE};">Calm the climate within. Change the world around you.</p>`,
      }),
  },
  {
    key: 'reading',
    delayDays: 10,
    subject: 'Want company with what came up?',
    preheader: "A reading isn't a prediction machine.",
    html: (c) =>
      shell({
        site: c.site, address: c.address, preheader: "A reading isn't a prediction machine.",
        body:
          `<div style="text-align:center;margin:0 0 22px;"><img src="${c.site}/assets/photos/susan-portrait.jpg" width="170" alt="Susan Parker" style="border:2px solid ${PURPLE};border-radius:90px 90px 10px 10px;"></div>` +
          h1('Want company with what came up?') + hi(c.first) +
          p('By now you may have sat with a few of the questions in The Daisy Reflection. Sometimes the answers are clear. Sometimes they just open more questions.') +
          p("That's where I can help. I was a scientist for almost twenty years, so I bring a practical, grounded approach to everything I do. A reading isn't a prediction machine. It's a space to hear your own questions more clearly, and sometimes to receive something unexpected.") +
          p(`You can book a tarot or natal chart reading, or a soul coaching session. Not sure which fits? ${link(`${c.site}/readings.html#choose`, 'The starting-point page')} will point you.`) +
          btn(`${c.site}/readings.html`, 'Book a reading') +
          box("<b>Will this be too woo-woo?</b> Maybe a little, and I'm okay with that. You don't have to believe anything for it to be useful.") +
          p(`If you aren't ready, I'd still love to have you around. ${link(c.youtube, 'Follow me on YouTube')}`) +
          sign('With love and a little synchronicity,<br>Susan'),
      }),
  },
];

export { EMAILS, shell, esc };
