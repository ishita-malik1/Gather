import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { AppFrame } from "@/components/app-frame";
import { supabase } from "@/integrations/supabase/client";
import { DAYS, TIME_BLOCKS, type DayKey } from "@/lib/gather";
import { getCurrentGroupAndRound, slotPercentages, tryAdvanceFromAvailability } from "@/lib/round-logic";
import { generateEventIdeas } from "@/lib/events.functions";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/group/availability")({
  head: () => ({
    meta: [
      { title: "When are you free? — Gather" },
      { name: "description", content: "Tap your free time slots and reveal the group's best overlap." },
    ],
  }),
  component: AvailabilityPage,
});

function AvailabilityPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [ctx, setCtx] = useState<Awaited<ReturnType<typeof getCurrentGroupAndRound>>>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [submissions, setSubmissions] = useState<{ user_id: string; available_slots: { day: DayKey; block: number }[] }[]>([]);
  const [revealing, setRevealing] = useState(false);
  const [generatingIdeas, setGeneratingIdeas] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) { navigate({ to: "/login" }); return; }
    (async () => {
      const c = await getCurrentGroupAndRound(user.id);
      if (!c?.round) { navigate({ to: "/" }); return; }
      if (c.memberIds.length < 3) {
        toast.error("You need at least 3 members in the group first");
        navigate({ to: "/" });
        return;
      }
      setCtx(c);
      const { data: subs } = await supabase
        .from("availability_submissions")
        .select("user_id, available_slots")
        .eq("round_id", c.round.id);
      setSubmissions(subs as any ?? []);
      const mine = (subs ?? []).find((s: any) => s.user_id === user.id);
      if (mine) {
        setSubmitted(true);
        setSelected(new Set(((mine as any).available_slots ?? []).map((s: any) => `${s.day}-${s.block}`)));
      }
    })();
  }, [loading, user, navigate]);

  // realtime: track submissions
  useEffect(() => {
    if (!ctx?.round) return;
    const ch = supabase.channel(`avail-${ctx.round.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "availability_submissions", filter: `round_id=eq.${ctx.round.id}` }, async () => {
        const { data } = await supabase.from("availability_submissions").select("user_id, available_slots").eq("round_id", ctx.round!.id);
        setSubmissions(data as any ?? []);
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [ctx?.round?.id]);

  const toggle = (day: DayKey, block: number) => {
    if (submitted) return;
    const k = `${day}-${block}`;
    const next = new Set(selected);
    if (next.has(k)) next.delete(k); else next.add(k);
    setSelected(next);
  };

  const overlap = useMemo(() => {
    if (!ctx) return new Map<string, number>();
    return slotPercentages(submissions, ctx.memberIds.length);
  }, [submissions, ctx]);

  const handleSubmit = async () => {
    if (!ctx?.round || !user) return;
    setRevealing(true);
    const slots = Array.from(selected).map((k) => {
      const [day, blockStr] = k.split("-");
      return { day: day as DayKey, block: Number(blockStr) };
    });
    const { error } = await supabase.from("availability_submissions").insert({
      round_id: ctx.round.id,
      group_id: ctx.group.id,
      user_id: user.id,
      available_slots: slots as any,
    });
    if (error) { toast.error(error.message); setRevealing(false); return; }
    setSubmitted(true);
    // refresh submissions
    const { data: subs } = await supabase
      .from("availability_submissions")
      .select("user_id, available_slots")
      .eq("round_id", ctx.round.id);
    setSubmissions(subs as any ?? []);
    // check quorum
    await tryAdvanceFromAvailability(ctx.round.id, ctx.group.id, ctx.round.round_number, ctx.memberIds.length);
    setRevealing(false);
  };

  const handleFindIdeas = async () => {
    if (!ctx?.round) return;
    setGeneratingIdeas(true);
    try {
      await generateEventIdeas({ data: { roundId: ctx.round.id, groupId: ctx.group.id } });
      navigate({ to: "/group/vote" });
    } catch (e: any) {
      toast.error("Couldn't generate ideas");
      setGeneratingIdeas(false);
    }
  };

  if (!ctx) return <AppFrame><div className="p-8 text-center text-muted-foreground">Loading…</div></AppFrame>;

  const pctSubmitted = ctx.memberIds.length > 0 ? submissions.length / ctx.memberIds.length : 0;
  const quorumMet = ctx.round!.status !== "availability" || pctSubmitted >= (ctx.round!.round_number <= 2 ? 0.6 : 0.75);
  const bestSlotEntry = (() => {
    let best: { key: string; pct: number } | null = null;
    for (const [k, p] of overlap) if (!best || p > best.pct) best = { key: k, pct: p };
    return best;
  })();

  const revealMessage = bestSlotEntry
    ? bestSlotEntry.pct >= 0.6
      ? `${friendlyDay(bestSlotEntry.key)} works for most of you ✨`
      : "It's a tight month — we found the best possible slot"
    : "";

  return (
    <AppFrame>
      <div className="px-6 pt-10 pb-32">
        <button onClick={() => navigate({ to: "/" })} className="text-sm text-muted-foreground inline-flex items-center gap-1 mb-4">
          <ArrowLeft className="w-4 h-4" /> back
        </button>

        <h1 className="text-3xl font-display font-black leading-tight">
          {submitted ? "Group overlap" : "When are you free?"}
        </h1>
        <p className="mt-2 text-muted-foreground">
          {submitted
            ? quorumMet
              ? revealMessage
              : "Waiting for more friends to chime in…"
            : "Tap any 2-hour block you're open. Yellow = picked."}
        </p>

        <div className="mt-6 rounded-3xl bg-card border p-3" style={{ boxShadow: "var(--shadow-card)" }}>
          <div className="flex">
            {/* Sticky day column */}
            <div className="flex flex-col pt-10 pr-2 sticky left-0 bg-card z-10">
              {DAYS.map((d) => (
                <div key={d} className="h-12 flex items-center text-xs font-semibold text-muted-foreground">
                  {d}
                </div>
              ))}
            </div>
            {/* Scrollable time grid */}
            <div className="overflow-x-auto no-scrollbar flex-1">
              <div className="inline-block">
                <div className="flex">
                  {TIME_BLOCKS.map((b) => (
                    <div key={b.index} className="w-12 text-[10px] text-muted-foreground text-center h-10 flex items-center justify-center">
                      {b.label}
                    </div>
                  ))}
                </div>
                {DAYS.map((d) => (
                  <div key={d} className="flex">
                    {TIME_BLOCKS.map((b) => {
                      const k = `${d}-${b.index}`;
                      const isSel = selected.has(k);
                      const pct = overlap.get(k) ?? 0;
                      let cellClass = "bg-secondary";
                      if (submitted) {
                        if (pct >= 0.75) cellClass = "bg-[var(--success)]";
                        else if (pct >= 0.6) cellClass = "bg-[var(--yellow-soft)]";
                        else if (pct > 0) cellClass = "bg-secondary";
                      } else if (isSel) {
                        cellClass = "bg-primary";
                      }
                      return (
                        <button
                          key={k}
                          onClick={() => toggle(d, b.index)}
                          disabled={submitted}
                          className={`w-12 h-12 m-0.5 rounded-lg transition-all ${cellClass} ${isSel && !submitted ? "ring-2 ring-foreground/20" : ""}`}
                          aria-label={`${d} ${b.label}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {!submitted && (
          <>
            <p className="text-center mt-4 text-sm text-muted-foreground">{selected.size} slot{selected.size === 1 ? "" : "s"} selected</p>
            <button
              onClick={handleSubmit}
              disabled={selected.size < 3 || revealing}
              className="mt-4 w-full rounded-2xl bg-primary text-primary-foreground py-4 font-semibold disabled:opacity-40 transition-transform active:scale-[0.98]"
              style={{ boxShadow: "var(--shadow-card)" }}
            >
              {revealing ? "Saving…" : "Reveal group overlap"}
            </button>
            {selected.size < 3 && <p className="text-xs text-center text-muted-foreground mt-2">Pick at least 3 to reveal overlap</p>}
          </>
        )}

        {submitted && (
          <div className="mt-6 space-y-4">
            <div className="flex justify-center gap-2">
              {ctx.memberIds.map((uid) => {
                const done = submissions.some((s) => s.user_id === uid);
                return <div key={uid} className={`w-3 h-3 rounded-full ${done ? "bg-primary" : "bg-muted"}`} />;
              })}
            </div>
            {!quorumMet ? (
              <p className="text-sm text-center text-muted-foreground">Still waiting on a few people…</p>
            ) : (
              <button
                onClick={handleFindIdeas}
                disabled={generatingIdeas}
                className="w-full rounded-2xl bg-primary text-primary-foreground py-4 font-semibold transition-transform active:scale-[0.98]"
                style={{ boxShadow: "var(--shadow-card)" }}
              >
                {generatingIdeas ? "Finding ideas…" : "Find us something to do →"}
              </button>
            )}
          </div>
        )}
      </div>
    </AppFrame>
  );
}

function friendlyDay(key: string) {
  const [day, blockStr] = key.split("-");
  const block = Number(blockStr);
  const hour = block * 2;
  const bucket = hour >= 6 && hour < 12 ? "morning"
    : hour >= 12 && hour < 17 ? "afternoon"
    : hour >= 17 && hour < 22 ? "evening" : "late night";
  const dayFull: Record<string, string> = {
    Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday",
    Fri: "Friday", Sat: "Saturday", Sun: "Sunday",
  };
  return `${dayFull[day] ?? day} ${bucket}`;
}
