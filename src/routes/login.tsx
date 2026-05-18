import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/use-auth";
import { AppFrame } from "@/components/app-frame";
import { toast } from "sonner";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in to Gather" },
      { name: "description", content: "Sign in with Google to start coordinating hangouts with your crew." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [signing, setSigning] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate({ to: "/" });
  }, [loading, user, navigate]);

  const handleGoogle = async () => {
    setSigning(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error("Couldn't sign in. Try again.");
      setSigning(false);
      return;
    }
    if (result.redirected) return;
    navigate({ to: "/" });
  };

  return (
    <AppFrame>
      <div className="flex flex-col min-h-screen px-7 pt-24 pb-12">
        <div className="flex-1">
          <div className="text-6xl">✨</div>
          <h1 className="mt-6 text-5xl font-display font-black leading-[1.05]">
            Gather your<br/>people.
          </h1>
          <p className="mt-5 text-base text-muted-foreground leading-relaxed">
            Plan hangouts without anyone playing schedule cop. We handle the boring bits.
          </p>
        </div>
        <button
          onClick={handleGoogle}
          disabled={signing}
          className="w-full inline-flex items-center justify-center gap-3 rounded-2xl bg-foreground text-background py-4 text-base font-medium disabled:opacity-60 transition-transform active:scale-[0.98]"
        >
          <GoogleIcon />
          {signing ? "Opening Google…" : "Continue with Google"}
        </button>
        <p className="text-xs text-center text-muted-foreground mt-4">
          By continuing you agree to actually show up.
        </p>
      </div>
    </AppFrame>
  );
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.9 6.1 29.7 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.9 6.1 29.7 4 24 4 16.3 4 9.7 8.4 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.6 0 10.7-2.1 14.5-5.6l-6.7-5.5C29.8 34.6 27 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.6 5.1C9.6 39.5 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.3-4.1 5.8l6.7 5.5c-.5.4 7.1-5.2 7.1-15.3 0-1.2-.1-2.3-.4-3.5z"/>
    </svg>
  );
}
