/** Header titles and sidebar active states (docs/02-sitemap.md §5). Pure. */

export function headerTitle(path: string): string {
  if (path === "/" || path.startsWith("/chats")) return "";
  if (path.startsWith("/dashboard")) return "Dashboard";
  if (path.startsWith("/teams/")) return "Team details";
  if (path.startsWith("/agents/")) return "Agent details";
  if (path === "/agents") return "Agents";
  if (path.startsWith("/calendar")) return "Calendar";
  if (path.startsWith("/settings")) return "Settings";
  if (path.startsWith("/leads")) return "Leads";
  if (path.startsWith("/emails")) return "Emails";
  if (path.startsWith("/products")) return "Products";
  return "";
}

/** Dashboard is also active on team and agent pages. */
export function isNavActive(href: string, path: string): boolean {
  if (href === "/") return path === "/";
  if (href === "/dashboard") return path === "/dashboard" || path.startsWith("/teams/") || path.startsWith("/agents");
  return path === href || path.startsWith(`${href}/`);
}

/** Sidebar badge text: hidden at 0, capped at "99+". */
export function badgeText(n: number): string | null {
  if (!n || n < 0) return null;
  return n > 99 ? "99+" : String(n);
}

export function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** First letter of the first two words. */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}
