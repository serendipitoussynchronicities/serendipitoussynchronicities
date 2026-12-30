# Serendipitous Synchronicities

Susan Parker's website. Plain HTML, CSS and JS plus one serverless function (`api/form.js`) that sends form messages and the Daisy Reflection email sequence through Resend.

## Environment variables (Vercel > Settings > Environment Variables)

| Name | Value |
|---|---|
| `RESEND_API_KEY` | from Resend, `re_...` |
| `FROM_EMAIL` | `Susan Parker <susan@her-domain.com>` once the domain is verified in Resend. Until then `onboarding@resend.dev` |
| `NOTIFY_EMAIL` | where contact messages and signup alerts go |
| `SITE_URL` | the live address, no trailing slash |
| `MAILING_ADDRESS` | Susan's mailing address (email footer) |
| `YOUTUBE_URL` | optional |

## Welcome emails

Edit `api/_emails.js`. Day 0 guide, day 2 Daisy, day 7 "What your body remembers", day 10 reading invite.
