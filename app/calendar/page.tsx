"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/landing/Icon";
import {
  addDays,
  addMonths,
  hourLabel,
  monthGrid,
  periodLabel,
  sameDay,
  weekDays,
  type CalendarView,
} from "@/lib/calendar";

const HOURS = Array.from({ length: 11 }, (_, i) => 8 + i); // 8 AM – 6 PM
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Calendar: only booked meetings show here (milestone 10). For now the grid is empty. */
export default function CalendarPage() {
  const [view, setView] = useState<CalendarView>("week");
  const [cursor, setCursor] = useState<Date | null>(null);
  const [today, setToday] = useState<Date | null>(null);

  // Dates come from the visitor's own clock, so they are set in the browser.
  useEffect(() => {
    const now = new Date();
    setToday(now);
    setCursor(now);
  }, []);

  const stats: [string, number][] = [
    ["Meetings", 0],
    ["Upcoming", 0],
    ["This week", 0],
    ["Leads", 0],
  ];

  const move = (dir: -1 | 1) =>
    setCursor((c) => (c ? (view === "week" ? addDays(c, 7 * dir) : addMonths(c, dir)) : c));

  return (
    <div className="pg">
      <div className="cal-stats">
        {stats.map(([label, n]) => (
          <div key={label} className="lp-card cal-stat">
            <span className="cal-stat-label">{label}</span>
            <span className="cal-stat-num">{n}</span>
          </div>
        ))}
      </div>

      <div className="pg-bar">
        <div className="tabs" role="tablist" aria-label="Calendar view">
          <button type="button" role="tab" aria-selected={view === "week"} onClick={() => setView("week")}>
            Week
          </button>
          <button type="button" role="tab" aria-selected={view === "month"} onClick={() => setView("month")}>
            Month
          </button>
        </div>
        <div className="cal-nav">
          <button type="button" className="sh-iconbtn" aria-label="Previous" onClick={() => move(-1)}>
            <Icon name="arrow-left" size={17} />
          </button>
          <span className="cal-period" aria-live="polite">
            {cursor ? periodLabel(view, cursor) : ""}
          </span>
          <button type="button" className="sh-iconbtn" aria-label="Next" onClick={() => move(1)}>
            <Icon name="arrow-right" size={17} />
          </button>
        </div>
      </div>

      {cursor && today && (
        <div className="lp-card cal-card">
          {view === "week" ? (
            <div className="cal-week">
              <div className="cal-corner" />
              {weekDays(cursor).map((d, i) => (
                <div key={i} className={`cal-dayhead${sameDay(d, today) ? " is-today" : ""}`}>
                  <span>{DAY_NAMES[i]}</span>
                  <strong>{d.getDate()}</strong>
                </div>
              ))}
              {HOURS.map((h) => (
                <div key={h} className="cal-row">
                  <div className="cal-hour">{hourLabel(h)}</div>
                  {DAY_NAMES.map((n) => (
                    <div key={n} className="cal-cell" />
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="cal-month">
              {DAY_NAMES.map((n) => (
                <div key={n} className="cal-mhead">
                  {n}
                </div>
              ))}
              {monthGrid(cursor).map((d) => (
                <div
                  key={d.toISOString()}
                  className={`cal-mday${d.getMonth() !== cursor.getMonth() ? " is-out" : ""}${sameDay(d, today) ? " is-today" : ""}`}
                >
                  <span>{d.getDate()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
