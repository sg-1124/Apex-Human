"use server";

import { isAIConfigured } from "@/lib/ai/gemini";
import { AUTH_TEXT } from "@/lib/auth/messages";
import { getSession } from "@/lib/auth/session";
import * as store from "./store";
import type { ProductInput } from "./text";

const signedOut = { ok: false as const, error: AUTH_TEXT.unreachable };
const CSV_MAX_CHARS = 2_000_000;

export async function getCatalog(): Promise<store.Catalog & { aiReady: boolean }> {
  const s = await getSession();
  if (!s) return { folders: [], products: [], aiReady: false };
  return { ...(await store.listCatalog(s.userId)), aiReady: isAIConfigured() };
}

export async function newFolder(name: string) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.createFolder(s.userId, name);
}

export async function removeFolder(folderId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.deleteFolder(s.userId, String(folderId));
}

export async function addProduct(input: Partial<ProductInput> & { folderId?: string | null }) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.addProduct(s.userId, input ?? {});
}

export async function editProduct(productId: string, input: Partial<ProductInput> & { folderId?: string | null }) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.updateProduct(s.userId, String(productId), input ?? {});
}

export async function importProductCSV(csvText: string, folderId: string | null) {
  const s = await getSession();
  if (!s) return signedOut;
  const text = String(csvText ?? "");
  if (text.length > CSV_MAX_CHARS) return { ok: false as const, error: "That file is too big. Keep it under 2 MB." };
  return store.importProducts(s.userId, text, folderId ? String(folderId) : null);
}

export async function removeProduct(productId: string) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.deleteProduct(s.userId, String(productId));
}

export async function moveProduct(productId: string, folderId: string | null) {
  const s = await getSession();
  if (!s) return signedOut;
  return store.moveProduct(s.userId, String(productId), folderId ? String(folderId) : null);
}

export async function reembedCatalog() {
  const s = await getSession();
  if (!s) return signedOut;
  if (!isAIConfigured()) return { ok: false as const, error: "The Gemini API key isn't set up yet." };
  return store.reembedProducts(s.userId);
}

export async function findProducts(query: string, k = 8) {
  const s = await getSession();
  if (!s) return [];
  return store.searchProducts(s.userId, String(query ?? ""), Number(k) || 8);
}
