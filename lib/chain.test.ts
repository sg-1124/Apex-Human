import { describe, expect, it } from "vitest";
import type { ChatAgent } from "@/lib/chat/orchestrate";
import { doneLine, failedStop, finalLine, handoffLine, nextStep } from "@/lib/pod/chain";

const a = (id: string, name: string, caps: string[], paused = false): ChatAgent => ({ id, name, capabilities: caps, paused });
const sam = a("sam", "Sam Scout", ["scrape"]);
const pat = a("pat", "Pat Assessor", ["assess"]);
const theo = a("theo", "Theo Researcher", ["research"]);
const cara = a("cara", "Cara Closer", ["research", "qualify", "proposal", "match"]);
const maya = a("maya", "Maya Writer", ["outreach"]);

describe("next step", () => {
  const team = [sam, pat, theo, cara, maya];
  it("follows scrape → assess → research → qualify → match → outreach → proposal", () => {
    expect(nextStep("scrape", team, "sam", false)).toEqual({ type: "next", kind: "assess", agentId: "pat" });
    expect(nextStep("assess", team, "pat", false)).toEqual({ type: "next", kind: "research", agentId: "theo" });
    expect(nextStep("research", team, "theo", false)).toEqual({ type: "next", kind: "qualify", agentId: "cara" });
    expect(nextStep("qualify", team, "cara", false)).toEqual({ type: "next", kind: "match", agentId: "cara" });
    expect(nextStep("match", team, "cara", false)).toEqual({ type: "next", kind: "outreach", agentId: "maya" });
    expect(nextStep("outreach", team, "maya", false)).toEqual({ type: "next", kind: "proposal", agentId: "cara" });
    expect(nextStep("proposal", team, "cara", false)).toEqual({ type: "end" });
  });
  it("prefers the same agent when it covers the next step", () => {
    expect(nextStep("research", [theo, cara], "cara", false)).toEqual({ type: "next", kind: "qualify", agentId: "cara" });
  });
  it("skips steps nobody covers, and paused agents", () => {
    expect(nextStep("assess", [sam, pat, maya], "pat", false)).toEqual({ type: "next", kind: "outreach", agentId: "maya" });
    expect(nextStep("assess", [sam, pat, { ...maya, paused: true }], "pat", false)).toEqual({ type: "end" });
  });
  it("asks the owner to review when there is no Assessor", () => {
    expect(nextStep("scrape", [sam, maya], "sam", false)).toEqual({ type: "manualReview" });
    expect(nextStep("scrape", [sam], "sam", false)).toEqual({ type: "manualReview" });
  });
  it("skips matching and stops before proposals with an empty catalog", () => {
    expect(nextStep("qualify", [cara, maya], "cara", true)).toEqual({ type: "next", kind: "outreach", agentId: "maya" });
    expect(nextStep("outreach", [cara, maya], "maya", true)).toEqual({ type: "noCatalog" });
  });
});

describe("chain texts", () => {
  it("hands off", () => {
    expect(handoffLine("research", false, "Theo Researcher")).toBe("@Theo, please do the research.");
    expect(handoffLine("match", true, "Cara")).toBe("Next, I'll do the matching.");
  });
  it("says what was done, and the final action", () => {
    expect(doneLine("scrape", null, 8)).toBe("I found 8 new leads.");
    expect(doneLine("assess", { accepted: 6, dismissed: 2 }, 6)).toBe("I reviewed the new leads: 6 accepted, 2 dismissed.");
    expect(finalLine("proposal", { proposalsCreated: 3 })).toBe("@You, the proposals are ready for you to review and send.");
    expect(finalLine("outreach", { draftsCreated: 2 })).toBe("@You, the drafts are ready for you to review and send.");
    expect(failedStop(2)).toBe("@You, I couldn't finish 2 leads because of an error. I stopped the chain here.");
  });
});
