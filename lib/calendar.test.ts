import { describe, expect, it } from "vitest";
import { addMonths, hourLabel, monthGrid, periodLabel, sameDay, startOfWeek, weekDays } from "./calendar";

// Wednesday 25 November 2026
const wed = new Date(2026, 10, 25, 15, 30);

describe("weeks start on Monday", () => {
  it("finds the Monday", () => {
    expect(sameDay(startOfWeek(wed), new Date(2026, 10, 23))).toBe(true);
    // A Sunday belongs to the week that started the Monday before.
    expect(sameDay(startOfWeek(new Date(2026, 10, 29)), new Date(2026, 10, 23))).toBe(true);
  });

  it("lists 7 days Monday to Sunday", () => {
    const days = weekDays(wed);
    expect(days).toHaveLength(7);
    expect(days[0].getDay()).toBe(1);
    expect(days[6].getDay()).toBe(0);
  });
});

describe("monthGrid", () => {
  it("covers the whole month in whole weeks", () => {
    const grid = monthGrid(wed);
    expect(grid.length % 7).toBe(0);
    expect(grid[0].getDay()).toBe(1);
    expect(grid.some((d) => sameDay(d, new Date(2026, 10, 1)))).toBe(true);
    expect(grid.some((d) => sameDay(d, new Date(2026, 10, 30)))).toBe(true);
  });
});

describe("labels", () => {
  it("names the period", () => {
    expect(periodLabel("month", wed)).toBe("November 2026");
    expect(periodLabel("week", wed)).toBe("Nov 23 – 29, 2026");
    expect(periodLabel("week", new Date(2026, 10, 30))).toBe("Nov 30 – Dec 6, 2026");
    expect(periodLabel("week", new Date(2026, 11, 30))).toBe("Dec 28, 2026 – Jan 3, 2027");
  });

  it("moves months and formats hours", () => {
    expect(addMonths(wed, 1).getMonth()).toBe(11);
    expect(hourLabel(8)).toBe("8 AM");
    expect(hourLabel(12)).toBe("12 PM");
    expect(hourLabel(15)).toBe("3 PM");
  });
});
