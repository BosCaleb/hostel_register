import React from "react";
import styles from "./Eyebrow.module.css";

/**
 * Mono uppercase eyebrow with a short accent tick — the label that sits above
 * every StatEdge headline. Ported from the design system's EyebrowLabel.
 *
 * `tone` lets a live or overdue eyebrow carry its semantic colour instead of
 * the default accent, which the dashboard needs and the marketing site did not.
 */
export const Eyebrow = ({
  children,
  className,
  tone = "accent",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: "accent" | "muted" | "green" | "error";
}) => (
  <span className={`${styles.eyebrow} ${styles[tone]} ${className || ""}`} {...props}>
    <span className={styles.tick} aria-hidden="true" />
    {children}
  </span>
);

export default Eyebrow;