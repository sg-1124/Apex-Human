"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useApp } from "@/lib/store";
import HomeGate from "./HomeGate";
import QueueRunner from "./QueueRunner";
import Shell from "./Shell";
import TeamModal from "./TeamModal";
import Toast from "./Toast";

/**
 * Signed out: Landing (or Log in in place) on `/`; `/reset` is public.
 * Signed in: `/create` with no shell; every other page inside the shell, with the Create-a-team form.
 */
export default function AppFrame({ children }: { children: ReactNode }) {
  const { user } = useApp();
  const path = usePathname() ?? "/";

  if (path === "/reset") return <>{children}</>;
  if (!user) return <HomeGate />;
  if (path === "/create") {
    return (
      <>
        {children}
        <Toast />
      </>
    );
  }
  return (
    <>
      <Shell>{children}</Shell>
      <TeamModal />
      <QueueRunner />
      <Toast />
    </>
  );
}
