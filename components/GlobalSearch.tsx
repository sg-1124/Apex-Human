"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchLeadsAndProducts } from "@/lib/search/actions";
import type { SearchHits } from "@/lib/search/store";
import { useApp, useLiveAgents } from "@/lib/store";
import Icon from "./landing/Icon";

const NO_HITS: SearchHits = { leads: [], products: [] };

/**
 * Sidebar search. Agents (≤ 5) and teams (≤ 4) are filtered in the browser.
 * Leads and products (5 each) come from the server, 200 ms after typing stops, from 2 characters.
 */
export default function GlobalSearch({ inputRef }: { inputRef?: React.RefObject<HTMLInputElement> }) {
  const { data } = useApp();
  const agents = useLiveAgents();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<SearchHits>(NO_HITS);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const term = q.trim().toLowerCase();

  useEffect(() => {
    if (term.length < 2) {
      setHits(NO_HITS);
      return;
    }
    let live = true;
    const t = window.setTimeout(() => {
      searchLeadsAndProducts(term)
        .then((h) => live && setHits(h))
        .catch(() => live && setHits(NO_HITS));
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [term]);
  const results = useMemo(() => {
    if (!term) return { agents: [], teams: [] };
    return {
      agents: agents.filter((a) => `${a.name} ${a.role}`.toLowerCase().includes(term)).slice(0, 5),
      teams: data.teams.filter((t) => t.name.toLowerCase().includes(term)).slice(0, 4),
    };
  }, [term, agents, data.teams]);

  const close = () => {
    setOpen(false);
    setQ("");
  };
  const none =
    results.agents.length === 0 && results.teams.length === 0 && hits.leads.length === 0 && hits.products.length === 0;

  return (
    <div className="gs" ref={root}>
      <label className="gs-box">
        <Icon name="search" size={16} />
        <input
          ref={inputRef}
          className="gs-input"
          placeholder="Search"
          aria-label="Search agents, teams, leads and products"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => q && setOpen(true)}
          onKeyDown={(e) => e.key === "Escape" && close()}
        />
      </label>
      {open && term && (
        <div className="gs-panel" role="listbox" aria-label="Search results">
          {none ? (
            <p className="gs-empty">No matches for &ldquo;{q.trim()}&rdquo;</p>
          ) : (
            <>
              {results.agents.length > 0 && <div className="lp-loc-head">Agents</div>}
              {results.agents.map((a) => (
                <Link key={a.id} href={`/agents/${a.id}`} className="lp-loc-item" onClick={close}>
                  <span>
                    <Icon name="bot" size={15} /> {a.name}
                  </span>
                </Link>
              ))}
              {results.teams.length > 0 && <div className="lp-loc-head">Teams</div>}
              {results.teams.map((t) => (
                <Link key={t.id} href={`/teams/${t.id}`} className="lp-loc-item" onClick={close}>
                  <span>
                    {t.icon} {t.name}
                  </span>
                </Link>
              ))}
              {hits.leads.length > 0 && <div className="lp-loc-head">Leads</div>}
              {hits.leads.map((l) => (
                <Link key={l.id} href="/leads" className="lp-loc-item" onClick={close}>
                  <span>
                    <Icon name="users" size={15} /> {l.name}
                    {l.company && <span className="gs-meta"> · {l.company}</span>}
                  </span>
                </Link>
              ))}
              {hits.products.length > 0 && <div className="lp-loc-head">Products</div>}
              {hits.products.map((p) => (
                <Link key={p.id} href="/products" className="lp-loc-item" onClick={close}>
                  <span>
                    <Icon name="box" size={15} /> {p.name}
                    {p.category && <span className="gs-meta"> · {p.category}</span>}
                  </span>
                </Link>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
