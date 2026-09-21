import React from "react";
import styles from "./StatTile.module.css";

/**
 * The MetricStat pattern, scaled for a dashboard rather than a hero section.
 *
 * The design system's version is a 32px-padded marketing card carrying one
 * "28K+ Schools" figure; the board needs four in a row above a dense table, so
 * this keeps the display-weight figure, the tone colour and the mono label but
 * tightens everything else. Tone follows the brand's semantics: orange for
 * emphasis, blue for data, green for accounted-for, red for a problem.
 */
export const StatTile = ({
  label,
  value,
  caption,
  tone = "neutral",
  className,
}: {
  label: string;
  value: React.ReactNode;
  caption?: string;
  tone?: "neutral" | "orange" | "blue" | "green" | "red";
  className?: string;
}) => (
  <div className={`${styles.tile} ${styles[tone]} ${className || ""}`}>
    <span className={styles.label}>{label}</span>
    <span className={styles.value}>{value}</span>
    {caption && <span className={styles.caption}>{caption}</span>}
  </div>
);

export default StatTile;