import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { dropReason, readVerdicts } from "@/lib/scrape/gate";
import {
  buildCorpus,
  buildSearches,
  cleanPlan,
  dedupeSources,
  fallbackPlan,
  lacksEmployer,
  normalizeProspects,
  perSearchLimit,
  type Source,
} from "@/lib/scrape/plan";
import { targetOf } from "@/lib/jobs/targets";
import { quotaError } from "@/lib/jobs/limits";

describe("search plan", () => {
  it("LinkedIn named forces fit mode", () => {
    const p = cleanPlan({ mode: "intent", queries: ["a", "b"], roles: [], platform: "none" }, "find CFOs on LinkedIn");
    expect(p.mode).toBe("fit");
    expect(p.platform).toBe("linkedin");
  });
  it("falls back to one intent query with no AI", () => {
    expect(fallbackPlan("virtual assistant in Texas")).toEqual({
      mode: "intent",
      queries: ["virtual assistant in Texas looking to buy recommendations"],
      roles: [],
      platform: null,
    });
  });
  it("falls back to LinkedIn for a job role at a kind of company", () => {
    expect(fallbackPlan("find F&A managers at GCC in Manila")).toEqual({
      mode: "fit",
      queries: ["GCC in Manila"],
      roles: ["F&A managers"],
      platform: "linkedin",
    });
  });
  it("keeps at most 3 queries", () => {
    expect(cleanPlan({ mode: "fit", queries: ["a", "b", "c", "d"], roles: ["x"] }, "x").queries).toHaveLength(3);
  });
});

describe("searches", () => {
  it("per-search limit is max(4, min(target, 8))", () => {
    expect(perSearchLimit(1)).toBe(4);
    expect(perSearchLimit(6)).toBe(6);
    expect(perSearchLimit(25)).toBe(8);
  });
  it("fit mode searches LinkedIn people and companies", () => {
    const s = buildSearches({ mode: "fit", queries: ["GCC Manila"], roles: ["F&A Manager"], platform: null }, 10);
    expect(s.map((x) => x.query)).toEqual([
      'site:linkedin.com/in "F&A Manager" GCC Manila',
      "site:linkedin.com/company GCC Manila",
    ]);
    expect(s[0].tbs).toBeUndefined();
  });
  it("intent mode searches Facebook and Reddit from the past month, at most 6", () => {
    const s = buildSearches({ mode: "intent", queries: ["a", "b", "c"], roles: [], platform: null }, 10);
    expect(s).toHaveLength(6);
    expect(s[0]).toEqual({ query: "site:facebook.com a", limit: 8, tbs: "qdr:m" });
    expect(s[1].query).toBe("site:reddit.com a");
  });
  it("only the named platform in intent mode", () => {
    const s = buildSearches({ mode: "intent", queries: ["a"], roles: [], platform: "reddit" }, 10);
    expect(s.map((x) => x.query)).toEqual(["site:reddit.com a"]);
  });
});

describe("sources and prospects", () => {
  const sources: Source[] = dedupeSources([
    { url: "https://www.linkedin.com/in/ana-cruz", title: "Ana Cruz - F&A Manager - Acme GCC", description: "Email ana@acme.test" },
    { url: "https://www.linkedin.com/in/ana-cruz/", title: "dupe", description: "" },
    { url: "javascript:alert(1)", title: "bad", description: "" },
    { url: "https://www.linkedin.com/in/bob", title: "Bob - Freelance", description: "" },
  ]);
  const corpus = buildCorpus(sources, (s) => `<untrusted>${s}</untrusted>`);

  it("dedupes and keeps only http(s)", () => {
    expect(sources.map((s) => s.url)).toEqual(["https://www.linkedin.com/in/ana-cruz", "https://www.linkedin.com/in/bob"]);
  });
  it("keeps real URLs, real emails and real employers only", () => {
    const out = normalizeProspects(
      [
        { name: "Ana Cruz", title: "F&A Manager", company: "Acme GCC", email: "ana@acme.test", profileUrl: "https://www.linkedin.com/in/ana-cruz", fit: "Leads finance at a GCC." },
        { name: "Made Up", title: "", company: "X", email: "", profileUrl: "https://example.com/invented", fit: "" },
        { name: "Bob", title: "", company: "Freelance", email: "", profileUrl: "https://www.linkedin.com/in/bob", fit: "" },
        { name: "Ana Cruz", title: "", company: "Acme GCC", email: "guess@acme.test", profileUrl: "https://www.linkedin.com/in/ana-cruz/", fit: "" },
      ],
      sources,
      corpus,
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ name: "Ana Cruz", email: "ana@acme.test", platform: "LinkedIn" });
  });
  it("never keeps an email that is not in the source text", () => {
    const out = normalizeProspects(
      [{ name: "Ana", title: "", company: "Acme", email: "invented@acme.test", profileUrl: "https://www.linkedin.com/in/ana-cruz", fit: "" }],
      sources,
      corpus,
    );
    expect(out[0].email).toBe("");
  });
  it("a LinkedIn person needs a real employer", () => {
    expect(lacksEmployer({ profileUrl: "https://linkedin.com/in/x", company: "Self-employed" })).toBe(true);
    expect(lacksEmployer({ profileUrl: "https://linkedin.com/in/x", company: "Acme" })).toBe(false);
    expect(lacksEmployer({ profileUrl: "https://facebook.com/groups/x", company: "" })).toBe(false);
  });
});

describe("gate", () => {
  it("intent drops sellers and job seekers; fit drops competitors; no answer keeps it", () => {
    expect(dropReason("intent", { role: "seller", competitor: false })).toBe("Seller");
    expect(dropReason("intent", { role: "job_seeker", competitor: false })).toBe("Job seeker");
    expect(dropReason("intent", { role: "buyer", competitor: true })).toBeNull();
    expect(dropReason("fit", { role: "seller", competitor: true })).toBe("Competitor");
    expect(dropReason("fit", null)).toBeNull();
  });
  it("reads one verdict per numbered source; missing ones stay open", () => {
    const v = readVerdicts(
      [
        { n: 2, role: "seller", competitor: true },
        { n: 9, role: "buyer", competitor: false },
        { n: 1, role: "weird", competitor: "yes" },
      ],
      3,
    );
    expect(v).toEqual([{ role: "other", competitor: false }, { role: "seller", competitor: true }, null]);
  });
});

describe("search limits", () => {
  it("target is 1–25, default 10; the 21st search is refused", () => {
    expect(targetOf(undefined)).toBe(10);
    expect(targetOf(40)).toBe(25);
    expect(targetOf(0)).toBe(1);
    expect(quotaError("scrape", 20)).toBe("You've reached today's limit of 20 lead searches. Try again tomorrow.");
  });
});
