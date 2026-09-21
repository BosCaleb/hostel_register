import React from "react";
import styles from "./BrandBackdrop.module.css";

/**
 * The StatEdge ground: never a flat fill. A radial glow anchored off one
 * corner plus the blueprint grid, masked to fade at the edges.
 *
 * `intensity="hero"` is the kiosk treatment (full marketing strength);
 * "ambient" is the admin treatment — the same motif dialled right down so a
 * dense table still reads. Purely decorative, so it is hidden from assistive
 * tech and sits behind everything.
 */
export const BrandBackdrop = ({
  intensity = "ambient",
}: {
  intensity?: "hero" | "ambient";
}) => (
  <div className={`${styles.backdrop} ${styles[intensity]}`} aria-hidden="true">
    <div className={styles.glow} />
    <div className={styles.grid} />
  </div>
);

export default BrandBackdrop;