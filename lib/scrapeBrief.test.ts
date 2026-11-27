import { describe, expect, it } from "vitest";
import {
  ANYWHERE,
  briefFromMessage,
  decodeBrief,
  decodeCard,
  EMPTY_BRIEF,
  encodeBrief,
  encodeCard,
  instructionOf,
  LOOK_FOR_MORE_RE,
  missing,
  readTypedAnswer,
  readyText,
  widen,
  withDefaults,
} from "@/lib/chat/scrapeBrief";

const P = { titles: "", industry: "", geo: "", target: null };

describe("first brief from a request", () => {
  it("uses what the AI read", () => {
    expect(briefFromMessage("find HR managers at hospitals in Manila", { titles: "HR managers", industry: "hospitals", geo: "Manila", target: 10 })).toMatchObject({
      what: "HR managers at hospitals",
      where: "Manila",
      count: 10,
    });
  });
  it("reads the request itself without AI", () => {
    expect(briefFromMessage("@Sam find 30 clinic owners in Makati, Manila", P)).toMatchObject({ what: "clinic owners", where: "Makati, Manila", count: null });
  });
  it("never guesses the buyer", () => {
    expect(briefFromMessage("find leads", P).what).toBe("");
    expect(briefFromMessage("find me some new leads", P).what).toBe("");
  });
});

describe("what is missing", () => {
  it("asks product only with more than one product", () => {
    expect(missing(EMPTY_BRIEF, 1)).toEqual(["what", "where", "count"]);
    expect(missing(EMPTY_BRIEF, 3)).toEqual(["product", "what", "where", "count"]);
  });
  it("after 2 asks fills where, count and product, but never what", () => {
    const b = withDefaults({ ...EMPTY_BRIEF, asks: 2 });
    expect(b).toMatchObject({ where: ANYWHERE, count: 10, product: "Any product", what: "" });
    expect(missing(b, 3)).toEqual(["what"]);
  });
  it("reads typed answers", () => {
    expect(readTypedAnswer("15", EMPTY_BRIEF, ["count"]).count).toBe(15);
    expect(readTypedAnswer("dentists", EMPTY_BRIEF, ["what", "where", "count"]).what).toBe("dentists");
    expect(readTypedAnswer("Cebu", { ...EMPTY_BRIEF, what: "x" }, ["where", "count"]).where).toBe("Cebu");
    expect(readTypedAnswer("anywhere", { ...EMPTY_BRIEF, what: "x" }, ["where"]).where).toBe(ANYWHERE);
  });
});

describe("texts", () => {
  const b = { ...EMPTY_BRIEF, what: "HR managers at hospitals", where: "Manila", count: 10, product: "Payroll App", productDesc: "Runs payroll" };
  it("builds the engine instruction", () => {
    expect(instructionOf(b)).toBe("HR managers at hospitals. Selling: Payroll App (Runs payroll). Location: Manila.");
  });
  it("asks to proceed with the brief", () => {
    expect(readyText(b)).toBe(
      "I'm ready to search:\n• For: Payroll App\n• Looking for: HR managers at hospitals\n• Where: Manila\n• How many: 10 leads\nProceed?",
    );
  });
});

describe("wider search", () => {
  it("widens the place to its last part, then anywhere, then doubles the count", () => {
    const b = { ...EMPTY_BRIEF, what: "x", where: "Makati, Manila", count: 10 };
    const w1 = widen(b)!;
    expect(w1.brief.where).toBe("Manila");
    const w2 = widen(w1.brief)!;
    expect(w2.brief.where).toBe(ANYWHERE);
    const w3 = widen(w2.brief)!;
    expect(w3.brief.count).toBe(20);
    expect(widen({ ...w3.brief, count: 25 })).toBeNull();
  });
  it("knows 'look for more'", () => {
    expect(LOOK_FOR_MORE_RE.test("look for more")).toBe(true);
    expect(LOOK_FOR_MORE_RE.test("find more leads please")).toBe(true);
    expect(LOOK_FOR_MORE_RE.test("find HR managers")).toBe(false);
  });
});

describe("payloads", () => {
  it("round-trip briefs and cards", () => {
    const b = { ...EMPTY_BRIEF, what: "a ⟦b⟧", count: 40, asks: 1 };
    expect(decodeBrief(encodeBrief(b))).toEqual({ ...b, what: "a b", count: 25 });
    expect(decodeCard(encodeCard({ b, p: ["One", "Two"] }))?.p).toEqual(["One", "Two"]);
    expect(decodeCard("%%%")).toBeNull();
  });
});
