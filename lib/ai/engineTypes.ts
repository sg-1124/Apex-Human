/** Shared inputs for the AI engines, and helpers to put them in a prompt. Pure. */
import type { LeadResearch } from "@/lib/db/schema";
import { fenceUntrusted } from "./untrusted";

export type EngineAgent = { name: string; role: string; goal: string };

export type EngineLead = {
  name: string;
  title: string;
  company: string;
  email: string;
  profileUrl: string | null;
  platform: string | null;
  fitReason: string;
  research: LeadResearch | null;
};

export type EngineProduct = {
  id: string;
  name: string;
  description: string;
  price: string;
  category: string;
  attributes: Record<string, string>;
};

export function agentBlock(a: EngineAgent, teamGoal = ""): string {
  return [
    `You work as ${a.name}, ${a.role}.`,
    a.goal ? `Your goal: ${a.goal}` : "",
    teamGoal ? `The team's goal: ${teamGoal}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** The lead's details inside an untrusted fence. */
export function leadBlock(l: EngineLead): string {
  const lines = [
    `Name: ${l.name}`,
    l.title && `Title: ${l.title}`,
    l.company && `Company: ${l.company}`,
    l.email ? `Email: ${l.email}` : "Email: (none)",
    l.platform && `Platform: ${l.platform}`,
    l.profileUrl && `Profile: ${l.profileUrl}`,
    l.fitReason && `Why they may fit: ${l.fitReason}`,
    l.research?.summary && `Research summary: ${l.research.summary}`,
    l.research?.priorities?.length && `Priorities: ${l.research.priorities.join("; ")}`,
    l.research?.hooks?.length && `Hooks: ${l.research.hooks.join("; ")}`,
    l.research?.angle && `Angle: ${l.research.angle}`,
  ].filter(Boolean);
  return fenceUntrusted(lines.join("\n"));
}

/** Catalog products, numbered, inside an untrusted fence. */
export function productsBlock(list: EngineProduct[]): string {
  if (list.length === 0) return "(no products)";
  const lines = list.map((p, i) => {
    const attrs = Object.entries(p.attributes ?? {})
      .map(([k, v]) => `${k}: ${v}`)
      .join(", ");
    return [
      `${i + 1}. id=${p.id} | ${p.name}`,
      p.price && `price ${p.price}`,
      p.category && `category ${p.category}`,
      p.description,
      attrs,
    ]
      .filter(Boolean)
      .join(" | ");
  });
  return fenceUntrusted(lines.join("\n"));
}

export function firstName(name: string): string {
  return String(name ?? "").trim().split(/\s+/)[0] || "there";
}

/** Score 1–100 from any number. */
export function clampScore(n: unknown, fallback = 50): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return fallback;
  return Math.max(1, Math.min(100, v));
}

/** score ≥ 75 Hot, 50–74 Warm, 1–49 Cold, 0 not scored. */
export function tierOf(score: number): "Hot" | "Warm" | "Cold" | "Not scored" {
  if (score >= 75) return "Hot";
  if (score >= 50) return "Warm";
  if (score >= 1) return "Cold";
  return "Not scored";
}

export const str = (v: unknown, max = 2000) => String(v ?? "").trim().slice(0, max);
export const strList = (v: unknown, n: number, max = 300) =>
  (Array.isArray(v) ? v : [])
    .map((x) => str(x, max))
    .filter(Boolean)
    .slice(0, n);
