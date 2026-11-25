import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Source_Serif_4 } from "next/font/google";
import AppFrame from "@/components/AppFrame";
import { currentUser } from "@/lib/auth/actions";
import { AppProvider, type AppInitial } from "@/lib/store";
import { loadNavCounts, loadWorkspaceData } from "@/lib/workspace/load";
import { EMPTY_WORKSPACE } from "@/lib/workspace/types";
import { listWorkspacesFor } from "@/lib/workspaces/scope";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });
// Editorial headline serif (stand-in for Reckless from the design reference).
const serif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
  style: ["normal", "italic"],
  axes: ["opsz"],
});

export const metadata: Metadata = {
  title: "Agentic Sales Team",
  description: "An AI sales team that works for you in chat.",
};

export const dynamic = "force-dynamic";

async function loadInitial(): Promise<AppInitial> {
  const user = await currentUser();
  if (!user) {
    return { user: null, workspaces: [], data: EMPTY_WORKSPACE, navCounts: { pendingLeads: 0, unsentDrafts: 0 } };
  }
  try {
    const [workspaces, data, navCounts] = await Promise.all([
      listWorkspacesFor(user.accountId, user.workspaceId),
      loadWorkspaceData(user.workspaceId),
      loadNavCounts(user.workspaceId),
    ]);
    return { user, workspaces, data, navCounts };
  } catch (err) {
    console.error("[layout] workspace load failed", err);
    return { user, workspaces: [], data: EMPTY_WORKSPACE, navCounts: { pendingLeads: 0, unsentDrafts: 0 } };
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initial = await loadInitial();
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} ${serif.variable}`}>
      <body>
        <AppProvider initial={initial}>
          <AppFrame>{children}</AppFrame>
        </AppProvider>
      </body>
    </html>
  );
}
