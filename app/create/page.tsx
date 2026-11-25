import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/landing/Icon";

/** Full screen, no shell. The 5-step "Add new agent" wizard replaces this in milestone 4. */
export default function CreatePage() {
  return (
    <main className="wz">
      <header className="wz-bar">
        <span className="lp-brand">
          <Image src="/logo-mark.png" alt="" width={30} height={30} />
          <span>Add new agent</span>
        </span>
        <Link href="/agents" className="sh-iconbtn" aria-label="Close">
          <Icon name="x" size={20} />
        </Link>
      </header>
      <div className="wz-body">
        <h1 className="hire-title">Add new agent</h1>
        <p className="hire-text">The step-by-step agent form comes in the next step of the build.</p>
        <Link href="/agents" className="lp-btn lp-btn-ghost">
          <Icon name="arrow-left" size={16} />
          Back to agents
        </Link>
      </div>
    </main>
  );
}
