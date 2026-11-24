import Image from "next/image";
import Icon, { type IconName } from "./Icon";

const KINDS: { icon: IconName; title: string; text: string }[] = [
  { icon: "check", title: "Approvals", text: "Before each step, an agent asks you to Proceed or Cancel." },
  { icon: "reply", title: "Replies", text: "See right away when a lead writes back." },
  { icon: "user-check", title: "Lead reviews", text: "Accept or dismiss new leads with one click." },
  { icon: "alert", title: "Problems", text: "If something goes wrong, you hear what happened and why." },
];

const ROWS = [
  {
    img: "/agents/sam.jpg",
    name: "Sam",
    kind: "Approval",
    badge: "lp-badge-active",
    time: "now",
    text: "I’m ready to search for HR managers in Manila. Proceed?",
    actions: true,
  },
  {
    img: "/landing/face1.jpg",
    name: "Ana Reyes",
    kind: "Reply",
    badge: "",
    time: "12m",
    text: "Thanks for reaching out. Could we talk on Thursday?",
  },
  {
    img: "/agents/pat.jpg",
    name: "Pat",
    kind: "Lead review",
    badge: "",
    time: "1h",
    text: "8 new leads are waiting. 6 look like a strong fit.",
  },
  {
    img: "/agents/theo.jpg",
    name: "Theo",
    kind: "Problem",
    badge: "lp-badge-warn",
    time: "2h",
    text: "I couldn’t finish 1 lead because of an error, so I stopped here.",
  },
];

export default function Inbox() {
  return (
    <section className="lp-section" id="inbox">
      <div className="lp-wrap lp-split">
        <div data-reveal>
          <p className="lp-eyebrow">Your inbox</p>
          <h2 className="lp-h2">Your agents message you when they need you</h2>
          <p className="lp-lead">
            You don’t have to watch them work. When something needs you, they ask in plain words and wait.
          </p>
          <ul className="lp-points">
            {KINDS.map((k) => (
              <li key={k.title} className="lp-point">
                <span className="lp-icon-tile is-sm">
                  <Icon name={k.icon} size={17} />
                </span>
                <div>
                  <p className="lp-point-title">{k.title}</p>
                  <p className="lp-point-text">{k.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="lp-card lp-panel" data-reveal data-delay="0.1">
          <div className="lp-panel-head">
            <span className="lp-panel-title">
              <Icon name="bell" size={17} /> Inbox
            </span>
            <span className="lp-badge">4 new</span>
          </div>
          {ROWS.map((r) => (
            <div key={r.name} className="lp-note">
              <Image src={r.img} alt="" width={36} height={36} />
              <div className="lp-note-main">
                <div className="lp-note-top">
                  <span className="lp-note-name">{r.name}</span>
                  <span className={`lp-badge ${r.badge}`}>{r.kind}</span>
                  <span className="lp-note-time">{r.time}</span>
                </div>
                <p className="lp-note-text">{r.text}</p>
                {r.actions && (
                  <div className="lp-note-actions">
                    <span className="lp-btn lp-btn-primary lp-btn-xs">Proceed</span>
                    <span className="lp-btn lp-btn-ghost lp-btn-xs">Cancel</span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
