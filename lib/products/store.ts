import "server-only";
import { and, asc, cosineDistance, eq, ilike, isNotNull, isNull, or, sql } from "drizzle-orm";
import { aiEmbed, aiEmbedBatch } from "@/lib/ai/gemini";
import { db } from "@/lib/db";
import { productFolders, products } from "@/lib/db/schema";
import { cleanProduct, embeddingText, mergeHits, readProductCSV, type ProductInput } from "./text";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const NO_DB = "The app's storage isn't connected.";

export type FolderRow = { id: string; name: string };
export type ProductRow = {
  id: string;
  folderId: string | null;
  name: string;
  description: string;
  price: string;
  category: string;
  attributes: Record<string, string>;
  understood: boolean;
};
export type Catalog = { folders: FolderRow[]; products: ProductRow[] };

const productCols = {
  id: products.id,
  folderId: products.folderId,
  name: products.name,
  description: products.description,
  price: products.price,
  category: products.category,
  attributes: products.attributes,
  understood: sql<boolean>`${products.embedding} is not null`,
};

export async function listCatalog(workspaceId: string): Promise<Catalog> {
  if (!db) return { folders: [], products: [] };
  const [f, p] = await Promise.all([
    db
      .select({ id: productFolders.id, name: productFolders.name })
      .from(productFolders)
      .where(eq(productFolders.userId, workspaceId))
      .orderBy(asc(productFolders.createdAt)),
    db.select(productCols).from(products).where(eq(products.userId, workspaceId)).orderBy(asc(products.createdAt)),
  ]);
  return { folders: f, products: p };
}

/** The folder id when it belongs to this workspace; null for Unfiled; undefined when it is not ours. */
async function ownFolder(workspaceId: string, folderId: string | null | undefined): Promise<string | null | undefined> {
  if (!folderId) return null;
  if (!db) return undefined;
  if (!/^[0-9a-f-]{36}$/i.test(folderId)) return undefined;
  const [row] = await db
    .select({ id: productFolders.id })
    .from(productFolders)
    .where(and(eq(productFolders.userId, workspaceId), eq(productFolders.id, folderId)))
    .limit(1);
  return row ? row.id : undefined;
}

export async function createFolder(workspaceId: string, rawName: string): Promise<Result<{ folder: FolderRow }>> {
  if (!db) return { ok: false, error: NO_DB };
  const name = String(rawName ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (!name) return { ok: false, error: "Give the folder a name." };
  const [row] = await db
    .insert(productFolders)
    .values({ userId: workspaceId, name })
    .returning({ id: productFolders.id, name: productFolders.name });
  return { ok: true, folder: row };
}

/** Deletes the folder. Its products move to Unfiled. */
export async function deleteFolder(workspaceId: string, folderId: string): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  const id = await ownFolder(workspaceId, folderId);
  if (!id) return { ok: false, error: "This folder was deleted or the link is wrong." };
  await db.update(products).set({ folderId: null }).where(and(eq(products.userId, workspaceId), eq(products.folderId, id)));
  await db.delete(productFolders).where(and(eq(productFolders.userId, workspaceId), eq(productFolders.id, id)));
  return { ok: true };
}

/** Saves products with their embeddings. A product whose embedding fails is saved with none. */
async function saveProducts(workspaceId: string, list: ProductInput[], folderId: string | null): Promise<ProductRow[]> {
  if (!db || list.length === 0) return [];
  const vectors = await aiEmbedBatch(list.map(embeddingText), "RETRIEVAL_DOCUMENT");
  return db
    .insert(products)
    .values(
      list.map((p, i) => ({
        userId: workspaceId,
        folderId,
        name: p.name,
        description: p.description,
        price: p.price,
        category: p.category,
        attributes: p.attributes,
        embedding: vectors[i],
      })),
    )
    .returning(productCols);
}

export async function addProduct(
  workspaceId: string,
  input: Partial<ProductInput> & { folderId?: string | null },
): Promise<Result<{ product: ProductRow }>> {
  if (!db) return { ok: false, error: NO_DB };
  const p = cleanProduct({ ...input, attributes: input?.attributes ?? {} });
  if (!p) return { ok: false, error: "A product name is required." };
  const folderId = await ownFolder(workspaceId, input?.folderId ?? null);
  if (folderId === undefined) return { ok: false, error: "That folder was deleted. Pick another one." };
  const [row] = await saveProducts(workspaceId, [p], folderId);
  return { ok: true, product: row };
}

export async function importProducts(
  workspaceId: string,
  csvText: string,
  rawFolderId: string | null,
): Promise<Result<{ added: number; understood: number; skipped: number; tooMany: boolean }>> {
  if (!db) return { ok: false, error: NO_DB };
  const folderId = await ownFolder(workspaceId, rawFolderId);
  if (folderId === undefined) return { ok: false, error: "That folder was deleted. Pick another one." };
  const { products: list, skipped, tooMany } = readProductCSV(String(csvText ?? ""));
  if (list.length === 0) return { ok: false, error: "No products found. The file needs a header row with a name column." };
  const rows = await saveProducts(workspaceId, list, folderId);
  return { ok: true, added: rows.length, understood: rows.filter((r) => r.understood).length, skipped, tooMany };
}

