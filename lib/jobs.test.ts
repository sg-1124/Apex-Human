import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { cleanMatches } from "@/lib/ai/match";
import { outreachFallback, tidyDraft, TEMPLATE_MARK } from "@/lib/ai/outreach";
import { cleanProductsUsed, proposalFallback } from "@/lib/ai/proposal";
import { qualifyFallback } from "@/lib/ai/qualify";
import { ASSESS_OPEN } from "@/lib/ai/assess";
import { tierOf, clampScore, type EngineLead, type EngineProduct } from "@/lib/ai/engineTypes";
import { isCronRequest } from "@/lib/cron/auth";
import { copyText, draftMatches, mailtoLink, toLine } from "@/lib/emails/mailto";
import { UserFacingError, userMessageOf } from "@/lib/jobs/errors";
import { LIMIT_TEXT, batchOf, quotaError, quotaOf } from "@/lib/jobs/limits";
import { DeadlineError, withDeadline } from "@/lib/jobs/runtime";
import { jobSummary, runToast } from "@/lib/jobs/summary";
import { ensureFitReason, oneLineFit } from "@/lib/leads/fit";
import { createStepLog, MAX_STEP_ITEMS, type Step } from "@/lib/scrape/steps";

const lead = (over: Partial<EngineLead> = {}): EngineLead => ({
  name: "Ana Cruz",
  title: "Clinic Manager",
  company: "Acme Clinic",
  email: "ana@acme.test",
  profileUrl: null,
  platform: null,
  fitReason: "",
  research: null,
  ...over,
});

const product = (id: string, name: string): EngineProduct => ({
  id,
  name,
  description: "",
  price: "$10",
  category: "",
  attributes: {},
});

describe("daily limits", () => {
  it("allows run 100 and refuses run 101 with the exact text", () => {
    expect(quotaError("research", 99)).toBeNull();
    expect(quotaError("outreach", 100)).toBe("You've reached today's limit of 100 runs. Try again tomorrow.");
  });
  it("counts searches on their own limit of 20", () => {
    expect(quotaOf("scrape")).toBe("searches");
    expect(quotaError("scrape", 19)).toBeNull();
    expect(quotaError("scrape", 20)).toBe(LIMIT_TEXT.searches);
  });
  it("picks 5 leads by default and never more than 25", () => {
    expect(batchOf(undefined)).toBe(5);
    expect(batchOf(20)).toBe(20);
    expect(batchOf(99)).toBe(25);
    expect(batchOf(-3)).toBe(5);
  });
});

describe("errors and time limits", () => {
  it("shows user-facing errors as is and hides others", () => {
    expect(userMessageOf(new UserFacingError("Add products first."), "proposal")).toBe("Add products first.");
    expect(userMessageOf(new Error("HTTP 500 secret detail"), "research")).toBe("Lead research failed. Please try again.");
  });
  it("withDeadline rejects slow work", async () => {
    await expect(withDeadline(new Promise((r) => setTimeout(r, 50)), 5)).rejects.toBeInstanceOf(DeadlineError);
    await expect(withDeadline(Promise.resolve(7), 50)).resolves.toBe(7);
  });
});

describe("cron password", () => {
  afterEach(() => {
    delete process.env.CRON_SECRET;
  });
  it("refuses every call when CRON_SECRET is not set", () => {
    delete process.env.CRON_SECRET;
    expect(isCronRequest("Bearer anything")).toBe(false);
    expect(isCronRequest(null)).toBe(false);
  });
  it("accepts only the exact Bearer value", () => {
    process.env.CRON_SECRET = "abc123";
    expect(isCronRequest("Bearer abc123")).toBe(true);
    expect(isCronRequest("Bearer abc124")).toBe(false);
    expect(isCronRequest("abc123")).toBe(false);
  });
});

describe("step log", () => {
  it("writes in order and caps items at 8", async () => {
    const writes: Step[][] = [];
    const log = createStepLog(async (s) => {
      writes.push(s);
    });
    log.start("pick", "Picking leads");
    for (let i = 0; i < 10; i++) log.item("pick", { title: `L${i}`, meta: "", kind: "source" });
    log.done("pick", "Picked 10 leads");
    await log.flush();
    const last = writes[writes.length - 1];
    expect(last[0]).toMatchObject({ id: "pick", status: "done", label: "Picked 10 leads", more: 2 });
    expect(last[0].items).toHaveLength(MAX_STEP_ITEMS);
    expect(writes[0][0].status).toBe("active");
  });
});

