"use client";

import Icon from "@/components/landing/Icon";
import { copyText, mailtoLink } from "@/lib/emails/mailto";
import { safeUrl } from "@/lib/url/safeUrl";

type Draft = { email: string; subject: string; body: string; profileUrl: string | null; status: string };

/** Open in mail (or Copy message when there is no email), Copy message, Open profile, Mark sent. */
export default function DraftActions({
  draft,
  onMarkSent,
  onCopied,
  extra,
}: {
  draft: Draft;
  onMarkSent?: () => void;
  onCopied: (ok: boolean) => void;
  extra?: React.ReactNode;
}) {
  const mail = mailtoLink(draft.email, draft.subject, draft.body);
  const profile = safeUrl(draft.profileUrl ?? "");
  const sent = draft.status === "sent";

  async function copy() {
    try {
      await navigator.clipboard.writeText(copyText(draft.subject, draft.body, Boolean(draft.email)));
      onCopied(true);
    } catch {
      onCopied(false);
    }
  }

  return (
    <div className="em-actions">
      {mail ? (
        <a className="lp-btn lp-btn-primary lp-btn-sm" href={mail}>
          <Icon name="mail" size={15} />
          Open in mail
        </a>
      ) : null}
      <button type="button" className={`lp-btn lp-btn-sm ${mail ? "lp-btn-ghost" : "lp-btn-primary"}`} onClick={copy}>
        Copy message
      </button>
      {profile && (
        <a className="lp-btn lp-btn-ghost lp-btn-sm" href={profile} target="_blank" rel="noopener noreferrer">
          Open profile ↗
        </a>
      )}
      {onMarkSent && !sent && (
        <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={onMarkSent}>
          <Icon name="check" size={15} />
          Mark sent
        </button>
      )}
      {extra}
    </div>
  );
}
