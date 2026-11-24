const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export const MAX_WORKSPACES = 10;
export const MAX_WORKSPACE_NAME = 80;

/** Trims a workspace name and returns an error message when it isn't allowed. */
export function checkWorkspaceName(raw: string): { name: string; error?: string } {
  const name = (raw ?? "").trim();
  if (!name) return { name, error: "Enter a workspace name." };
  if (name.length > MAX_WORKSPACE_NAME) return { name, error: "Keep the name under 80 characters." };
  return { name };
}