describe("engines: pure parts", () => {
  it("qualify without AI scores 60 with an email, else 45", () => {
    expect(qualifyFallback(lead()).score).toBe(60);
    expect(qualifyFallback(lead({ email: "" })).score).toBe(45);
  });
  it("assess fails open at 50 and keeps the fit reason", () => {
    expect(ASSESS_OPEN).toMatchObject({ accept: true, score: 50, failedOpen: true, reason: "" });
  });
  it("tiers and scores", () => {
    expect(tierOf(80)).toBe("Hot");
    expect(tierOf(50)).toBe("Warm");
    expect(tierOf(10)).toBe("Cold");
    expect(tierOf(0)).toBe("Not scored");
    expect(clampScore(140)).toBe(100);
    expect(clampScore("x", 50)).toBe(50);
  });
  it("match keeps only offered products, once each", () => {
    const offered = [product("p1", "A"), product("p2", "B")];
    const out = cleanMatches(
      [
        { productId: "p2", score: 60, reason: "ok" },
        { productId: "zzz", score: 99, reason: "made up" },
        { productId: "p1", score: 90, reason: "good" },
        { productId: "p1", score: 10, reason: "dupe" },
      ],
      offered,
    );
    expect(out.map((m) => m.productId)).toEqual(["p1", "p2"]);
  });
  it("proposal keeps only real catalog names", () => {
    const cat = [product("p1", "Logo Design"), product("p2", "SEO Audit")];
    expect(cleanProductsUsed(["logo design", "Free Website", "SEO Audit"], cat)).toEqual(["Logo Design", "SEO Audit"]);
    expect(proposalFallback(lead(), cat).productsUsed).toEqual(["Logo Design", "SEO Audit"]);
  });
  it("outreach drafts have no exclamation marks and are signed", () => {
    const t = tidyDraft("Dear Ana,\n\nGreat news!! We can help!\n", "Maya", true);
    expect(t).not.toContain("!");
    expect(t.endsWith("Maya")).toBe(true);
    expect(tidyDraft("Hi Ana, quick note!", "Maya", false)).toBe("Hi Ana, quick note.");
  });
  it("outreach fallback is a marked template, a DM when there is no email", () => {
    const agent = { name: "Maya", role: "Writer", goal: "" };
    expect(outreachFallback(agent, lead()).body).toContain(TEMPLATE_MARK);
    expect(outreachFallback(agent, lead()).body.startsWith("Dear Ana,")).toBe(true);
    expect(outreachFallback(agent, lead({ email: "" })).body.startsWith("Hi Ana")).toBe(true);
  });
});

describe("fit reason", () => {
  it("is one line under 20 words, only where empty", () => {
    expect(ensureFitReason("Already set", "New reason.")).toBeNull();
    expect(ensureFitReason("", "Runs a busy clinic. Second sentence.")).toBe("Runs a busy clinic.");
    const long = oneLineFit(Array.from({ length: 30 }, (_, i) => `w${i}`).join(" "));
    expect(long.split(" ").length).toBeLessThan(20);
  });
});

describe("emails", () => {
  it("builds a mailto link with subject and body", () => {
    const link = mailtoLink("ana@acme.test", "Hello there", "Line 1\nLine 2");
    expect(link).toBe("mailto:ana@acme.test?subject=Hello%20there&body=Line%201%0ALine%202");
    expect(mailtoLink("", "s", "b")).toBe("");
  });
  it("copy text, to-line and search", () => {
    expect(copyText("Hi", "Body", true)).toBe("Subject: Hi\n\nBody");
    expect(copyText("Hi", "Body", false)).toBe("Body");
    expect(toLine({ leadName: "Ana", company: "Acme", email: "", platform: "LinkedIn" })).toBe("To Ana · Acme · LinkedIn DM");
    const d = { leadName: "Ana", company: "Acme", email: "a@b.c", subject: "Hello", body: "About SEO" };
    expect(draftMatches(d, "seo")).toBe(true);
    expect(draftMatches(d, "zzz")).toBe(false);
  });
});

describe("job summaries", () => {
  it("says what a run did", () => {
    expect(jobSummary("outreach", { draftsCreated: 3, failed: 1 })).toBe("Drafted 3 emails · 1 failed");
    expect(jobSummary("research", { researched: 1 })).toBe("Researched 1 lead");
    expect(runToast({ kind: "outreach", status: "done", result: { draftsCreated: 2 }, error: null }).text).toBe(
      "Drafted 2 emails. Open them in Emails.",
    );
    expect(runToast({ kind: "qualify", status: "failed", result: null, error: "Boom." })).toEqual({ text: "Boom.", kind: "error" });
    expect(runToast({ kind: "qualify", status: "done", result: { qualified: 0, failed: 2 }, error: null }).kind).toBe("error");
  });
});
