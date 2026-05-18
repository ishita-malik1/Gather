import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { AppFrame } from "@/components/app-frame";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentGroupAndRound, tryAdvanceFromVoting } from "@/lib/round-logic";
import { generateEventIdeas } from "@/lib/events.functions";
import type { EventIdea } from "@/lib/gather";
import { Heart, X, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/group/vote")({
  head: () => ({
    meta: [
      { title: "Vote on ideas — Gather" },
      { name: "description", content: "Swipe through five group hangout ideas. Heart what you're down for." },
    ],
  }),
  component: VotePage,
});

function VotePage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [ctx, setCtx] = useState<Awaited<ReturnType<typeof getCurrentGroupAndRound>>>(null);
  const [events, setEvents] = useState<EventIdea[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [loadingIdeas, setLoadingIdeas] = useState(true);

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
      if (c.round.status === "confirmed") { navigate({ to: "/group/confirmed" }); return; }
      try {
        const res = await generateEventIdeas({ data: { roundId: c.round.id, groupId: c.group.id } });
        setEvents(res.events);
      } catch {
        toast.error("Couldn't load ideas");
      } finally {
        setLoadingIdeas(false);
      }
      // resume from previously voted index
      const { data: votes } = await supabase
        .from("event_votes").select("event_index").eq("round_id", c.round.id).eq("user_id", user.id);
      if (votes && votes.length > 0) setIdx(Math.min(5, Math.max(...votes.map((v) => v.event_index)) + 1));
    })();
  }, [loading, user, navigate]);

  const vote = async (liked: boolean) => {
    if (!ctx?.round || !user || !events) return;
    const event_index = idx;
    await supabase.from("event_votes").insert({
      round_id: ctx.round.id,
      group_id: ctx.group.id,
      user_id: user.id,
      event_index,
      liked,
    });
    const next = idx + 1;
    if (next >= events.length) {
      // try advance
      await tryAdvanceFromVoting(ctx.round.id, ctx.memberIds.length, ctx.round.round_number);
      navigate({ to: "/group/confirmed" });
      return;
    }
    setIdx(next);
  };

  if (!ctx || loadingIdeas) {
    return (
      <AppFrame>
        <div className="px-6 pt-20 text-center">
          <div className="animate-pulse rounded-3xl bg-card border h-96" style={{ boxShadow: "var(--shadow-card)" }} />
          <p className="mt-6 text-muted-foreground italic">Finding ideas your whole crew will love…</p>
        </div>
      </AppFrame>
    );
  }

  if (!events) return <AppFrame><div className="p-8 text-center text-muted-foreground">No ideas yet.</div></AppFrame>;

  if (idx >= events.length) {
    return (
      <AppFrame>
        <div className="px-6 pt-20 text-center space-y-4">
          <p className="text-2xl font-display font-bold">Votes in!</p>
          <p className="text-muted-foreground">Hang tight while the rest of the crew finishes.</p>
          <button onClick={() => navigate({ to: "/" })} className="rounded-2xl bg-primary px-6 py-3 font-semibold">Back to dashboard</button>
        </div>
      </AppFrame>
    );
  }

  const card = events[idx];

  return (
    <AppFrame>
      <div className="px-6 pt-10 pb-12">
        <button onClick={() => navigate({ to: "/" })} className="text-sm text-muted-foreground inline-flex items-center gap-1 mb-4">
          <ArrowLeft className="w-4 h-4" /> back
        </button>
        <h1 className="text-3xl font-display font-black">What sounds good?</h1>
        <p className="mt-1 text-muted-foreground">Swipe right (or tap ♥) on anything you're down for.</p>

        <div className="flex gap-1.5 mt-6 justify-center">
          {events.map((_, i) => (
            <div key={i} className={`h-1.5 rounded-full transition-all ${i === idx ? "w-6 bg-primary" : i < idx ? "w-3 bg-foreground/40" : "w-3 bg-muted"}`} />
          ))}
        </div>

        <div
          key={idx}
          className="mt-6 rounded-3xl bg-card border p-6 min-h-[380px] flex flex-col animate-in fade-in slide-in-from-right-4 duration-300"
          style={{ boxShadow: "var(--shadow-float)" }}
        >
          <div className="text-6xl">{card.emoji}</div>
          <h2 className="mt-4 text-3xl font-display font-black leading-tight">{card.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{card.area}</p>
          <p className="mt-1 text-sm font-medium">{ctx.round!.confirmed_slot}</p>
          <div className="flex flex-wrap gap-2 mt-4">
            {card.vibe_tags.map((t) => (
              <span key={t} className="text-xs px-3 py-1 rounded-full bg-secondary">{t}</span>
            ))}
          </div>
          <p className="mt-4 text-base leading-relaxed">{card.description}</p>
        </div>

        <div className="flex justify-center gap-6 mt-8">
          <button
            onClick={() => vote(false)}
            className="w-16 h-16 rounded-full bg-card border-2 border-border flex items-center justify-center transition-transform active:scale-90"
            aria-label="Skip"
          >
            <X className="w-7 h-7 text-muted-foreground" />
          </button>
          <button
            onClick={() => vote(true)}
            className="w-16 h-16 rounded-full bg-primary flex items-center justify-center transition-transform active:scale-90"
            style={{ boxShadow: "var(--shadow-card)" }}
            aria-label="Like"
          >
            <Heart className="w-7 h-7 text-primary-foreground fill-current" />
          </button>
        </div>
      </div>
    </AppFrame>
  );
}
