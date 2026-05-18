import { supabase } from "@/integrations/supabase/client";
import type { DayKey } from "./gather";
import { quorumThreshold } from "./gather";

export async function getCurrentGroupAndRound(userId: string) {
  const { data: gm } = await supabase
    .from("group_members")
    .select("group_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!gm) return null;
  const { data: group } = await supabase.from("groups").select("*").eq("id", gm.group_id).single();
  const { data: rounds } = await supabase
    .from("rounds")
    .select("*")
    .eq("group_id", gm.group_id)
    .order("round_number", { ascending: false })
    .limit(1);
  const { data: members } = await supabase.from("group_members").select("user_id").eq("group_id", gm.group_id);
  return { group: group!, round: rounds?.[0] ?? null, memberIds: (members ?? []).map((m) => m.user_id) };
}

export type AvailabilitySlot = { day: DayKey; block: number };

/**
 * Given all submissions for a round, compute the slot with the highest overlap
 * (as a percentage of total members). Returns null if no slot has any picks.
 */
export function computeBestSlot(
  submissions: { user_id: string; available_slots: AvailabilitySlot[] }[],
  totalMembers: number,
) {
  const counts = new Map<string, { day: DayKey; block: number; n: number }>();
  for (const sub of submissions) {
    for (const s of sub.available_slots ?? []) {
      const k = `${s.day}-${s.block}`;
      const existing = counts.get(k);
      counts.set(k, { day: s.day, block: s.block, n: (existing?.n ?? 0) + 1 });
    }
  }
  if (counts.size === 0 || totalMembers === 0) return null;
  let best: { day: DayKey; block: number; pct: number } | null = null;
  for (const v of counts.values()) {
    const pct = v.n / totalMembers;
    if (!best || pct > best.pct) best = { day: v.day, block: v.block, pct };
  }
  return best;
}

export function slotPercentages(
  submissions: { user_id: string; available_slots: AvailabilitySlot[] }[],
  totalMembers: number,
): Map<string, number> {
  const map = new Map<string, number>();
  if (totalMembers === 0) return map;
  const counts = new Map<string, number>();
  for (const sub of submissions) {
    for (const s of sub.available_slots ?? []) {
      const k = `${s.day}-${s.block}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  for (const [k, n] of counts) map.set(k, n / totalMembers);
  return map;
}

/**
 * Check quorum and, if met, advance the round to voting + compute confirmed slot.
 * Returns true if advanced.
 */
export async function tryAdvanceFromAvailability(roundId: string, groupId: string, roundNumber: number, totalMembers: number) {
  const { data: subs } = await supabase
    .from("availability_submissions")
    .select("user_id, available_slots")
    .eq("round_id", roundId);
  const submissionCount = subs?.length ?? 0;
  const pct = totalMembers > 0 ? submissionCount / totalMembers : 0;
  const threshold = quorumThreshold(roundNumber);
  if (pct < threshold) return false;

  const best = computeBestSlot(subs as any, totalMembers);
  if (!best) return false;
  const slotLabel = formatSlotLabel(best.day, best.block);
  await supabase
    .from("rounds")
    .update({ status: "voting", confirmed_slot: slotLabel })
    .eq("id", roundId)
    .eq("status", "availability");
  return true;
}

export function formatSlotLabel(day: DayKey, block: number) {
  const hour = block * 2;
  const period = hour >= 12 ? "pm" : "am";
  const hr = hour % 12 === 0 ? 12 : hour % 12;
  const bucket = hour >= 6 && hour < 12 ? "morning"
    : hour >= 12 && hour < 17 ? "afternoon"
    : hour >= 17 && hour < 22 ? "evening" : "late night";
  return `${day} ${bucket} — ${hr}:00 ${period}`;
}

export function nextDateForDay(day: DayKey, hour: number): Date {
  const dayIdx = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(day);
  const now = new Date();
  const todayIdx = now.getDay();
  let add = (dayIdx - todayIdx + 7) % 7;
  if (add === 0 && now.getHours() >= hour) add = 7;
  const d = new Date(now);
  d.setDate(d.getDate() + add);
  d.setHours(hour, 0, 0, 0);
  return d;
}

export async function tryAdvanceFromVoting(roundId: string, totalMembers: number, roundNumber: number) {
  const { data: votes } = await supabase
    .from("event_votes")
    .select("user_id, event_index, liked")
    .eq("round_id", roundId);
  const voterIds = new Set((votes ?? []).map((v) => v.user_id));
  const pct = totalMembers > 0 ? voterIds.size / totalMembers : 0;
  const threshold = quorumThreshold(roundNumber);
  if (pct < threshold) return false;

  // Pick event with most likes
  const likeCount = new Map<number, number>();
  for (const v of votes ?? []) {
    if (v.liked) likeCount.set(v.event_index, (likeCount.get(v.event_index) ?? 0) + 1);
  }
  if (likeCount.size === 0) {
    await supabase.from("rounds").update({ status: "failed" }).eq("id", roundId).eq("status", "voting");
    return true;
  }
  let bestIdx = 0; let bestN = -1;
  for (const [idx, n] of likeCount) if (n > bestN) { bestIdx = idx; bestN = n; }

  const { data: round } = await supabase.from("rounds").select("event_ideas").eq("id", roundId).single();
  const ideas = (round?.event_ideas ?? []) as any[];
  const winner = ideas[bestIdx];
  if (!winner) return false;
  await supabase.from("rounds").update({ status: "confirmed", winning_event: winner }).eq("id", roundId).eq("status", "voting");
  return true;
}
