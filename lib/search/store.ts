import "server-only";
import { and, eq, ilike, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { leads, products } from "@/lib/db/schema";

export type SearchHits = {
  leads: { id: string; name: string; company: string; review: string }[];
  products: { id: string; name: string; category: string; folderId: string | null }[];
};

/** Leads (name, company, email) and products (name, category), 5 each, by keyword. */
export async function searchWorkspace(workspaceId: string, raw: string): Promise<SearchHits> {
  const q = String(raw ?? "").trim().slice(0, 100);
  if (!db || q.length < 2) return { leads: [], products: [] };
  const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const [l, p] = await Promise.all([
    db
      .select({ id: leads.id, name: leads.name, company: leads.company, review: leads.review })
      .from(leads)
      .where(
        and(
          eq(leads.userId, workspaceId),
          inArray(leads.review, ["accepted", "pending"]),
          or(ilike(leads.name, like), ilike(leads.company, like), ilike(leads.email, like)),
        ),
      )
      .limit(5),
    db
      .select({ id: products.id, name: products.name, category: products.category, folderId: products.folderId })
      .from(products)
      .where(and(eq(products.userId, workspaceId), or(ilike(products.name, like), ilike(products.category, like))))
      .limit(5),
  ]);
  return { leads: l, products: p };
}
