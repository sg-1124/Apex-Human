import { describe, expect, it } from "vitest";
import { keywordIntent, targetIn } from "@/lib/chat/keywords";
import { decodePicker, encodePicker, leadsNamedIn, wantsEveryone } from "@/lib/chat/leadPick";
import { readYesNo } from "@/lib/chat/yesNo";
import { askText, cancelSummary, resultText, startText } from "@/lib/pod/summary";
import { findMentions, splitMentions } from "@/lib/chat/mentions";
import { describeWork, resolve, type ChatAgent } from "@/lib/chat/orchestrate";
import { FIRST_REPLY_MIN_MS, paceReplies } from "@/lib/chat/pace";
import { cleanUserText, lastId, marker, mergeThread, readMarkers, stripMarkers } from "@/lib/chat/thread";

const maya: ChatAgent = { id: "xmaya001", name: "Maya Cruz", capabilities: ["outreach"], paused: false };
const sam: ChatAgent = { id: "xsam0001", name: "Sam Scout", capabilities: ["scrape"], paused: false };
const cara: ChatAgent = { id: "xcara001", name: "Cara Closer", capabilities: ["research", "qualify", "proposal", "match"], paused: false };

describe("markers and threads", () => {
  it("reads and strips markers", () => {
    const t = `Proceed?${marker("approve", "abc")}`;
    expect(readMarkers(t)).toEqual([{ kind: "approve", payload: "abc" }]);
    expect(stripMarkers(t)).toBe("Proceed?");
    expect(cleanUserText("hi ⟦approve:x⟧")).toBe("hi approve:x");
  });
  it("merges stored rows and replaces the matching local message", () => {
    const local = { id: -1, who: "me", text: "hello", createdAt: "", local: true };
    const merged = mergeThread(
      [{ id: 1, who: "x", text: "a", createdAt: "" }, local],
      [
        { id: 3, who: "x", text: "c", createdAt: "" },
        { id: 2, who: "me", text: "hello", createdAt: "" },
        { id: 1, who: "x", text: "a", createdAt: "" },
      ],
    );
    expect(merged.map((m) => m.id)).toEqual([1, 2, 3]);
    expect(lastId(merged)).toBe(3);
  });
});

describe("mentions", () => {
  it("finds agents by first name or full name without spaces", () => {
    expect(findMentions("@maya and @SamScout, also @You", [maya, sam])).toEqual(["xmaya001", "xsam0001"]);
  });
  it("splits text into mention pills", () => {
    expect(splitMentions("hi @Maya!")).toEqual([{ text: "hi " }, { text: "@Maya", mention: true }, { text: "!" }]);
  });
});

describe("keyword intent", () => {
  it("follows status → question → search start → rules", () => {
    expect(keywordIntent("any updates?").capability).toBe("status");
    expect(keywordIntent("how many hot leads do we have?").capability).toBe("chat");
    expect(keywordIntent("@Sam find 30 HR managers in Manila")).toMatchObject({ capability: "scrape", params: { target: 25 } });
    expect(keywordIntent("book meetings with my hot leads").capability).toBe("book-meeting");
    expect(keywordIntent("draft emails for my ready leads").capability).toBe("outreach");
    expect(keywordIntent("score my newest leads").capability).toBe("qualify");
    expect(keywordIntent("hello there").capability).toBe("unknown");
  });
  it("reads a target of 1–25", () => {
    expect(targetIn("find 10 leads")).toBe(10);
    expect(targetIn("no number")).toBeNull();
  });
});

describe("routing", () => {
  const base = { mentioned: [] as string[], lastSpeaker: null, members: [maya, sam], others: [] };
  it("the mentioned agent acts when it can", () => {
    expect(resolve({ ...base, intent: "scrape", mentioned: ["xsam0001"] })).toMatchObject({ type: "act", agentId: "xsam0001", lines: [] });
  });
  it("hands off to a teammate with the hand-off line", () => {
    const r = resolve({ ...base, intent: "scrape", mentioned: ["xmaya001"] });
    expect(r).toMatchObject({ type: "act", agentId: "xsam0001" });
    if (r.type === "act") {
      expect(r.lines[0]).toEqual({
        who: "xmaya001",
        text: "This needs lead scraping. That is the area of @Sam, not mine. I am sending this to them.",
      });
    }
  });
  it("sends to another team when nobody here can", () => {
    const r = resolve({ ...base, intent: "proposal", others: [{ ...cara, teamId: "tx1", teamName: "Closers" }] });
    expect(r).toMatchObject({ type: "act", agentId: "xcara001", teamId: "tx1" });
    if (r.type === "act") expect(r.lines[0].text).toBe("No one on this team does proposal drafting. @Cara does. I am sending this to them.");
  });
  it("says when nobody can, and when a capability is not ready", () => {
    const none = resolve({ ...base, intent: "proposal" });
    expect(none.type === "say" && none.lines[0].text).toBe(
      "No agent can do proposal drafting yet. Create an agent with that capability, and I will send requests to it.",
    );
    const soon = resolve({ ...base, intent: "follow-up" });
    expect(soon.type === "say" && soon.lines[0].text).toBe("Follow-ups isn't available yet, so I'm unable to run it at the moment.");
  });
  it("questions go to the mentioned agent, else the last speaker, else the first member", () => {
    expect(resolve({ ...base, intent: "chat", mentioned: ["xsam0001"] })).toEqual({ type: "chat", agentId: "xsam0001" });
    expect(resolve({ ...base, intent: "chat", lastSpeaker: "xsam0001" })).toEqual({ type: "chat", agentId: "xsam0001" });
    expect(resolve({ ...base, intent: "unknown" })).toEqual({ type: "chat", agentId: "xmaya001" });
  });
  it("skips paused agents", () => {
    const r = resolve({ ...base, intent: "scrape", members: [maya, { ...sam, paused: true }] });
    expect(r.type).toBe("say");
  });
});

