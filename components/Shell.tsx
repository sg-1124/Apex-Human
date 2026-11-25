"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOut } from "@/lib/auth/actions";
import { callAction } from "@/lib/auth/call-action";
import { badgeText, headerTitle, initials, isNavActive } from "@/lib/shell/nav";
import { useApp } from "@/lib/store";
import { useFocusTrap } from "@/lib/useFocusTrap";
import GlobalSearch from "./GlobalSearch";
import Icon, { type IconName } from "./landing/Icon";
import NotificationsBell from "./NotificationsBell";
import WorkspaceSwitcher from "./WorkspaceSwitcher";

const MOBILE_QUERY = "(max-width: 767px)";

function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const on = () => setMobile(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return mobile;
}

function AccountMenu({ rail }: { rail: boolean }) {
  const { user } = useApp();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  async function logOut() {
    setBusy(true);
    await callAction(() => signOut());
    window.location.assign("/");
  }

  return (
    <div className="acct" ref={root}>
      <button
        type="button"
        className="acct-row"
        aria-haspopup="true"
        aria-expanded={open}
        title={rail ? user.name : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="acct-avatar">{initials(user.name) || "?"}</span>
        <span className="acct-text sh-label">
          <span className="acct-name">{user.name}</span>
          <span className="acct-email">{user.email}</span>
        </span>
      </button>
      {open && (
        <div className="acct-menu">
          <Link href="/settings" className="lp-loc-item" onClick={() => setOpen(false)}>
            <span>
              <Icon name="sliders" size={15} /> Settings
            </span>
          </Link>
          <Link href="/agents" className="lp-loc-item" onClick={() => setOpen(false)}>
            <span>
              <Icon name="bot" size={15} /> Agents
            </span>
          </Link>
          <button type="button" className="lp-loc-item" onClick={logOut} disabled={busy}>
            <span>
              <Icon name="log-out" size={15} /> Log out
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

const NAV: { href: string; label: string; icon: IconName; badge?: "pendingLeads" | "unsentDrafts" }[] = [
  { href: "/", label: "New chat", icon: "message" },
  { href: "/dashboard", label: "Dashboard", icon: "grid" },
  { href: "/leads", label: "Leads", icon: "users", badge: "pendingLeads" },
  { href: "/emails", label: "Emails", icon: "mail", badge: "unsentDrafts" },
  { href: "/products", label: "Products", icon: "box" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
];

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/";
  const router = useRouter();
  const { data, navCounts, refreshNavCounts, sidebarCollapsed, setSidebarCollapsed, setActiveTeamId, activeTeamId } =
    useApp();
  const mobile = useIsMobile();
  const [drawer, setDrawer] = useState(false);
  const side = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const rail = sidebarCollapsed && !mobile;

  useFocusTrap(side, mobile && drawer, () => setDrawer(false));

  // Close the drawer on navigation; refresh nav counts on route change.
  useEffect(() => {
    setDrawer(false);
    void refreshNavCounts();
  }, [path, refreshNavCounts]);

  // Refresh nav counts every 30 s and when the tab regains focus.
  useEffect(() => {
    const t = window.setInterval(() => void refreshNavCounts(), 30_000);
    const onFocus = () => void refreshNavCounts();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshNavCounts]);

  const title = headerTitle(path);

  return (
    <div className={`sh${rail ? " is-rail" : ""}${mobile ? " is-mobile" : ""}${drawer ? " is-drawer" : ""}`}>
      <aside
        ref={side}
        className="sh-side"
        aria-label="Sidebar"
        {...(mobile ? { role: "dialog", "aria-modal": drawer ? true : undefined, "aria-hidden": !drawer } : {})}
      >
        <div className="sh-top">
          <Link href="/" className="sh-brand" title={rail ? "Agentic Sales Team" : undefined}>
            <Image src="/logo-mark.png" alt="" width={30} height={30} />
            <span className="sh-label">Agentic Sales Team</span>
          </Link>
          <button
            type="button"
            className="sh-iconbtn sh-menu-btn"
            aria-label="Close menu"
            onClick={() => setDrawer(false)}
          >
            <Icon name="x" size={19} />
          </button>
          <button
            type="button"
            className="sh-iconbtn sh-collapse"
            aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          >
            <Icon name="panel-left" size={18} />
          </button>
        </div>

        {rail ? (
          <button
            type="button"
            className="sh-item"
            title="Search"
            aria-label="Search"
            onClick={() => {
              setSidebarCollapsed(false);
              window.setTimeout(() => searchRef.current?.focus(), 50);
            }}
          >
            <Icon name="search" size={18} />
          </button>
        ) : (
          <GlobalSearch inputRef={searchRef} />
        )}

        <nav className="sh-nav" aria-label="Main">
          {NAV.map((n) => {
            const active = isNavActive(n.href, path);
            const badge = n.badge ? badgeText(navCounts[n.badge]) : null;
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`sh-item${active ? " is-active" : ""}`}
                aria-current={active ? "page" : undefined}
                title={rail ? n.label : undefined}
              >
                <Icon name={n.icon} size={18} />
                <span className="sh-label">{n.label}</span>
                {badge && <span className="sh-badge">{badge}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="sh-section sh-label">Recent chats</div>
        <div className="sh-chats">
          {data.teams.length === 0 ? (
            <p className="sh-chats-empty sh-label">No chats yet. They appear here once you make a team.</p>
          ) : (
            data.teams.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`sh-item${path === "/chats" && activeTeamId === t.id ? " is-active" : ""}`}
                title={rail ? t.name : undefined}
                onClick={() => {
                  setActiveTeamId(t.id);
                  router.push("/chats");
                }}
              >
                <span className="sh-emoji">{t.icon}</span>
                <span className="sh-label sh-ellipsis">{t.name}</span>
              </button>
            ))
          )}
        </div>

        <div className="sh-bottom">
          <WorkspaceSwitcher rail={rail} />
          <AccountMenu rail={rail} />
        </div>
      </aside>

      {mobile && drawer && <div className="sh-scrim" onClick={() => setDrawer(false)} aria-hidden="true" />}

      <div className="sh-main">
        <header className="sh-head">
          <button
            type="button"
            className="sh-iconbtn sh-menu-btn"
            aria-label="Open menu"
            aria-expanded={drawer}
            onClick={() => setDrawer(true)}
          >
            <Icon name="menu" size={20} />
          </button>
          {title ? <h1 className="sh-title">{title}</h1> : <span />}
          <div className="sh-head-actions">
            <NotificationsBell />
            <Link href="/create" className="lp-btn lp-btn-ink lp-btn-sm sh-add">
              <Icon name="plus" size={16} />
              <span className="sh-add-text">Add agent</span>
            </Link>
          </div>
        </header>
        <main className="sh-content">{children}</main>
      </div>
    </div>
  );
}
