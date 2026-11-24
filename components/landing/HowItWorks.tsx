import Image from "next/image";
import Icon, { type IconName } from "./Icon";

function ResearchMini() {
  return (
    <>
      <div className="lp-mini-search">
        <Icon name="search" size={13} />
        HR managers · Manila
      </div>
      <div className="lp-mini-chips">
        <span className="lp-tag">LinkedIn</span>
        <span className="lp-tag">Reddit</span>
        <span className="lp-tag">Facebook</span>
      </div>
      <div className="lp-mini-muted">12 sources found</div>
    </>
  );
}

function QualifyMini() {
  return (
    <>
      <div className="lp-mini-row">
        <Image src="/landing/face1.jpg" alt="" width={28} height={28} />
        <div>
          <div className="lp-mini-strong">Ana Reyes</div>
          <div className="lp-mini-muted">HR Manager</div>
        </div>
        <span className="lp-badge lp-badge-active lp-mini-score">Hot 82</span>
      </div>
      <div className="lp-meter">
        <span style={{ width: "82%" }} />
      </div>
      <div className="lp-mini-muted">Hiring 20 nurses this month.</div>
    </>
  );
}

function WriteMini() {
  return (
    <>
      <div className="lp-mini-strong">Faster hiring for your HR team</div>
      <div className="lp-mini-muted">Dear Ana,</div>
      <div className="lp-skel" style={{ width: "92%" }} />
      <div className="lp-skel" style={{ width: "78%" }} />
      <div className="lp-skel" style={{ width: "55%" }} />
    </>
  );
}

function FollowMini() {
  return (
    <>
      <div className="lp-mini-row">
        <span className="lp-mini-ico">
          <Icon name="clock" size={15} />
        </span>
        <div>
          <div className="lp-mini-strong">Follow up with Ana</div>
          <div className="lp-mini-muted">Thu · 10:00 AM</div>
        </div>
      </div>
      <div className="lp-mini-note">“No reply in 4 days. Want me to draft a short follow-up?”</div>
    </>
  );
}

const STEPS: { n: string; title: string; icon: IconName; text: string; Mini: () => JSX.Element }[] = [
  {
    n: "01",
    title: "Research",
    icon: "search",
    text: "Your agents look for people who need what you sell, then read up on each one.",
    Mini: ResearchMini,
  },
  {
    n: "02",
    title: "Qualify",
    icon: "user-check",
    text: "Each lead gets a score and one line on why it fits. Weak leads are set aside.",
    Mini: QualifyMini,
  },
  {
    n: "03",
    title: "Write",
    icon: "pen",
    text: "Agents write a short, personal first email about the products you really sell.",
    Mini: WriteMini,
  },
  {
    n: "04",
    title: "Follow up",
    icon: "repeat",
    text: "When a lead goes quiet, your agents remind you and suggest the next step.",
    Mini: FollowMini,
  },
];

export default function HowItWorks() {
  return (
    <section className="lp-section lp-section-paper" id="how">
      <div className="lp-wrap">
        <div className="lp-head" data-reveal>
          <p className="lp-eyebrow">How it works</p>
          <h2 className="lp-h2">From one message to a first email</h2>
          <p className="lp-lead">
            Tell the team what you want in plain words. Each agent does its part, then hands the work to the next
            one.
          </p>
        </div>

        <div className="lp-grid4">
          {STEPS.map(({ n, title, icon, text, Mini }, i) => (
            <article key={n} className="lp-card lp-step" data-reveal data-delay={String(i * 0.08)}>
              <div className="lp-step-top">
                <span className="lp-icon-tile">
                  <Icon name={icon} size={20} />
                </span>
                <span className="lp-step-num">{n}</span>
              </div>
              <h3 className="lp-step-title">{title}</h3>
              <p className="lp-step-text">{text}</p>
              <div className="lp-mini">
                <Mini />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
