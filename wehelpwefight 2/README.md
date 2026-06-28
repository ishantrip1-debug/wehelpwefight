# We help. We fight. We win.

*Created by Ishan. Free for everyone — no premium tier.*

A daily symptom & vitals journal covering breast & ovarian health
awareness, migraine/headache patterns, diabetes warning signs, and blood
pressure. Users log how they're feeling each day (and optionally a blood
pressure or blood glucose reading); the app checks those logs against
well-established public "when to see a doctor" guidance — American Cancer
Society / NHS / WHO for cancer warning signs, general neurology guidance
for migraine red flags, ADA / WHO for diabetes, and AHA for blood
pressure — and flags patterns worth a medical visit. It also produces a
printable summary to bring to a doctor's appointment, and a Resources page
with region-specific helplines (India, US, UK, Canada, Australia, plus a
general pointer for everywhere else).

**This app is not a diagnostic tool.** It does not detect cancer, diabetes,
or any other condition, assign a risk percentage, or replace clinical
screening or testing. See the in-app disclaimers and the Resources page for
more on what it does and doesn't do, and why.

## Why it's built this way

This was originally requested as an app that could detect cancer with
~98% accuracy from daily symptom logs. That claim isn't something any
software — AI or otherwise — can responsibly make: cancer diagnosis
requires clinical exams, imaging, and often biopsy, not a symptom
checklist. A tool that implied otherwise could cause real harm (false
reassurance that delays care, or false alarm that causes panic), and would
functionally be an unregulated medical device. So instead this app focuses
on the part that's genuinely useful and safe: helping people notice and
document symptom patterns, understand which patterns are worth a doctor's
visit per public health guidance, and go into that visit prepared — instead
of self-diagnosing or self-medicating.

If you want to extend this towards an actual clinical-grade screening
tool, that requires partnering with medical professionals, validated
datasets, and (in most countries) regulatory clearance (e.g. FDA in the
US) before it can make any diagnostic claim — that's a different, much
larger project than a web app.

## Running it

This app has **zero npm dependencies** — it's plain Node.js (built-in
modules only) plus plain HTML/CSS/JS on the frontend. You just need
Node.js 18+ installed.

```bash
node server.js
```

Then open http://localhost:3000 in your browser. Set a different port with
`PORT=4000 node server.js` if 3000 is taken.

Data is stored in simple JSON files under `data/` (created automatically on
first run). That's fine for personal use or a small group; if you want this
to scale to many users, swap `lib/db.js` for a real database (Postgres,
SQLite, etc.) — the rest of the app talks to it through a small set of
functions (`insert`, `find`, `findOne`, `update`) so the swap is contained
to that one file.

## Project structure

- `server.js` — HTTP server, routing, and API endpoints
- `lib/db.js` — tiny JSON-file data layer
- `lib/auth.js` — password hashing (PBKDF2) + session cookies
- `lib/rules.js` — the symptom catalog (breast, ovarian, migraine,
  diabetes, blood pressure, general) and the rule-based pattern checker
  (this is the file to edit if you want to adjust which symptoms are
  tracked or how patterns are flagged — every rule has a comment
  explaining its medical basis)
- `lib/vitals.js` — classifies numeric blood pressure and blood glucose
  readings against standard AHA / ADA reference ranges
- `public/` — the frontend: `index.html` (login/signup), `dashboard.html`
  (daily symptom log + BP/glucose readings + history), `summary.html`
  (printable doctor summary including vitals), `resources.html`
  (education, disclaimers, and helplines by country)

## Deploying so others can use it (free, permanent link)

Since it's just Node with no build step, it runs on almost any host that
supports Node. Here's a fully free path using Render (hosting) + Upstash
(a small free Redis database, needed because Render's free tier wipes its
local disk on every restart):

1. **Put the code on GitHub.** Create a free GitHub account if you don't
   have one, create a new repository, and upload this folder's contents
   (GitHub's web UI lets you drag-and-drop files in — no command line
   needed).
2. **Create a free Upstash Redis database** at [upstash.com](https://upstash.com).
   After creating it, copy the **REST URL** and **REST Token** shown on its
   dashboard — you'll paste these into Render in the next step.
3. **Create a free Render account** at [render.com](https://render.com) and
   connect it to your GitHub. Choose **New + → Web Service**, pick the repo
   you just created, and use these settings:
   - Build command: leave blank (no dependencies to install)
   - Start command: `node server.js`
   - Instance type: **Free**
4. Under the service's **Environment** tab, add two environment variables:
   `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, using the values
   from step 2.
5. Deploy. Render gives you a permanent URL like
   `https://your-app-name.onrender.com` — that's the link to share with
   friends and family.

**Two free-tier quirks worth knowing:** a free Render service "spins down"
after 15 minutes with no visitors and takes about a minute to wake back up
on the next visit (you'll just see a brief loading delay, nothing breaks).
And the app automatically falls back to local JSON files (no setup needed)
whenever the Upstash environment variables aren't set — which is exactly
what happens when you run it on your own machine, so local development is
unaffected by any of this.

**HTTPS** is handled automatically by Render, so health data is encrypted
in transit without any extra setup.

## Safety reminder

Please keep the disclaimers intact wherever you extend this app. The
value of a tool like this comes from steering people toward real medical
care quickly and confidently — not from sounding more certain than it can
honestly be.
