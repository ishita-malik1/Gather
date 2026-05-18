import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { AppFrame } from "@/components/app-frame";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { generateInviteCode, quorumThreshold } from "@/lib/gather";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Settings, Copy, Share2, X } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Your crew — Gather" },
      { name: "description", content: "See your group's active round and jump into the next step." },
    ],
  }),
  component: DashboardPage,
});

type GroupCtx = {
  group: { id: string; name: string; admin_id: string; frequency: string; round_count: number };
  members: { user_id: string; name: string | null; avatar_url: string | null }[];
  invite?: { invite_code: string };
  round?: {
    id: string;
    round_number: number;
    status: "availability" | "voting" | "confirmed" | "failed";
    winning_event: { name: string; emoji: string; area: string } | null;
    confirmed_slot: string | null;
  };
  submittedUserIds: string[];
  votedUserIds: string[];
};

function nudge(progress: number) {
  if (progress >= 0.75) return "Most of your crew is in 👀";
  if (progress >= 0.4) return "A few of your friends have already chimed in 👀";
  if (progress > 0) return "A couple of people have started — your turn?";
  return "Nobody's in yet — be the spark ✨";
}

function DashboardPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [ctx, setCtx] = useState<GroupCtx | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) { navigate({ to: "/login" }); return; }
    (async () => {
      // Check preferences exist
      const { data: pref } = await supabase
        .from("preferences")
        .select("id")
        .eq("user_id", user.id)
        .is("group_id", null)
        .maybeSingle();
      if (!pref) { navigate({ to: "/onboarding" }); return; }
      await loadCtx();
      setReady(true);
    })();
  }, [loading, user, navigate]);

  const loadCtx = async () => {
    if (!user) return;
    const { data: gm } = await supabase
      .from("group_members")
      .select("group_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!gm) { setCtx(null); return; }
    const groupId = gm.group_id;
    const [{ data: group }, { data: members }, { data: invite }, { data: rounds }] = await Promise.all([
      supabase.from("groups").select("*").eq("id", groupId).single(),
      supabase.from("group_members").select("user_id, profiles(name, avatar_url)").eq("group_id", groupId),
      supabase.from("invites").select("invite_code").eq("group_id", groupId).maybeSingle(),
      supabase.from("rounds").select("*").eq("group_id", groupId).order("round_number", { ascending: false }).limit(1),
    ]);
    const round = rounds?.[0];
    let submittedUserIds: string[] = [];
    let votedUserIds: string[] = [];
    if (round) {
      const { data: subs } = await supabase.from("availability_submissions").select("user_id").eq("round_id", round.id);
      submittedUserIds = (subs ?? []).map((s) => s.user_id);
      const { data: votes } = await supabase.from("event_votes").select("user_id").eq("round_id", round.id);
      votedUserIds = Array.from(new Set((votes ?? []).map((v) => v.user_id)));
    }
    setCtx({
      group: group!,
      members: (members ?? []).map((m: any) => ({
        user_id: m.user_id,
        name: m.profiles?.name ?? null,
        avatar_url: m.profiles?.avatar_url ?? null,
      })),
      invite: invite ?? undefined,
      round: round as any,
      submittedUserIds,
      votedUserIds,
    });
  };

  // Realtime — refresh ctx when relevant tables change
  useEffect(() => {
    if (!ctx?.group?.id) return;
    const groupId = ctx.group.id;
    const ch = supabase
      .channel(`group-${groupId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "availability_submissions", filter: `group_id=eq.${groupId}` }, () => loadCtx())
      .on("postgres_changes", { event: "*", schema: "public", table: "event_votes", filter: `group_id=eq.${groupId}` }, () => loadCtx())
      .on("postgres_changes", { event: "*", schema: "public", table: "rounds", filter: `group_id=eq.${groupId}` }, () => loadCtx())
      .on("postgres_changes", { event: "*", schema: "public", table: "group_members", filter: `group_id=eq.${groupId}` }, () => loadCtx())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [ctx?.group?.id]);

  if (!ready) return <AppFrame><div className="p-8 text-center text-muted-foreground">Loading…</div></AppFrame>;

  if (!ctx) {
    return (
      <AppFrame>
        <div className="px-6 pt-16 pb-12 flex flex-col gap-6">
          <div>
            <h1 className="text-4xl font-display font-black">Start gathering.</h1>
            <p className="mt-2 text-muted-foreground">Create a crew or hop into an existing one.</p>
          </div>
          {!showCreate && !showJoin && (
            <div className="space-y-3">
              <button
                onClick={() => setShowCreate(true)}
                className="w-full rounded-2xl bg-primary text-primary-foreground py-5 text-base font-semibold transition-transform active:scale-[0.98]"
                style={{ boxShadow: "var(--shadow-card)" }}
              >
                Create a group
              </button>
              <button
                onClick={() => setShowJoin(true)}
                className="w-full rounded-2xl bg-card border border-border py-5 text-base font-semibold"
              >
                Join with invite code
              </button>
            </div>
          )}
          {showCreate && <CreateGroupForm onDone={loadCtx} onBack={() => setShowCreate(false)} />}
          {showJoin && <JoinGroupForm onDone={loadCtx} onBack={() => setShowJoin(false)} />}
        </div>
      </AppFrame>
    );
  }

  const isAdmin = ctx.group.admin_id === user!.id;
  const submittedSet = new Set(ctx.submittedUserIds);
  const votedSet = new Set(ctx.votedUserIds);
  const total = ctx.members.length;

  const enoughMembers = total >= 3;
  let activeProgress = 0;
  let primaryCtaLabel = "Start a round";
  let primaryCtaAction = async () => { await startNewRound(ctx, user!.id); await loadCtx(); };
  let statusLabel = "No active round";
  let ctaDisabled = false;

  if (ctx.round) {
    if (ctx.round.status === "availability") {
      activeProgress = total > 0 ? ctx.submittedUserIds.length / total : 0;
      statusLabel = `Round ${ctx.round.round_number} — availability open`;
      primaryCtaLabel = submittedSet.has(user!.id) ? "Update my availability" : "Fill in my availability";
      primaryCtaAction = async () => navigate({ to: "/group/availability" });
    } else if (ctx.round.status === "voting") {
      activeProgress = total > 0 ? ctx.votedUserIds.length / total : 0;
      statusLabel = `Round ${ctx.round.round_number} — voting open`;
      primaryCtaLabel = votedSet.has(user!.id) ? "Waiting on the crew" : "Vote on ideas";
      primaryCtaAction = async () => navigate({ to: "/group/vote" });
    } else if (ctx.round.status === "confirmed") {
      statusLabel = `Round ${ctx.round.round_number} — confirmed 🎉`;
      primaryCtaLabel = "View confirmed hangout";
      primaryCtaAction = async () => navigate({ to: "/group/confirmed" });
    } else {
      statusLabel = "Round failed — generating new options";
      primaryCtaLabel = "Start fresh round";
    }
  }

  // Gate everything before we have 3 members — except viewing a confirmed hangout
  if (!enoughMembers && ctx.round?.status !== "confirmed") {
    statusLabel = "Waiting for the crew";
    primaryCtaLabel = "Invite more friends to start";
    ctaDisabled = true;
    primaryCtaAction = async () => {};
  }

  return (
    <AppFrame>
      <div className="px-6 pt-10 pb-12 space-y-6">
        <header className="flex items-start justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Your group</p>
            <h1 className="text-3xl font-display font-black mt-1">{ctx.group.name}</h1>
          </div>
          {isAdmin && (
            <Sheet>
              <SheetTrigger asChild>
                <button className="p-2 rounded-full bg-card border border-border" aria-label="Admin settings">
                  <Settings className="w-5 h-5" />
                </button>
              </SheetTrigger>
              <SheetContent side="bottom" className="rounded-t-3xl">
                <SheetHeader><SheetTitle>Admin</SheetTitle></SheetHeader>
                <AdminPanel ctx={ctx} onChange={loadCtx} userId={user!.id} />
              </SheetContent>
            </Sheet>
          )}
        </header>

        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {ctx.members.map((m) => (
            <div key={m.user_id} className="flex flex-col items-center gap-1 min-w-[56px]" title={m.name ?? ""}>
              {m.avatar_url ? (
                <img src={m.avatar_url} alt={m.name ?? "member"} className="w-12 h-12 rounded-full object-cover" />
              ) : (
                <div className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-semibold">
                  {(m.name ?? "?").charAt(0).toUpperCase()}
                </div>
              )}
              <span className="text-[11px] text-muted-foreground truncate max-w-[56px]">{m.name?.split(" ")[0] ?? "—"}</span>
            </div>
          ))}
        </div>

        <div className="rounded-3xl bg-card p-6 border" style={{ boxShadow: "var(--shadow-card)" }}>
          <p className="text-sm font-semibold text-muted-foreground">{statusLabel}</p>
          {ctx.round?.status === "confirmed" && ctx.round.winning_event ? (
            <div className="mt-3">
              <div className="text-4xl">{ctx.round.winning_event.emoji}</div>
              <h2 className="text-2xl font-display font-bold mt-1">{ctx.round.winning_event.name}</h2>
              <p className="text-sm text-muted-foreground">{ctx.round.winning_event.area} · {ctx.round.confirmed_slot}</p>
            </div>
          ) : !enoughMembers ? (
            <p className="text-base mt-2">Your crew needs at least 3 people before we can start picking times. Share your invite code 👇</p>
          ) : (
            <p className="text-base mt-2">{nudge(activeProgress)}</p>
          )}
          {ctx.round && ctx.round.status !== "confirmed" && enoughMembers && (
            <div className="mt-4 flex gap-1.5">
              {ctx.members.map((m) => {
                const done = ctx.round!.status === "availability" ? submittedSet.has(m.user_id) : votedSet.has(m.user_id);
                return (
                  <div
                    key={m.user_id}
                    className={`w-6 h-6 rounded-full ${done ? "bg-primary" : "bg-muted"}`}
                    title={done ? "in" : "waiting"}
                  />
                );
              })}
            </div>
          )}
          <button
            onClick={primaryCtaAction}
            disabled={ctaDisabled}
            className="mt-6 w-full rounded-2xl bg-primary text-primary-foreground py-4 font-semibold transition-transform active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {primaryCtaLabel}
          </button>
        </div>

        {ctx.invite && (
          <div className="rounded-2xl border border-dashed border-border p-4 text-center">
            <p className="text-xs text-muted-foreground">Invite code</p>
            <p className="font-display text-2xl font-bold tracking-widest mt-1">{ctx.invite.invite_code}</p>
            <div className="flex gap-2 mt-3 justify-center">
              <button
                onClick={() => { navigator.clipboard.writeText(ctx.invite!.invite_code); toast.success("Copied!"); }}
                className="text-xs px-3 py-1.5 rounded-full bg-secondary"
              >
                <Copy className="w-3 h-3 inline mr-1" /> Copy
              </button>
              <button
                onClick={async () => {
                  if (navigator.share) await navigator.share({ title: "Join my Gather crew", text: `Join "${ctx.group.name}" with code ${ctx.invite!.invite_code}` });
                  else { navigator.clipboard.writeText(ctx.invite!.invite_code); toast.success("Copied!"); }
                }}
                className="text-xs px-3 py-1.5 rounded-full bg-secondary"
              >
                <Share2 className="w-3 h-3 inline mr-1" /> Share
              </button>
            </div>
          </div>
        )}
      </div>
    </AppFrame>
  );
}

async function startNewRound(ctx: GroupCtx, _userId: string) {
  const nextNumber = (ctx.group.round_count ?? 0) + 1;
  const { error } = await supabase.from("rounds").insert({
    group_id: ctx.group.id,
    round_number: nextNumber,
    status: "availability",
  });
  if (error) { toast.error(error.message); return; }
  await supabase.from("groups").update({ round_count: nextNumber }).eq("id", ctx.group.id);
}

function CreateGroupForm({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [freq, setFreq] = useState<"monthly" | "quarterly" | "bi-monthly">("monthly");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!user || !name.trim()) return;
    setBusy(true);
    const { data: group, error } = await supabase.from("groups").insert({
      name: name.trim(), frequency: freq, admin_id: user.id,
    }).select().single();
    if (error || !group) { toast.error(error?.message ?? "Couldn't create"); setBusy(false); return; }
    await supabase.from("group_members").insert({ group_id: group.id, user_id: user.id });
    const code = generateInviteCode();
    await supabase.from("invites").insert({ group_id: group.id, invite_code: code });
    await supabase.from("rounds").insert({ group_id: group.id, round_number: 1, status: "availability" });
    await supabase.from("groups").update({ round_count: 1 }).eq("id", group.id);
    onDone();
  };

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-sm text-muted-foreground">← back</button>
      <Input placeholder="Group name (e.g. Brunch Bunch)" value={name} onChange={(e) => setName(e.target.value)} className="h-12 rounded-xl text-base" />
      <div>
        <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground mb-2">How often?</p>
        <div className="grid grid-cols-3 gap-2">
          {(["monthly","bi-monthly","quarterly"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFreq(f)}
              className={`py-4 rounded-2xl border-2 text-sm font-medium capitalize ${freq === f ? "border-primary bg-primary/10" : "border-border bg-card"}`}
            >{f}</button>
          ))}
        </div>
      </div>
      <button onClick={submit} disabled={busy || !name.trim()} className="w-full rounded-2xl bg-primary text-primary-foreground py-4 font-semibold disabled:opacity-60">
        {busy ? "Creating…" : "Create group"}
      </button>
    </div>
  );
}

function JoinGroupForm({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const { user } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!user) return;
    setBusy(true);
    const { data: invite } = await supabase.from("invites").select("group_id").eq("invite_code", code.toUpperCase().trim()).maybeSingle();
    if (!invite) { toast.error("Invalid code"); setBusy(false); return; }
    const { error } = await supabase.from("group_members").insert({ group_id: invite.group_id, user_id: user.id });
    if (error && !error.message.includes("duplicate")) { toast.error(error.message); setBusy(false); return; }
    onDone();
  };

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-sm text-muted-foreground">← back</button>
      <Input
        placeholder="Enter code"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        className="h-14 rounded-xl text-center text-2xl tracking-widest font-display font-bold uppercase"
        maxLength={6}
      />
      <button onClick={submit} disabled={busy || code.length < 4} className="w-full rounded-2xl bg-primary text-primary-foreground py-4 font-semibold disabled:opacity-60">
        {busy ? "Joining…" : "Join group"}
      </button>
    </div>
  );
}

function AdminPanel({ ctx, onChange, userId }: { ctx: GroupCtx; onChange: () => void; userId: string }) {
  return (
    <div className="space-y-4 pb-8">
      <div>
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Invite code</p>
        <p className="font-display text-xl font-bold tracking-widest mt-1">{ctx.invite?.invite_code}</p>
      </div>
      <div>
        <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Members</p>
        <div className="space-y-1">
          {ctx.members.filter((m) => m.user_id !== userId).map((m) => (
            <div key={m.user_id} className="flex items-center justify-between p-2 rounded-xl bg-secondary">
              <span className="text-sm">{m.name ?? "—"}</span>
              <button
                onClick={async () => {
                  await supabase.from("group_members").delete().eq("group_id", ctx.group.id).eq("user_id", m.user_id);
                  onChange();
                }}
                className="text-xs text-destructive p-1"
                aria-label="Remove"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
      <button
        onClick={async () => {
          if (!confirm("Delete this group for everyone?")) return;
          await supabase.from("groups").delete().eq("id", ctx.group.id);
          onChange();
        }}
        className="w-full rounded-2xl py-3 text-sm font-medium text-destructive border border-destructive/30"
      >
        Delete group
      </button>
    </div>
  );
}
