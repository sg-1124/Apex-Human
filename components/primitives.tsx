import type { ButtonHTMLAttributes, CSSProperties, HTMLAttributes, ReactNode } from "react";

/** Merges inline style objects (later ones win). Falsy entries are skipped. */
export function css(...parts: (CSSProperties | false | null | undefined)[]): CSSProperties {
  return Object.assign({}, ...parts.filter(Boolean));
}

export function Box({ style, ...rest }: HTMLAttributes<HTMLDivElement> & { style?: CSSProperties }) {
  return <div style={style} {...rest} />;
}

type BtnVariant = "primary" | "ghost" | "ink" | "light";
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: "md" | "sm" | "xs";
  children: ReactNode;
};

export function Btn({ variant = "ghost", size = "md", className = "", type = "button", ...rest }: BtnProps) {
  const sizeClass = size === "sm" ? " lp-btn-sm" : size === "xs" ? " lp-btn-xs" : "";
  return <button type={type} className={`lp-btn lp-btn-${variant}${sizeClass} ${className}`.trim()} {...rest} />;
}
