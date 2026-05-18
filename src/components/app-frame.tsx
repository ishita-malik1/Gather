import { ReactNode } from "react";

export function AppFrame({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen w-full flex justify-center" style={{ backgroundColor: "var(--warm)" }}>
      <div
        className="w-full max-w-[430px] min-h-screen bg-background relative"
        style={{ boxShadow: "var(--shadow-float)" }}
      >
        {children}
      </div>
    </div>
  );
}
