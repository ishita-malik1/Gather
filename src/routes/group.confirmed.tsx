import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { AppFrame } from "@/components/app-frame";
import { supabase } from "@/integrations/supabase/client";
import { getCurrentGroupAndRound, nextDateForDay } from "@/lib/round-logic";
import { ArrowLeft, CalendarPlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { DayKey } from "@/lib/gather";

export const Route = createFileRoute("/group/confirmed")({
  head: () => ({
    meta: [
      { title: "It's happening — Gather" },
      { name: "description", content: "Your group hangout is confirmed. Add it to your calendar." },
    ],
  }),
  component: ConfirmedPage,
});

function ConfirmedPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [ctx, setCtx] = useState<Awaited<ReturnType<typeof getCurrentGroupAndRound>>>(null);
  const [members, setMembers] = useState<{ name: string | null; avatar_url: string | null }[]>([]);
  const [submittedIds, setSubmittedIds] = useState<string[]>([]);

  useEffect(() => {
    if (loading) return;
    if (!user) { navigate({ to: "/login" }); return; }
    (async () => {
      const c = await getCurrentGroupAndRound(user.id);
      if (!c?.round) { navigate({ to: "/" }); return; }
      setCtx(c);
      const { data: ms } = await supabase.from("group_members").select("user_id, profiles(name, avatar_url)").eq("group_id", c.group.id);
      setMembers((ms ?? []).map((m: any) => ({ name: m.profiles?.name, avatar_url: m.profiles?.avatar_url })));
      const { data: subs } = await supabase.from("availability_submissions").select("user_id").eq("round_id", c.round.id);
      setSubmittedIds((subs ?? []).map((s) => s.user_id));
    })();
  }, [loading, user, navigate]);

  if (!ctx?.round) return <AppFrame><div className="p-8 text-center text-muted-foreground">Loading…</div></AppFrame>;

  const round = ctx.round;
  if (round.status !== "confirmed" || !round.winning_event) {
    return (
      <AppFrame>
        <div className="px-6 pt-16 text-center space-y-4">
          <div className="text-5xl">⏳</div>
          <h1 className="text-2xl font-display font-bold">Not quite locked in yet</h1>
          <p className="text-muted-foreground">Waiting on a few more votes from the crew.</p>
          <button onClick={() => navigate({ to: "/" })} className="rounded-2xl bg-primary px-6 py-3 font-semibold">Back to dashboard</button>
        </div>
      </AppFrame>
    );
  }

  const ev = round.winning_event as { name: string; emoji: string; area: string; description?: string; venue?: string; address?: string; price_per_person?: string; tip?: string };
  const slotLabel = round.confirmed_slot ?? "";
  // Parse "Sat afternoon — 3:00 pm" etc — derive day + start hour
  const dayMatch = slotLabel.match(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/);
  const hourMatch = slotLabel.match(/(\d+):00 (am|pm)/i);
  const day = (dayMatch?.[1] ?? "Sat") as DayKey;
  let hour = hourMatch ? parseInt(hourMatch[1], 10) : 15;
  if (hourMatch?.[2].toLowerCase() === "pm" && hour !== 12) hour += 12;
  if (hourMatch?.[2].toLowerCase() === "am" && hour === 12) hour = 0;
  const eventDate = nextDateForDay(day, hour);
  const dateStr = eventDate.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const timeStr = eventDate.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

  const downloadIcs = () => {
    const end = new Date(eventDate.getTime() + 2 * 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ics = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Gather//EN",
      "BEGIN:VEVENT",
      `UID:${round.id}@gather`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(eventDate)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:${ctx.group.name} — ${ev.name}`,
      `LOCATION:${ev.venue ? `${ev.venue}, ${ev.address ?? ev.area}` : ev.area}`,
      `DESCRIPTION:${ev.description ?? ""}${ev.tip ? `\\n\\nTip: ${ev.tip}` : ""}`,
      "END:VEVENT", "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${ev.name.replace(/[^a-z0-9]/gi, "-")}.ics`; a.click();
    URL.revokeObjectURL(url);
  };

  const freqDays = ctx.group.frequency === "monthly" ? 30 : ctx.group.frequency === "bi-monthly" ? 60 : 90;

  return (
    <AppFrame>
      <div className="px-6 pt-10 pb-12">
        <button onClick={() => navigate({ to: "/" })} className="text-sm text-muted-foreground inline-flex items-center gap-1 mb-4">
          <ArrowLeft className="w-4 h-4" /> back
        </button>
        <h1 className="text-4xl font-display font-black">It's happening. 🎉</h1>

        <div className="mt-6 rounded-3xl bg-card border p-6" style={{ boxShadow: "var(--shadow-float)" }}>
          <div className="text-6xl">{ev.emoji}</div>
          <h2 className="text-3xl font-display font-black mt-3">{ev.name}</h2>
          {ev.venue && <p className="text-sm font-semibold mt-2">📍 {ev.venue}</p>}
          <p className="text-xs text-muted-foreground">{ev.address ?? ev.area}</p>
          {ev.price_per_person && <p className="text-xs text-muted-foreground mt-1">💵 {ev.price_per_person}</p>}
          {ev.description && <p className="text-base mt-3">{ev.description}</p>}
          {ev.tip && <p className="text-xs text-muted-foreground italic border-l-2 border-primary pl-3 mt-3">💡 {ev.tip}</p>}

          <div className="mt-5 pt-5 border-t border-dashed border-border space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">Date</span>
              <span className="font-medium">{dateStr}</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-wider text-muted-foreground">Time</span>
              <span className="font-medium">{timeStr}</span>
            </div>
          </div>

          <div className="mt-5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Who's in</p>
            <div className="flex gap-2 flex-wrap">
              {members.filter((_, i) => submittedIds.includes(ctx.memberIds[i])).map((m, i) => (
                m.avatar_url ? (
                  <img key={i} src={m.avatar_url} alt={m.name ?? ""} className="w-9 h-9 rounded-full object-cover" />
                ) : (
                  <div key={i} className="w-9 h-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-semibold">
                    {(m.name ?? "?").charAt(0).toUpperCase()}
                  </div>
                )
              ))}
            </div>
          </div>
        </div>

        <button
          onClick={downloadIcs}
          className="mt-6 w-full rounded-2xl bg-primary text-primary-foreground py-4 font-semibold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98]"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <CalendarPlus className="w-5 h-5" /> Add to calendar
        </button>

        {ctx.group.admin_id === user!.id && (
          <button
            onClick={async () => {
              if (!confirm("Reset this confirmed hangout? (admin/testing only)")) return;
              const { error } = await supabase
                .from("rounds")
                .update({ status: "availability", winning_event: null, confirmed_slot: null, event_ideas: null })
                .eq("id", round.id);
              if (error) { toast.error(error.message); return; }
              await supabase.from("event_votes").delete().eq("round_id", round.id);
              await supabase.from("availability_submissions").delete().eq("round_id", round.id);
              toast.success("Round reset");
              navigate({ to: "/" });
            }}
            className="mt-3 w-full rounded-2xl border border-destructive/40 text-destructive py-3 text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Trash2 className="w-4 h-4" /> Delete confirmed event (admin)
          </button>
        )}

        <p className="text-center text-sm text-muted-foreground mt-6">
          Next round starts in ~{freqDays} days
        </p>
      </div>
    </AppFrame>
  );
}
