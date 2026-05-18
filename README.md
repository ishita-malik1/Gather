# Gather

A mobile-first group hangout coordinator. Friends join a crew, share availability, vote on AI-generated event ideas, and end up with a confirmed plan on the calendar — without anyone playing schedule cop.

Built on **Lovable Cloud** (Postgres + Auth + Realtime), **TanStack Start** (React 19 + Vite), **Tailwind CSS v4**, and the **Lovable AI Gateway** (`google/gemini-2.5-flash` for event ideas).

---

## Features

- **Google sign-in only** (via the Lovable auth broker).
- **One-time onboarding** — location, dietary, interests, travel radius, and a **budget slider ($0–$150, $5 steps)** with live labels.
- **Group dashboard** with realtime member progress (no exact counts — only vague "most of your crew is in 👀" nudges).
- **7×12 availability grid** (Mon–Sun rows, 2-hour blocks across 24h, horizontal scroll on mobile, 48px tap targets).
- **AI event idea generation** — server-side function pulls all members' preferences, computes a central area, and asks the model for 5 ideas that fit the most restrictive budget + travel radius.
- **Swipe voting** on the 5 cards.
- **Round state machine**: `availability → voting → confirmed | failed`, with quorum thresholds (60% rounds 1–2, 75% after) used internally but never shown.
- **.ics calendar export** on confirmation — no Google Calendar API needed.
- **Admin sheet** for invites, member removal, and group deletion.

---

## Stack

| Layer | Tech |
|---|---|
| Framework | TanStack Start v1 (React 19, Vite 7) |
| Styling | Tailwind CSS v4 + semantic tokens in `src/styles.css` |
| UI | shadcn/ui + Fraunces (display) / DM Sans (body) |
| Backend | Lovable Cloud (Supabase under the hood) |
| Auth | Google OAuth via the Lovable broker |
| Server logic | `createServerFn` (TanStack server functions) — **not** edge functions |
| AI | Lovable AI Gateway (`google/gemini-2.5-flash`) — no API key needed |
| Realtime | Supabase Realtime channels |

---

## Project structure

```
src/
  routes/
    __root.tsx            # shell + auth listener
    index.tsx             # dashboard (create / join / active round)
    login.tsx             # Google sign-in
    onboarding.tsx        # first-time prefs (budget slider, chips)
    group.availability.tsx # 7×12 scrollable grid
    group.vote.tsx        # swipe stack
    group.confirmed.tsx   # winning event + .ics
  lib/
    gather.ts             # invite codes, helpers
    round-logic.ts        # quorum + best-slot computation
    events.functions.ts   # AI generation (server fn)
  hooks/use-auth.ts       # session listener
  integrations/
    supabase/             # generated clients (do NOT edit)
    lovable/              # Lovable broker (Google OAuth)
  components/app-frame.tsx # 430px mobile-first shell
supabase/
  migrations/             # schema + RLS
```

---

## Database

8 tables, all RLS-protected:

- **profiles** — mirrors `auth.users`, auto-populated on signup.
- **groups** — name, frequency, admin, round count.
- **group_members** — join table.
- **invites** — short alphanumeric codes.
- **preferences** — per-user prefs (`budget_max` is an int from the slider).
- **rounds** — state machine + `event_ideas` + `winning_event` (jsonb).
- **availability_submissions** — `available_slots` jsonb.
- **event_votes** — likes per event index.

Two `SECURITY DEFINER` helper functions (`is_group_member`, `is_group_admin`) keep RLS policies free of recursion.

---

## RLS at a glance

- Users can only read/write **their own** preferences, availability, and votes.
- Members can read group data for groups they belong to.
- Admins (and only admins) can mutate group settings, invites, and members.
- The `groups` SELECT policy allows **either** members **or** the admin to view — this is required so the admin can read the row immediately after `INSERT ... RETURNING`.

---

## Local development

```bash
bun install
bun run dev
```

Lovable Cloud is wired automatically via the generated `.env`. The OpenAI key is **not** needed — Lovable AI Gateway handles model access via `LOVABLE_API_KEY`.

---

## Hard rules baked in

1. **Budget input is always a slider** ($0–$150, step $5). Never a dropdown.
2. **Availability grid is always 7×12** (Mon–Sun × 2-hour blocks).
3. **Never show exact member counts.** Use percentages or vague language ("most of your crew", "a few friends"). Filled vs greyed avatars for visual progress only.

---

## Troubleshooting

**"new row violates row-level security policy for table 'groups'"**
The `groups` SELECT policy must allow the admin to view their own row (not just members), because `.insert().select()` triggers a SELECT check on the returned row. Already handled in the latest migration.

**Sign-in fails with "Unsupported provider"**
Google must be enabled in Supabase Auth providers. Lovable enables this automatically when the broker is wired.
