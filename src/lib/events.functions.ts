import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { FALLBACK_EVENTS, type EventIdea } from "./gather";

const EventSchema = z.object({
  name: z.string(),
  emoji: z.string(),
  area: z.string(),
  vibe_tags: z.array(z.string()).length(2),
  description: z.string(),
  venue: z.string(),
  address: z.string(),
  price_per_person: z.string(),
  tip: z.string().optional(),
});

const ResponseSchema = z.object({ events: z.array(EventSchema).length(5) });

export const generateEventIdeas = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roundId: string; groupId: string }) =>
    z.object({ roundId: z.string().uuid(), groupId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ events: EventIdea[]; fallback: boolean }> => {
    const { supabase } = context;

    // If ideas already generated, return them
    const { data: round } = await supabase
      .from("rounds")
      .select("event_ideas, confirmed_slot")
      .eq("id", data.roundId)
      .single();

    if (round?.event_ideas && Array.isArray(round.event_ideas) && round.event_ideas.length === 5) {
      return { events: round.event_ideas as unknown as EventIdea[], fallback: false };
    }

    const { data: members } = await supabase
      .from("group_members")
      .select("user_id")
      .eq("group_id", data.groupId);
    const memberIds = (members ?? []).map((m) => m.user_id);

    const { data: prefs } = await supabase
      .from("preferences")
      .select("location, budget_max, dietary, interests, travel_radius")
      .in("user_id", memberIds);

    const locations = Array.from(new Set((prefs ?? []).map((p) => p.location).filter(Boolean)));
    const radiusOrder = { walkable: 0, nearby: 1, city: 2 } as const;
    const mostRestrictive = (prefs ?? []).reduce<keyof typeof radiusOrder>((min, p) => {
      const r = (p.travel_radius ?? "nearby") as keyof typeof radiusOrder;
      return radiusOrder[r] < radiusOrder[min] ? r : min;
    }, "city");
    const radiusDesc = mostRestrictive === "walkable" ? "within 1 mile of the central area"
      : mostRestrictive === "nearby" ? "within 5 miles of the central area"
      : "anywhere in the city near the central area";
    const minBudget = Math.min(...((prefs ?? []).map((p) => p.budget_max ?? 60)));
    const dietary = Array.from(new Set((prefs ?? []).map((p) => p.dietary).filter(Boolean))).join(", ") || "no restrictions";
    const interests = Array.from(new Set((prefs ?? []).flatMap((p) => p.interests ?? []))).join(", ") || "anything fun";
    const slot = round?.confirmed_slot ?? "weekend afternoon";

    const fallback = (): { events: EventIdea[]; fallback: boolean } => ({ events: FALLBACK_EVENTS, fallback: true });

    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) return fallback();

    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "openai/gpt-5-mini",
          messages: [
            {
              role: "system",
              content:
                "You are a local experience curator who knows real venues, neighborhoods, and businesses. Generate exactly 5 unique group hangout ideas at real public venues. NEVER suggest hosting at someone's home, apartment, or 'someone's place' — every idea must take place at a real bookable/visitable business, park, or public space. Return ONLY valid JSON matching the schema, no markdown, no backticks.",
            },
            {
              role: "user",
              content: `Generate 5 specific, detailed hangout ideas for a group of friends.
Member locations: ${locations.join("; ") || "unspecified — pick a central neighborhood"}
Pick a sensible central meeting area from those locations.
Max travel distance: ${radiusDesc}
Time: ${slot}
Budget per person: up to $${minBudget}
Dietary needs: ${dietary}
Interests: ${interests}

Requirements for EVERY idea:
- Must be a real, named public venue (restaurant, bar, park, museum, class studio, activity space, etc.). NO house parties, NO "host at someone's place", NO generic "your apartment".
- Include the specific venue name and a real street address in that neighborhood.
- Description must be 2-3 sentences (30-50 words) explaining what they'll actually do there — be concrete about food/drinks/activities, not vague.
- Include a price_per_person estimate as a string (e.g. "$20-$35 with one drink").
- Include a short tip (one sentence) — booking advice, what to bring, best time to arrive, etc.

Only suggest venues that realistically exist within the stated travel distance from the central area. Return JSON: { "events": [{ name, emoji, area, venue, address, price_per_person, vibe_tags (array of exactly 2 strings, each with a leading emoji), description, tip }] }`,
            },
          ],
          response_format: { type: "json_object" },
        }),
      });

      if (!res.ok) {
        console.error("AI gateway error:", res.status, await res.text().catch(() => ""));
        return fallback();
      }
      const json = await res.json();
      const content = json.choices?.[0]?.message?.content;
      if (!content) return fallback();
      const parsed = ResponseSchema.safeParse(JSON.parse(content));
      if (!parsed.success) {
        console.error("AI response shape mismatch:", parsed.error);
        return fallback();
      }

      // persist on round
      await supabase
        .from("rounds")
        .update({ event_ideas: parsed.data.events as never })
        .eq("id", data.roundId);

      return { events: parsed.data.events, fallback: false };
    } catch (err) {
      console.error("AI call failed:", err);
      return fallback();
    }
  });
