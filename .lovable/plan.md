# Gather — Build Plan

A mobile-first (max-width 430px) group hangout coordinator. Warm Bumble-yellow accent, Fraunces headings, DM Sans body.

## Stack adjustments (important)

Your spec calls for Supabase + Supabase Edge Functions. On this template I'll use the equivalent Lovable Cloud setup, which runs on Supabase under the hood:

- **Auth**: Google sign-in via the Lovable broker (the supported path for Google on this stack). No email/password.
- **Database**: Postgres with RLS — exactly the schema you specified.
- **Realtime**: Realtime subscriptions for submission/vote progress (no exact counts surfaced).
- **AI calls**: `createServerFn` (TanStack server function) instead of a Supabase Edge Function. The OpenAI key stays server-side as a secret — never reaches the browser. Functionally identical to your edge-function requirement.

If you specifically want a Supabase Edge Function rather than a server function, say so and I'll switch.

## Hard rules baked into the build

1. **Budget input is a slider, always.** Range $0–$150, step $5. Live label updates as you drag ("$0–$20 — keeping it free", etc.). Stored as `budget_max` integer (the slider's current value in dollars). Never a dropdown, text input, or numeric field.
2. **Availability grid is 7 rows × 12 columns.** Rows: Mon–Sun. Columns: 12am–2am, 2am–4am, … 10pm–12am. Time axis scrolls horizontally on mobile; day labels stay pinned on the left. Cells are min 44×44px (comfortable tap target), generous gap, yellow fill when selected.
3. **No exact counts, ever.** All FOMO nudges and overlap reveals use percentages or vague phrasing — never headcounts.
   - Dashboard nudge: "Most of your crew has already submitted 👀" / "A few friends are still deciding"
   - Overlap reveal: "Saturday afternoon works for most of you ✨" / "It's a tight month — we found the best possible slot"
   - Submission progress: filled vs greyed avatars (visual only, no "3 of 5")
   - Internally we still compute percentages for quorum logic (60% rounds 1–2, 75% after) — just never display them as raw numbers.

## Database (migration)

Tables exactly as you specified: `profiles` (mirrors auth.users via trigger), `groups`, `group_members`, `invites`, `preferences`, `availability_submissions`, `event_votes`, `rounds`. RLS on all tables — members can read group data they belong to; only the admin can mutate group settings; users can only write their own preferences/submissions/votes.

## Screens (TanStack routes)

- `/login` — Google sign-in
- `/onboarding` — first-time preferences (slider for budget, chips for the rest)
- `/` — Group Dashboard (create / join / active round)
- `/group/availability` — 7×12 scrollable grid
- `/group/vote` — swipe stack of 5 AI cards
- `/group/confirmed` — winning event + "Add to Calendar" (.ics)

Admin sheet for invite/remove/delete/frequency-change lives on the dashboard.

## AI generation

Server function `generateEventIdeas(roundId)`:
1. Load all members' preferences (locations, budgets, dietary, interests, travel radius).
2. Pass all member locations to the model and let it pick a central neighborhood (avoids adding a geocoder in v1).
3. Use the most restrictive travel radius across the group.
4. Call OpenAI `gpt-4o-mini` with your exact prompt, `response_format: json_object`.
5. On failure, return the 5 fallback cards silently.
6. Persist the 5 ideas on the `rounds` row so all members swipe the same set.

## Round state machine

`availability → voting → confirmed | failed`
- Quorum thresholds (internal only, never shown): 60% rounds 1–2, 75% after.
- On availability quorum: compute best slot by % overlap, persist `confirmed_slot`, advance to `voting`, trigger AI generation.
- On vote quorum: pick event with most likes (ties → first), set `winning_event`, status `confirmed`.
- Failure → reset votes, new round (keep slot if availability already passed).

## Calendar export

Client-side `.ics` builder (no library) — title = "{group} — {event}", location = event area, start = next occurrence of confirmed day at slot time, duration 2h.

## Design tokens (src/styles.css)

- `--background: oklch(0.99 0.005 90)` (warm off-white)
- `--primary: oklch(0.87 0.17 95)` (#FFD521 Bumble yellow)
- `--primary-foreground: oklch(0.15 0 0)`
- `--foreground: oklch(0.18 0 0)` (charcoal)
- Soft shadow token, 16px radius, generous padding.
- Fonts via Google Fonts: Fraunces (headings), DM Sans (body).

## What I need from you

1. **OpenAI API key** — I'll request it via the secrets tool once you approve this plan (stored as `OPENAI_API_KEY`, server-only).
2. **Google OAuth** — auto-enabled via the Lovable broker when I wire sign-in. No action needed.

## Order of work

1. Schema migration + RLS + profile trigger.
2. Design tokens, fonts, 430px app shell.
3. Google auth + onboarding (with slider) + dashboard.
4. Availability grid (7×12 scroll) + overlap logic + realtime (vague progress only).
5. AI server fn + swipe voting screen.
6. Confirmation + .ics export.
7. Admin controls + FOMO nudges (percentage/vague copy only).
