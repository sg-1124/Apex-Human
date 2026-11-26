"use server";

import { AUTH_TEXT } from "@/lib/auth/messages";
import { getSession } from "@/lib/auth/session";
import * as store from "./store";
import type { LeadInput } from "./types";

const signedOut = { ok: false as const, error: AUTH_TEXT.unreachable };
const CSV_MAX_CHARS = 2_000_000;

export async function getWorkbook() {
  const s = await getSession();
  if (!s) return { active: [], pending: [] };
  return store.listWorkbook(s.userId);
}

export async function addLead(input: Partial<LeadInput> & { agentId?: string }) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.addLead(s.userId, input ?? {});
}

export async function importLeadCSV(agentId: string, csvText: string) {
  const s = await getSession();
  if (!s) return signedOut;
  const text = String(csvText ?? "");
  if (text.length > CSV_MAX_CHARS) return { ok: false as const, error: "That file is too big. Keep it under 2 MB." };
  return store.importLeads(s.userId, String(agentId ?? ""), text);
}

export async function setLeadStage(leadId: string, stage: string) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.setStage(s.userId, String(leadId), String(stage));
}

export async function advanceLead(leadId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.advanceLead(s.userId, String(leadId));
}

export async function reviewLeads(ids: string[] | "all", verdict: "accepted" | "dismissed") {
  const s = await getSession();
  if (!s) return signedOut;
  return store.reviewLeads(s.userId, ids === "all" ? "all" : Array.isArray(ids) ? ids : [], verdict);
}

export async function deleteLead(leadId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.deleteLead(s.userId, String(leadId));
}

export async function getLeadDetail(leadId: string) {
  const s = await getSession();
  if (!s) return { matches: [], drafts: [] };
  return store.leadDetail(s.userId, String(leadId));
}
