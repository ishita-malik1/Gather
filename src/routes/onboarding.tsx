import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { AppFrame } from "@/components/app-frame";
import { supabase } from "@/integrations/supabase/client";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { INTERESTS, DIETARY_OPTIONS, budgetLabel } from "@/lib/gather";
import { toast } from "sonner";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Set up your vibe — Gather" },
      { name: "description", content: "Tell us your neighborhood, budget, and interests so we can plan hangouts you'll actually love." },
    ],
  }),
  component: OnboardingPage,
});

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-4 py-2 rounded-full text-sm font-medium border transition-all ${
        active
          ? "bg-primary text-primary-foreground border-primary"
          : "bg-card text-foreground border-border hover:border-foreground/40"
      }`}
    >
      {children}
    </button>
  );
}

function OnboardingPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [location, setLocation] = useState("");
  const [budget, setBudget] = useState(60);
  const [dietary, setDietary] = useState<string[]>(["no restrictions"]);
  const [interests, setInterests] = useState<string[]>([]);
  const [radius, setRadius] = useState<"walkable" | "nearby" | "city">("nearby");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) { navigate({ to: "/login" }); return; }
    (async () => {
      const { data } = await supabase.from("preferences").select("id").eq("user_id", user.id).is("group_id", null).maybeSingle();
      if (data) navigate({ to: "/" });
      else setChecking(false);
    })();
  }, [loading, user, navigate]);

  const toggle = (arr: string[], v: string, setter: (a: string[]) => void) => {
    setter(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  };

  const handleSubmit = async () => {
    if (!user) return;
    if (!location.trim()) { toast.error("Tell us where you usually hang"); return; }
    if (interests.length === 0) { toast.error("Pick at least one interest"); return; }
    setSaving(true);
    const { error } = await supabase.from("preferences").insert({
      user_id: user.id,
      group_id: null,
      location: location.trim(),
      budget_max: budget,
      dietary: dietary.join(", "),
      interests,
      travel_radius: radius,
    });
    if (error) { toast.error(error.message); setSaving(false); return; }
    navigate({ to: "/" });
  };

  if (checking) return <AppFrame><div className="p-8 text-center text-muted-foreground">Loading…</div></AppFrame>;

  return (
    <AppFrame>
      <div className="px-6 pt-12 pb-32 space-y-8">
        <header>
          <h1 className="text-4xl font-display font-black leading-tight">Tell us your vibe</h1>
          <p className="mt-2 text-muted-foreground">Just once — we'll use this for every hangout.</p>
        </header>

        <Field label="Your neighborhood">
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Bushwick, Brooklyn"
            className="h-12 rounded-xl text-base"
          />
        </Field>

        <Field label="Budget per person">
          <div className="rounded-2xl bg-card p-5 border" style={{ boxShadow: "var(--shadow-card)" }}>
            <div className="flex items-baseline justify-between mb-4">
              <span className="text-3xl font-display font-black">${budget}</span>
              <span className="text-sm text-muted-foreground italic">{budgetLabel(budget)}</span>
            </div>
            <Slider
              value={[budget]}
              onValueChange={(v) => setBudget(v[0])}
              min={0}
              max={150}
              step={5}
            />
            <div className="flex justify-between text-xs text-muted-foreground mt-2">
              <span>$0</span><span>$150+</span>
            </div>
          </div>
        </Field>

        <Field label="Dietary preferences">
          <div className="flex flex-wrap gap-2">
            {DIETARY_OPTIONS.map((d) => (
              <Chip key={d} active={dietary.includes(d)} onClick={() => toggle(dietary, d, setDietary)}>
                {d}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Interests">
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((i) => (
              <Chip key={i} active={interests.includes(i)} onClick={() => toggle(interests, i, setInterests)}>
                {i}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Max travel distance">
          <div className="flex flex-col gap-2">
            {([
              ["walkable", "Walkable — under 1 mile"],
              ["nearby", "Nearby — under 5 miles"],
              ["city", "Anywhere in the city"],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRadius(val)}
                className={`text-left px-5 py-4 rounded-2xl border-2 transition-all ${
                  radius === val
                    ? "border-primary bg-primary/10"
                    : "border-border bg-card hover:border-foreground/30"
                }`}
              >
                <span className="font-medium">{label}</span>
              </button>
            ))}
          </div>
        </Field>

        <button
          onClick={handleSubmit}
          disabled={saving}
          className="w-full rounded-2xl bg-primary text-primary-foreground py-4 text-base font-semibold disabled:opacity-60 transition-transform active:scale-[0.98]"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          {saving ? "Saving…" : "Let's Go →"}
        </button>
      </div>
    </AppFrame>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <label className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}
