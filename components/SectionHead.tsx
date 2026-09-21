import React from "react";
import styles from "./SectionHead.module.css";

/**
 * The numbered section header — "01 · EYEBROW" over a display headline. The
 * broadcast framing device used across every StatEdge surface.
 *
 * Ported from the design system's SectionHeader, with the type scale pulled
 * down for a dashboard: the marketing version runs to 2.75rem.
 */
export const SectionHead = ({
  index,
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  index?: string;
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) => (
  <header className={`${styles.head} ${className || ""}`}>
    <div className={styles.text}>
      {(index || eyebrow) && (
        <div className={styles.rail}>
          {index && <span className={styles.index}>{index}</span>}
          {index && eyebrow && <span className={styles.railTick} aria-hidden="true" />}
          {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
        </div>
      )}
      <h1 className={styles.title}>{title}</h1>
      {description && <p className={styles.description}>{description}</p>}
    </div>
    {actions && <div className={styles.actions}>{actions}</div>}
  </header>
);

export default SectionHead;