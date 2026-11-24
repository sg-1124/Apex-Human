import Icon, { type IconName } from "./Icon";

const CARDS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: "lock",
    title: "One workspace per business",
    text: "Each business gets its own space. Leads, products and chats never mix between them.",
  },
  {
    icon: "mail",
    title: "Nothing is sent for you",
    text: "Every email is a draft. You open it in your own mail app, read it and send it yourself.",
  },
  {
    icon: "box",
    title: "Built on what you sell",
    text: "Agents write only about the products in your catalog. No made-up offers or prices.",
  },
];

export default function Trust() {
  return (
    <section className="lp-section" id="trust">
      <div className="lp-wrap">
        <div className="lp-head is-center" data-reveal>
          <p className="lp-eyebrow">Trust</p>
          <h2 className="lp-h2">Your data stays yours</h2>
          <p className="lp-lead">
            Your leads, products and chats belong to your business. Your agents work only with what you give them.
          </p>
        </div>
        <div className="lp-grid3">
          {CARDS.map((c, i) => (
            <article key={c.title} className="lp-card lp-trust-card" data-reveal data-delay={String(i * 0.08)}>
              <span className="lp-icon-tile">
                <Icon name={c.icon} size={20} />
              </span>
              <h3 className="lp-card-title">{c.title}</h3>
              <p className="lp-card-text">{c.text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
