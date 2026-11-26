"use server";

import { AUTH_TEXT } from "@/lib/auth/messages";
import { getSession } from "@/lib/auth/session";
import * as store from "./store";

const signedOut = { ok: false as const, error: AUTH_TEXT.unreachable };

export async function getDrafts(): Promise<store.DraftRow[]> {
  const s = await getSession();
  if (!s) return [];
  return store.listDrafts(s.userId);
}

export async function markSent(draftId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.markDraftSent(s.userId, String(draftId));
}

export async function discardDraft(draftId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.discardDraft(s.userId, String(draftId));
}

export async function clearSent() {
  const s = await getSession();
  if (!s) return signedOut;
  return store.clearSentDrafts(s.userId);
}