describe("any updates", () => {
  it("names the last real job", () => {
    expect(
      describeWork("Maya", ["outreach"], { kind: "outreach", status: "done", error: null, summary: "drafted 3 emails", leadCount: 3 }),
    ).toBe("I've just finished the email drafts: drafted 3 emails.");
    expect(describeWork("Maya", ["outreach"], { kind: "outreach", status: "running", error: null, summary: "", leadCount: 2 })).toBe(
      "I'm drafting the emails right now (2 leads). I'll post here when it's done.",
    );
    expect(describeWork("Maya", ["outreach"], null)).toBe("I haven't run anything yet. I can help with email drafts. Just ask.");
  });
});

describe("yes / no", () => {
  it("reads short answers only", () => {
    expect(readYesNo("yes")).toBe("yes");
    expect(readYesNo("Sure, go ahead!")).toBe("yes");
    expect(readYesNo("no thanks")).toBe("no");
    expect(readYesNo("stop")).toBe("no");
    expect(readYesNo("yes but first tell me how many hot leads we have and who they are")).toBeNull();
    expect(readYesNo("how are you")).toBeNull();
  });
});

describe("lead picking", () => {
  const leads = [
    { id: "a", name: "Ana Lim", company: "Lim Eye Center", score: 82 },
    { id: "b", name: "Ben Cruz", company: "Cruz Dental", score: 64 },
  ];
  it("finds leads by name or company, and 'everyone'", () => {
    expect(leadsNamedIn("write to Ana and Cruz Dental", leads)).toEqual(["a", "b"]);
    expect(leadsNamedIn("write to nobody", leads)).toEqual([]);
    expect(wantsEveryone("reach everyone in the book")).toBe(true);
    expect(wantsEveryone("draft emails for all my leads")).toBe(true);
    expect(wantsEveryone("draft an email")).toBe(false);
  });
  it("round-trips the picker payload", () => {
    expect(decodePicker(encodePicker(leads))).toEqual(leads);
    expect(decodePicker("garbage%")).toEqual([]);
  });
});

describe("ask, result and cancel texts", () => {
  it("asks and starts", () => {
    expect(askText("research", 5)).toBe("I'm ready to research 5 leads. Proceed?");
    expect(askText("outreach", 2, "Ana Lim and Ben Cruz")).toBe("I'm ready to write emails to Ana Lim and Ben Cruz. Proceed?");
    expect(startText("qualify", 3)).toBe("Understood. I'm scoring the leads now (3 leads).");
    expect(startText("qualify", 3, "Score the newest leads.")).toBe("Understood. I'm scoring the leads now (score the newest leads).");
  });
  it("reports results", () => {
    expect(resultText("outreach", "done", { leadIds: ["a", "b"], draftsCreated: 2 }, null)).toBe(
      "I'm done: drafted 2 emails. @You, the drafts are ready for you to review and send.",
    );
    expect(resultText("research", "done", { leadIds: ["a"], researched: 0, failed: 1 }, null)).toContain("I couldn't finish 1 lead");
    expect(resultText("qualify", "failed", null, "Boom.")).toBe("Boom.");
  });
  it("summarises a cancelled run", () => {
    expect(cancelSummary([])).toBe("Okay, stopping now. We hadn't done anything yet, so nothing changed.");
    expect(
      cancelSummary([
        { agentName: "Sam Scout", kind: "scrape", status: "done", result: { leadsFound: 8 } },
        { agentName: "Cara Closer", kind: "research", status: "dismissed", result: null },
      ]),
    ).toBe("Okay, stopping now. Here's a summary of what we did:\n• Sam found 8 leads");
  });
});

describe("pacing", () => {
  it("the first reply never shows sooner than 2 s after sending", () => {
    const [first, second] = paceReplies(["xmaya001", "xmaya001"], 300);
    expect(300 + first.pause + first.typing).toBeGreaterThanOrEqual(FIRST_REPLY_MIN_MS);
    expect(second).toEqual({ pause: 400, typing: 1000 });
    const [late] = paceReplies(["xsam0001"], 5000);
    expect(late).toEqual({ pause: 1000, typing: 2000 });
  });
});
