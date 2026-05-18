# Gather — Product Thinking Document

---

## The Problem

People in their late 20s and early 30s stop meeting their friends regularly. Not because they stopped caring, but because coordinating a group hangout is genuinely hard work. Someone has to take the lead, chase everyone for availability, pick a place, and send a calendar invite. That person is doing unpaid labor for the group. Over time, nobody wants to be that person. So nothing gets planned. And the group drifts apart.

The problem is coordination friction, not lack of enthusiasm.

---

## Who This Is For

A woman in her late 20s to mid 30s. She lives in a city. Her close friends are spread across different parts of the city and are in different stages of life — some have partners, some have demanding jobs, some have both. They all want to meet. Nobody has the bandwidth to organize it.

She is not burnt out on her friends. She is burnt out on the logistics of seeing them.

---

## What Existing Tools Get Wrong

**Group chats** put the organizing burden on whoever sends the first message. That person has to follow up, collect responses, and make a decision. It is exhausting.

**When2Meet and Doodle** solve one part of the problem (finding a time) but stop there. Someone still has to pick the event, book something, and follow up.

**No tool closes the full loop** from "we should hang out" to "it is on everyone's calendar."

---

## The Core Insight

The product should remove the role of the organizer entirely. Nobody leads. Nobody follows up. The app runs the process automatically and only surfaces a decision when the group needs to make one.

---

## How Gather Works

The flow has two rounds per meetup cycle.

**Round 1 — Time**

Members input their availability on a grid (days vs time of day). The grid is simple: tap to mark free slots. Once submitted, the app reveals the group overlap, scratch card style. You only see the result after you submit your own availability. This is the core engagement mechanic — the reveal gives you a reason to fill it in.

The app finds the slot where the most members are free and locks it in for Round 2.

**Round 2 — Event**

The app uses AI to generate 5 event suggestions based on the group's preferences (location, budget, dietary needs, interests). Members swipe right on ideas they like, left on ones they don't.

The most liked event wins. A calendar block goes out to everyone.

No one organized anything. No one followed up. It just happened.

---

## Key Design Decisions

**Why two separate rounds?**

Combining time and event selection into one step creates a logic problem. If someone swipes left on every card, you don't know if they are unavailable or just don't like the ideas. Separating the rounds gives you a clean signal for each.

**Why a swipe mechanic?**

It makes participation feel low effort and a little fun. Inspired by dating apps. Filling in a form feels like homework. Swiping feels like a game.

**Why the reveal mechanic?**

It gates the result behind your own submission. You have to fill in your availability to see the group overlap. This is borrowed from how some dating apps hide your matches until you fill in your profile. It creates a reason to act.

**Why 75% quorum?**

If the threshold is too low (say 50%), the meetup gets confirmed even when half the group is missing. It stops feeling like a group hangout. 75% keeps it meaningful. If the group cannot hit 75%, a new round generates with fresh dates.

**Why lower the threshold to 60% for the first two rounds?**

New groups have no shared history. There is no FOMO yet to drive engagement. Lowering the threshold for early rounds means the group gets at least one successful meetup before the full mechanic kicks in. Once they have a shared memory, the social pressure to participate becomes real.

**Why auto-trigger rounds?**

The group sets a frequency (monthly, quarterly) and the app starts each round automatically. Nobody has to remember to kick it off. This is central to removing the organizer role entirely.

---

## The FOMO Loop

The app shows you how many members have already submitted before you do. "3 of 5 friends have filled in their availability." This creates social pressure without requiring anyone to nag anyone else. If you miss two or three hangouts while the rest of the group meets, you re-engage on your own.

The FOMO loop is not a built feature. It is a byproduct of the product working correctly.

---

## Admin Function

Someone has to create the group. That person is the admin. The admin role is minimal by design — it should never become the "mom of the group" role in a different form.

Admin can:
1. Create the group and send invites
2. Set the initial meetup frequency
3. Remove inactive members
4. Dissolve the group

Admin cannot override votes, adjust quorum rules, or manually trigger rounds out of schedule. The app runs itself.

---

## What the App Does Not Do

**Book venues.** Checking real-time venue availability would require integrations with Yelp, Eventbrite, and others. The coordination problem is hard enough. The app suggests an activity type and area. The group figures out the specific spot.

**Track attendance.** Whether people actually showed up is outside the app's scope for now.

**Weight votes.** An early idea was to give disengaged members more voting power to incentivize participation. This was dropped. Rewarding disengagement with power is a perverse incentive and would create resentment among active members.

**Seed the first meetup manually.** Putting that burden on one person defeats the purpose.

---

## Risks

**Groups go cold before getting their first successful meetup.**
The lowered threshold for early rounds addresses this partially. But if 2 of 5 members never engage at all, no threshold helps. This is the hardest retention problem and does not have a clean solution at this stage.

**AI suggestions feel generic.**
If the event cards are not good, people swipe left on everything, quorum fails, and the round restarts. The quality of the AI prompt and the richness of preference data matters a lot. Monthly preference check-ins keep the data fresh.

**Notification fatigue.**
The FOMO mechanic relies on notifications landing at the right moment. If people turn off notifications or ignore them, the engagement loop breaks. There is no great mitigation here beyond making the notifications genuinely useful and not spammy.

---

## V1 Feature List

1. Group creation with invite
2. Monthly preference and availability check-in (gamified swipe format)
3. Availability input grid with reveal mechanic
4. AI-generated event suggestions with swipe
5. 75% quorum rule with round regeneration (60% for first two rounds)
6. FOMO notifications
7. Calendar block on confirmation