/**
 * Saves changes to a product (name, category, price, description, folder). Extra details are kept.
 * The AI re-reads it; if that fails, it is saved with no embedding and found by keyword.
 */
export async function updateProduct(
  workspaceId: string,
  productId: string,
  input: Partial<ProductInput> & { folderId?: string | null },
): Promise<Result<{ product: ProductRow }>> {
  if (!db) return { ok: false, error: NO_DB };
  const [current] = await db
    .select({ attributes: products.attributes })
    .from(products)
    .where(and(eq(products.userId, workspaceId), eq(products.id, String(productId))))
    .limit(1);
  if (!current) return { ok: false, error: "This product was deleted. Refresh the page." };
  const p = cleanProduct({ ...input, attributes: current.attributes ?? {} });
  if (!p) return { ok: false, error: "A product name is required." };
  const folderId = await ownFolder(workspaceId, input?.folderId ?? null);
  if (folderId === undefined) return { ok: false, error: "That folder was deleted. Pick another one." };
  const [vector] = await aiEmbedBatch([embeddingText(p)], "RETRIEVAL_DOCUMENT");
  const [row] = await db
    .update(products)
    .set({
      name: p.name,
      description: p.description,
      price: p.price,
      category: p.category,
      folderId,
      embedding: vector,
    })
    .where(and(eq(products.userId, workspaceId), eq(products.id, String(productId))))
    .returning(productCols);
  return { ok: true, product: row };
}

export async function deleteProduct(workspaceId: string, productId: string): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  await db.delete(products).where(and(eq(products.userId, workspaceId), eq(products.id, String(productId))));
  return { ok: true };
}

export async function moveProduct(workspaceId: string, productId: string, rawFolderId: string | null): Promise<Result> {
  if (!db) return { ok: false, error: NO_DB };
  const folderId = await ownFolder(workspaceId, rawFolderId);
  if (folderId === undefined) return { ok: false, error: "That folder was deleted. Pick another one." };
  await db
    .update(products)
    .set({ folderId })
    .where(and(eq(products.userId, workspaceId), eq(products.id, String(productId))));
  return { ok: true };
}

/** Embeds the products that have no embedding yet (for example after the AI key is added). */
export async function reembedProducts(workspaceId: string): Promise<Result<{ fixed: number; left: number }>> {
  if (!db) return { ok: false, error: NO_DB };
  const todo = await db
    .select({
      id: products.id,
      name: products.name,
      description: products.description,
      category: products.category,
      attributes: products.attributes,
    })
    .from(products)
    .where(and(eq(products.userId, workspaceId), isNull(products.embedding)))
    .limit(500);
  const vectors = await aiEmbedBatch(todo.map(embeddingText), "RETRIEVAL_DOCUMENT");
  let fixed = 0;
  for (let i = 0; i < todo.length; i++) {
    if (!vectors[i]) continue;
    await db
      .update(products)
      .set({ embedding: vectors[i] })
      .where(and(eq(products.userId, workspaceId), eq(products.id, todo[i].id)));
    fixed++;
  }
  return { ok: true, fixed, left: todo.length - fixed };
}

export type ProductHit = ProductRow & { via: "meaning" | "keyword" };

/**
 * The k products that best fit a query: closest by meaning (cosine), then keyword matches
 * (which also find products with no embedding). Works with no AI key, by keyword only.
 */
export async function searchProducts(workspaceId: string, query: string, k = 8): Promise<ProductHit[]> {
  if (!db) return [];
  const q = String(query ?? "").trim().slice(0, 1000);
  if (!q) return [];
  const limit = Math.max(1, Math.min(50, k));

  const vec = await aiEmbed(q, "RETRIEVAL_QUERY");
  const semantic = vec
    ? await db
        .select(productCols)
        .from(products)
        .where(and(eq(products.userId, workspaceId), isNotNull(products.embedding)))
        .orderBy(cosineDistance(products.embedding, vec))
        .limit(limit)
    : [];

  const words = q
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3)
    .slice(0, 8);
  const terms = words.length ? words : [q.toLowerCase()];
  const like = (w: string) => `%${w.replace(/[%_\\]/g, "\\$&")}%`;
  const keyword = await db
    .select(productCols)
    .from(products)
    .where(
      and(
        eq(products.userId, workspaceId),
        or(
          ...terms.flatMap((w) => [
            ilike(products.name, like(w)),
            ilike(products.description, like(w)),
            ilike(products.category, like(w)),
            sql`${products.attributes}::text ilike ${like(w)}`,
          ]),
        ),
      ),
    )
    .limit(limit);

  return mergeHits<ProductHit>(
    semantic.map((p) => ({ ...p, via: "meaning" as const })),
    keyword.map((p) => ({ ...p, via: "keyword" as const })),
    limit,
  );
}
