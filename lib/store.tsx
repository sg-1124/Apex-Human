"use client";

/**
 * App-wide client store: React Context + useApp().
 * Hydrated in app/layout.tsx from currentUser() and the workspace load.
 * No client storage (a workspace switch reloads the page).
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import type { CurrentUser } from "@/lib/auth/actions";
import type { WorkspaceRow } from "@/lib/workspaces/scope";
import { getNavCounts } from "@/lib/workspace/actions";
import type { NavCounts, WorkspaceData } from "@/lib/workspace/types";

export type ToastKind = "success" | "error";
export type ToastState = { id: number; text: string; kind: ToastKind } | null;

export type AppInitial = {
  user: CurrentUser | null;
  workspaces: WorkspaceRow[];
  data: WorkspaceData;
  navCounts: NavCounts;
};

type AppValue = AppInitial & {
  setData: (fn: (d: WorkspaceData) => WorkspaceData) => void;
  refreshNavCounts: () => Promise<void>;
  toast: ToastState;
  showToast: (text: string, kind?: ToastKind) => void;
  hideToast: () => void;
  /** Apply a change at once, run the server call, and undo the change if the call fails. */
  persistOrRollback: (
    apply: (d: WorkspaceData) => WorkspaceData,
    action: () => Promise<{ ok: boolean; error?: string }>,
  ) => Promise<boolean>;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  activeTeamId: string | null;
  setActiveTeamId: (id: string | null) => void;
  /** The global "Create a team" form. `members` are ticked when it opens. */
  teamModal: { open: boolean; members: string[] };
  openTeamModal: (members?: string[]) => void;
  closeTeamModal: () => void;
  /** A message the chat home hands to a team chat, sent once that chat opens. */
  pendingSend: { teamId: string; text: string } | null;
  setPendingSend: (v: { teamId: string; text: string } | null) => void;
};

const AppContext = createContext<AppValue | null>(null);

export function AppProvider({ initial, children }: { initial: AppInitial; children: ReactNode }) {
  const [data, setDataState] = useState(initial.data);
  const [navCounts, setNavCounts] = useState(initial.navCounts);
  const [toast, setToast] = useState<ToastState>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeTeamId, setActiveTeamId] = useState<string | null>(null);
  const [teamModal, setTeamModal] = useState<{ open: boolean; members: string[] }>({ open: false, members: [] });
  const openTeamModal = useCallback((members: string[] = []) => setTeamModal({ open: true, members }), []);
  const closeTeamModal = useCallback(() => setTeamModal({ open: false, members: [] }), []);
  const [pendingSend, setPendingSend] = useState<{ teamId: string; text: string } | null>(null);
  const toastId = useRef(0);
  const dataRef = useRef(data);
  dataRef.current = data;

  const setData = useCallback((fn: (d: WorkspaceData) => WorkspaceData) => setDataState(fn), []);

  const showToast = useCallback((text: string, kind: ToastKind = "success") => {
    toastId.current += 1;
    setToast({ id: toastId.current, text, kind });
  }, []);
  const hideToast = useCallback(() => setToast(null), []);

  const refreshNavCounts = useCallback(async () => {
    if (!initial.user) return;
    try {
      setNavCounts(await getNavCounts());
    } catch {
      // Keep the last numbers.
    }
  }, [initial.user]);

  const persistOrRollback = useCallback<AppValue["persistOrRollback"]>(
    async (apply, action) => {
      const before = dataRef.current;
      setDataState(apply(before));
      try {
        const res = await action();
        if (res.ok) return true;
        setDataState(before);
        showToast(res.error ?? "Something went wrong. Please try again.", "error");
        return false;
      } catch {
        setDataState(before);
        showToast("Couldn't reach the server. Check your connection and try again.", "error");
        return false;
      }
    },
    [showToast],
  );

  const value = useMemo<AppValue>(
    () => ({
      user: initial.user,
      workspaces: initial.workspaces,
      data,
      navCounts,
      setData,
      refreshNavCounts,
      toast,
      showToast,
      hideToast,
      persistOrRollback,
      sidebarCollapsed,
      setSidebarCollapsed,
      activeTeamId,
      setActiveTeamId,
      teamModal,
      openTeamModal,
      closeTeamModal,
      pendingSend,
      setPendingSend,
    }),
    [
      initial.user,
      initial.workspaces,
      data,
      navCounts,
      setData,
      refreshNavCounts,
      toast,
      showToast,
      hideToast,
      persistOrRollback,
      sidebarCollapsed,
      activeTeamId,
      teamModal,
      openTeamModal,
      closeTeamModal,
      pendingSend,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}

/** Agents that are not deleted. */
export function useLiveAgents() {
  const { data } = useApp();
  return useMemo(() => {
    const removed = new Set(data.states.filter((s) => s.removed).map((s) => s.agentId));
    return data.agents.filter((a) => !removed.has(a.id));
  }, [data.agents, data.states]);
}
