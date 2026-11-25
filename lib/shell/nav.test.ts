import { describe, expect, it } from "vitest";
import { badgeText, greeting, headerTitle, initials, isNavActive } from "./nav";

describe("headerTitle", () => {
  it("has no title on chat home and chats", () => {
    expect(headerTitle("/")).toBe("");
    expect(headerTitle("/chats")).toBe("");
  });

  it("names every other page", () => {
    expect(headerTitle("/dashboard")).toBe("Dashboard");
    expect(headerTitle("/teams/tx1")).toBe("Team details");
    expect(headerTitle("/agents/x1")).toBe("Agent details");
    expect(headerTitle("/agents")).toBe("Agents");
    expect(headerTitle("/calendar")).toBe("Calendar");
    expect(headerTitle("/settings")).toBe("Settings");
    expect(headerTitle("/leads")).toBe("Leads");
    expect(headerTitle("/emails")).toBe("Emails");
    expect(headerTitle("/products")).toBe("Products");
  });
});

describe("isNavActive", () => {
  it("keeps Dashboard active on team and agent pages", () => {
    expect(isNavActive("/dashboard", "/teams/tx1")).toBe(true);
    expect(isNavActive("/dashboard", "/agents/x1")).toBe(true);
    expect(isNavActive("/dashboard", "/leads")).toBe(false);
  });

  it("matches New chat only on /", () => {
    expect(isNavActive("/", "/")).toBe(true);
    expect(isNavActive("/", "/leads")).toBe(false);
  });
});

describe("badgeText", () => {
  it("hides 0 and caps at 99+", () => {
    expect(badgeText(0)).toBeNull();
    expect(badgeText(7)).toBe("7");
    expect(badgeText(100)).toBe("99+");
  });
});

describe("greeting and initials", () => {
  it("greets by hour", () => {
    expect(greeting(9)).toBe("Good morning");
    expect(greeting(13)).toBe("Good afternoon");
    expect(greeting(20)).toBe("Good evening");
  });

  it("takes the first letter of the first two words", () => {
    expect(initials("Ana Maria Reyes")).toBe("AM");
    expect(initials("sam")).toBe("S");
  });
});
