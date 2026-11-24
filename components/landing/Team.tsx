import Image from "next/image";
import LocationPicker from "./LocationPicker";

const TEAM = [
  {
    name: "Sam",
    role: "Lead Scout",
    img: "/agents/sam.jpg",
    text: "Finds people who need what you sell on Facebook, Reddit, X and LinkedIn.",
    tags: ["Lead search"],
    status: "Searching · Global",
    live: true,
    picker: true,
  },
  {
    name: "Pat",
    role: "Lead Qualifier",
    img: "/agents/pat.jpg",
    text: "Checks each new lead against your goal and keeps only the ones that fit.",
    tags: ["Review", "Scoring"],
    status: "Reviewing 8 leads",
    live: true,
  },
  {
    name: "Theo",
    role: "Research Agent",
    img: "/agents/theo.jpg",
    text: "Reads up on each lead and finds a good reason to reach out.",
    tags: ["Research"],
    status: "Idle",
    live: false,
  },
  {
    name: "Maya",
    role: "Outreach Writer",
    img: "/agents/maya.jpg",
    text: "Writes a short, personal first email for each lead. You send it.",
    tags: ["Email drafts", "Proposals"],
    status: "6 drafts ready",
    live: false,
  },
  {
    name: "Kai",
    role: "Business Development Manager",
    img: "/agents/kai.jpg",
    text: "Turns warm leads into deals. Plans the next step and books the first meeting with you.",
    tags: ["Meetings", "Account plans"],
    status: "2 meetings booked",
    live: false,
  },
];

export default function Team() {
  return (
    <section className="lp-section" id="agents">
      <div className="lp-wrap">
        <div className="lp-head" data-reveal>
          <p className="lp-eyebrow">Your agents</p>
          <h2 className="lp-h2">Meet the team you just hired</h2>
          <p className="lp-lead">
            Five agents, each with one clear job. They hand work to each other, and they check with you before
            each step.
          </p>
        </div>

        <div className="lp-team-grid">
          {TEAM.map((a, i) => (
            <article key={a.name} className="lp-card lp-agent" data-reveal data-delay={String(i * 0.08)}>
              <div className="lp-agent-art">
                <div className="lp-agent-img">
                  <Image
                    src={a.img}
                    alt={`${a.name}, the ${a.role}`}
                    width={512}
                    height={512}
                    sizes="(max-width: 600px) 90vw, (max-width: 1024px) 45vw, 280px"
                  />
                </div>
                {"picker" in a && a.picker ? (
                  <div className="lp-agent-status">
                    <LocationPicker />
                  </div>
                ) : (
                  <span className={`lp-badge lp-agent-status ${a.live ? "lp-badge-active" : "lp-badge-paper"}`}>
                    {a.live && <span className="lp-dot" />}
                    {a.status}
                  </span>
                )}
              </div>
              <div className="lp-agent-body">
                <p className="lp-agent-role">{a.role}</p>
                <h3 className="lp-agent-name">{a.name}</h3>
                <p className="lp-agent-text">{a.text}</p>
                <div className="lp-tags">
                  {a.tags.map((t) => (
                    <span key={t} className="lp-tag">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
