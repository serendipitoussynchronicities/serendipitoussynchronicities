# Susan's editor: setup and handover

Susan signs in at `/edit` with a code. She changes the words, pictures and buttons on her pages, writes blog posts, presses Publish, and can go back to an earlier version. She cannot change fonts, colors, layout or add pages.

## What is built

- **Pages:** her real page shows in a frame. She clicks text to type, clicks a picture to replace it (and describe it), clicks a button to change its words or link. Publish makes it live. Save draft keeps it for later. "Earlier versions" restores one of the last 20.
- **Blog:** write a post (title, topic, date, summary, optional photo, formatted text), Preview it exactly as it will look, Publish, take it off the site, or delete it. Posts live at `/blog/<web-address>` and appear on the Blog page automatically. Her first post is loaded by the seed step.
- **Safe by design:** the server cleans everything she sends (no scripts, only bold, italic, links, line breaks), accepts only the text slots each page really has, and only pictures uploaded through the editor or already on the site. If the editor service is down, visitors still see the site as built.
- **Not editable (on purpose):** the menu, the footer, forms, the email signup box, the Daisy Reflection email text.

## One-time setup (about 15 minutes)

1. **Supabase.** Reuse the project you use for Thomas's editor (every row is separated by site name, `susan`). In its SQL editor, run `supabase/001_site_editor.sql`. If that project already has the editor tables from Thomas's site, skip this step.
2. **Vercel environment variables** (Production and Preview) for the `serendipitoussynchronicities` project:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | the Supabase project URL |
   | `SUPABASE_SERVICE_KEY` | the service role key (never share it) |
   | `EDITOR_SESSION_SECRET` | any random text, 32+ characters |

   The form and email variables from `README.md` (`RESEND_API_KEY`, `FROM_EMAIL`, `NOTIFY_EMAIL`, `SITE_URL`, `MAILING_ADDRESS`) are separate and still needed.
3. **On your computer**, in this folder, create a file named `.env.local` with the same three lines (`SUPABASE_URL=...`). Then:

   ```powershell
   npm install
   npm run editor:seed
   npm run editor:set-code
   ```

   `editor:seed` loads her first blog post. `editor:set-code` prints her starter code once. Redeploy after adding the variables so the site picks them up.
4. **Test it yourself** at `https://<her site>/edit`: sign in, choose a password, change a headline, publish, check the page, restore the earlier version. Write a test post, publish it, delete it.
5. **Send Susan** the `/edit` address and the starter code by two different routes. On first sign-in she chooses her own password and the starter code stops working.

## Running it day to day

| Task | How |
|---|---|
| Forgotten password | `npm run editor:set-code` gives a new starter code; she chooses a new password |
| Turn editing off or on | `npm run editor:set-code -- --off` / `-- --on` |
| Undo a bad publish | Susan: "Earlier versions". |
| Wrong-code lockout | 5 wrong tries per visitor (30 per site) locks sign-in for 15 minutes |
| Pictures | Resized to 2000px, saved as WebP under 1.5 MB. A description is required. |

## If you change the site's code later

- Each editable item has a name in the page (`data-edit="home.h11"`). Published text is stored under that name. If you rewrite a page's structure, re-check it in `/edit`.
- To mark a new page or new text, run `node scripts/mark-editable.mjs` (it skips pages already marked) and add the page to `lib/config.js`. `lib/manifest.json` is the list the server checks every save against.
- `mksite` is no longer the source of truth. Edit the HTML in this folder.

## Known limits

- A first-time visitor can see the built-in text for a moment before her published text swaps in.
- She edits one page at a time; the menu and footer are fixed.
- Posts have one photo at the top. Pictures inside the text are not supported yet.
- The pages still carry `noindex` (kept from the preview). Remove it when she is ready to be found on Google.
- There is no email-to-subscribers on publish yet.

## Video outline for Susan (about 5 minutes)

1. Open `/edit`, sign in, choose your password. (30 sec)
2. Change a headline on the Home page, press Publish, refresh the live page. (60 sec)
3. Replace a picture and add its description. (60 sec)
4. Change a button's words and where it goes. (30 sec)
5. Earlier versions: go back to yesterday's. (30 sec)
6. Blog: write a post, add a photo, Preview, Publish, find it on the blog page. (90 sec)
7. Take a post off the site; what to do if you forget your password. (30 sec)

## Deploy log

- 2026-12-30: editor variables added in Vercel; redeployed by pushing this note.
