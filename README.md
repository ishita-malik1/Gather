# Gather

Friends stop meeting up not because they stop caring, but because coordinating a group hangout is genuinely hard work. Someone has to take the lead, chase everyone for availability, pick a place, and send a calendar invite. Over time nobody wants to be that person. So nothing gets planned.

Gather removes the organizer entirely. The app runs an automated loop: collect availability, generate event ideas with AI, get the group to vote, and drop a calendar block on everyone's phone. Nobody leads. Nobody follows up. It just happens.

For the full product thinking behind this project, including problem framing, design decisions, trade-offs, and what was deliberately left out, see [product thinking](product-thinking.md)

### Link to the app - [link](https://gather-im.lovable.app)
---

## Who this is for

People in their late 20s and early 30s who have close friends in the same city but are in different stages of life. They all want to meet. Nobody has the bandwidth to organize it.

---

## How it works

**Round 1 — Availability**

Each member fills in a 7x12 grid (Mon-Sun, 2-hour blocks across 24 hours). After submitting, the app reveals the group overlap in a scratch-card style animation. You only see the result after you submit your own availability. The slot where the most members overlap is locked in for Round 2.

**Round 2 — Event voting**

The app uses AI to generate 5 event ideas based on the group's combined preferences (location, budget, dietary needs, interests, travel radius). Members swipe right on ideas they like. The most liked event wins. A calendar block goes out to everyone.

No one organized anything. No one followed up.

---

## Key product decisions

**Two separate rounds (time then event)**
Separating availability from event voting gives a clean signal. If someone skips all event cards, you know it's because they didn't like the ideas, not because they were unavailable. Combining the two rounds into one would make it impossible to tell the difference.

**The reveal mechanic**
You have to submit your availability to see the group overlap. This borrows from dating apps that hide matches until you complete your profile. It creates a reason to act without anyone nagging anyone else.

**FOMO over notifications**
The dashboard shows how many members have already submitted using vague language ("most of your crew is in 👀") and filled vs greyed avatars. Exact counts are never shown. The social pressure this creates is enough to drive re-engagement without spammy notifications.

**Percentage-based quorum, not headcounts**
Rounds 1 and 2 require 60% of members to submit before moving forward. Round 3 onward requires 75%. These thresholds exist to ensure the meetup feels like a real group hangout, not a partial one. The percentages are never shown to users.

**Minimal admin role**
Someone has to create the group, but the admin role is deliberately minimal. Admin can invite members, remove inactive ones, change frequency (via group vote), and delete the group. They cannot override votes, adjust quorum, or manually trigger rounds. The app runs itself.

**No venue booking**
The app confirms an activity type and area. The group figures out the specific venue. Trying to own real-time venue availability would require integrations that add complexity with no meaningful improvement to the core coordination problem.

---

## Stack

| Layer | Tech |
|---|---|
| Framework | TanStack Start v1 (React 19, Vite 7) |
| Styling | Tailwind CSS v4 + semantic tokens |
| UI | shadcn/ui + Fraunces (display) / DM Sans (body) |
| Backend | Lovable Cloud (Supabase under the hood) |
| Auth | Google OAuth via the Lovable broker |
| Server logic | createServerFn (TanStack server functions) |
| AI | Lovable AI Gateway (google/gemini-2.5-flash) |
| Realtime | Supabase Realtime channels |

---

## Design

- Mobile-first, max-width 430px, centered on desktop
- Bumble yellow (#FFD521) as the primary accent
- Off-white background, deep charcoal text
- Fraunces for headings, DM Sans for body
- Warm, playful, social. Not corporate.

---

## Database

8 tables, all RLS-protected:

- **profiles** — mirrors auth.users, auto-populated on signup
- **groups** — name, frequency, admin, round count
- **group_members** — join table
- **invites** — short alphanumeric codes
- **preferences** — per-user prefs including budget_max (integer from slider), travel_radius, dietary, interests, location
- **rounds** — state machine + event_ideas + winning_event (jsonb)
- **availability_submissions** — available_slots as jsonb array of {day, time_block} objects
- **event_votes** — liked boolean per event index per user per round

---

## Round state machine

```
availability → voting → confirmed
                      ↘ failed → new round (availability)
```

Quorum thresholds are checked server-side and never exposed in the UI. On failure, a new round is created automatically and members are notified in-app.

---

## Screens

| Route | Screen |
|---|---|
| /login | Google sign-in |
| /onboarding | First-time preferences (one-time, shown if preferences row is missing) |
| / | Group dashboard (create / join / active round status) |
| /group/availability | 7x12 availability grid with overlap reveal |
| /group/vote | Swipe stack of 5 AI-generated event cards |
| /group/confirmed | Winning event + .ics calendar export |

---

## Project structure

```
src/
  routes/
    __root.tsx
    index.tsx
    login.tsx
    onboarding.tsx
    group.availability.tsx
    group.vote.tsx
    group.confirmed.tsx
  lib/
    gather.ts
    round-logic.ts
    events.functions.ts
  hooks/use-auth.ts
  integrations/
    supabase/
    lovable/
  components/app-frame.tsx
supabase/
  migrations/
```

---

## Hard rules

1. Budget input is always a slider ($0 to $150, $5 steps). Never a dropdown.
2. Availability grid is always 7 rows (Mon-Sun) by 12 columns (2-hour blocks across 24 hours).
3. Exact member counts are never shown. Use percentages or vague language. Filled vs greyed avatars for visual progress only.
4. Admin cannot override group votes or manually trigger rounds.
5. No venue booking. The app confirms an activity type and area only.

---

## Local development

```bash
bun install
bun run dev
```

Lovable Cloud is wired automatically via the generated .env. No OpenAI key is needed. The Lovable AI Gateway handles model access via LOVABLE_API_KEY.

---

## What is not in v1

- Multi-group support
- Push notifications (in-app banners only)
- Venue booking or availability checks
- Attendance tracking
- Google Calendar API (replaced by .ics file download)
