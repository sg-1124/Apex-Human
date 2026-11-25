import type { ReactNode } from "react";
import Icon, { type IconName } from "./landing/Icon";

/** The friendly "nothing here yet" block used on every empty page. */
export default function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: IconName;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="es">
      <span className="lp-icon-tile es-icon">
        <Icon name={icon} size={22} />
      </span>
      <h2 className="es-title">{title}</h2>
      {text && <p className="es-text">{text}</p>}
      {action && <div className="es-action">{action}</div>}
    </div>
  );
}
