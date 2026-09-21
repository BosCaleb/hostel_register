import React from "react";
import styles from "./StatEdgeMark.module.css";

const ICON = "/_cdn/static/5ba07c82-e3db-43da-9b2e-414e2ab32725-statedge-icon.png";

/**
 * The StatEdge logo. `variant="lockup"` is the icon + wordmark; "icon" is the
 * mark alone.
 *
 * The lockup is composed from the icon PNG plus a live wordmark set in Space
 * Grotesk, NOT from the horizontal lockup PNG
 * (/_cdn/static/e4331b06-…-statedge-logo.png). That file is corrupt in storage:
 * its IDAT chunk fails its CRC and will not inflate, so browsers cannot decode
 * it and it rendered as an empty box — which is why the kiosk footer showed
 * "Powered by" with no logo. Do not point back at it unless a fresh, verified
 * upload replaces it.
 *
 * `powered` renders the quiet corner treatment used on the door kiosk, where
 * the school's own name leads and StatEdge sits underneath it.
 */
export const StatEdgeMark = ({
  variant = "lockup",
  powered = false,
  className,
}: {
  variant?: "lockup" | "icon";
  powered?: boolean;
  className?: string;
}) => {
  if (powered) {
    return (
      <span className={`${styles.powered} ${className || ""}`}>
        <span className={styles.poweredLabel}>Powered by</span>
        <span className={styles.poweredLockup} role="img" aria-label="StatEdge">
          <img src={ICON} alt="" className={styles.poweredIcon} />
          <span className={styles.poweredWord} aria-hidden="true">
            StatEdge
          </span>
        </span>
      </span>
    );
  }

  if (variant === "icon") {
    return <img src={ICON} alt="StatEdge" className={`${styles.icon} ${className || ""}`} />;
  }

  return (
    <span className={`${styles.lockup} ${className || ""}`} role="img" aria-label="StatEdge">
      <img src={ICON} alt="" className={styles.lockupIcon} />
      <span className={styles.lockupWord} aria-hidden="true">
        StatEdge
      </span>
    </span>
  );
};

export default StatEdgeMark;
