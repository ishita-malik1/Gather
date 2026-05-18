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
        <div className="px-6 pt-20 pb-12 flex flex-col items-center text-center">
          <div className="relative w-32 h-32">
            <div className="absolute inset-0 rounded-full bg-primary/20 animate-ping" />
            <div className="absolute inset-3 rounded-full bg-primary/30 animate-pulse" />
            <div
              className="absolute inset-0 flex items-center justify-center text-5xl"
              style={{ animation: "spin 6s linear infinite" }}
            >
              ✨
            </div>
          </div>
          <p className="mt-8 text-xl font-display font-bold">Cooking up ideas…</p>
          <p className="mt-2 text-sm text-muted-foreground max-w-xs">
            Scanning your neighborhood for real venues that fit everyone's vibe.
          </p>
          <div className="mt-8 w-full max-w-xs space-y-2">
            <LoadingStep label="Pulling everyone's preferences" delay={0} />
            <LoadingStep label="Picking a central meeting area" delay={600} />
            <LoadingStep label="Finding 5 perfect spots" delay={1200} />
          </div>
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
          {card.venue && <p className="mt-2 text-sm font-semibold">📍 {card.venue}</p>}
          {card.address && <p className="text-xs text-muted-foreground">{card.address}</p>}
          <p className="mt-2 text-sm font-medium">{ctx.round!.confirmed_slot}</p>
          <div className="flex flex-wrap gap-2 mt-3">
            {card.vibe_tags.map((t) => (
              <span key={t} className="text-xs px-3 py-1 rounded-full bg-secondary">{t}</span>
            ))}
            {card.price_per_person && (
              <span className="text-xs px-3 py-1 rounded-full bg-secondary">💵 {card.price_per_person}</span>
            )}
          </div>
          <p className="mt-4 text-base leading-relaxed">{card.description}</p>
          {card.tip && (
            <p className="mt-3 text-xs text-muted-foreground italic border-l-2 border-primary pl-3">💡 {card.tip}</p>
          )}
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

function LoadingStep({ label, delay }: { label: string; delay: number }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setActive(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return (
    <div className={`flex items-center gap-3 text-sm transition-all duration-500 ${active ? "opacity-100 translate-x-0" : "opacity-40 -translate-x-2"}`}>
      <div className={`w-2 h-2 rounded-full ${active ? "bg-primary animate-pulse" : "bg-muted"}`} />
      <span className={active ? "text-foreground" : "text-muted-foreground"}>{label}</span>
    </div>
  );
}
