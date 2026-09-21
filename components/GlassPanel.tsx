import React from "react";
import styles from "./GlassPanel.module.css";

/**
 * StatEdge's signature elevated surface — translucent navy, 14px backdrop blur,
 * hairline border, inset top highlight, soft shadow.
 *
 * Ported from the design system's GlassPanel. Per the project's design
 * principles this wraps real panels only; dense tabular content uses the
 * opaque `solid` variant, which the system reserves Card for.
 */
export const GlassPanel = ({
  children,
  className,
  hoverAccent = false,
  solid = false,
  as: Tag = "div",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  hoverAccent?: boolean;
  solid?: boolean;
  as?: "div" | "section" | "article" | "aside";
}) => (
  <Tag
    className={`${styles.panel} ${solid ? styles.solid : ""} ${hoverAccent ? styles.hoverAccent : ""} ${className || ""}`}
    {...props}
  >
    {children}
  </Tag>
);

export default GlassPanel;