"use server";

import { getSession } from "@/lib/auth/session";
import { searchWorkspace, type SearchHits } from "./store";

export async function searchLeadsAndProducts(q: string): Promise<SearchHits> {
  const s = await getSession();
  if (!s) return { leads: [], products: [] };
  return searchWorkspace(s.userId, String(q ?? ""));
}
