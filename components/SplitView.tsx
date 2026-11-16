import React, { useId } from "react";
import styles from "./SplitView.module.css";

/**
 * The admin screens' one layout: a list on the left, the selected thing's full
 * detail on the right. Both panes are bordered panels in the GlassPanel idiom
 * (solid, because everything inside is dense truth rather than marketing).
 *
 * Scaled deliberately larger than the rest of the product dialect: hostel staff
 * read these screens at a duty desk, at night, often without being confident
 * with computers. So — 17px body, 4rem rows, 3rem buttons with words on them,
 * a selected row you can see from across the room, and nothing that only
 * appears on hover.
 *
 * Under 1000px the two panes stack, list first.
 */

export const SplitView = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => <div className={`${styles.split} ${className || ""}`}>{children}</div>;

/** The left pane. `title` is its own header; `actions` sits beside it. */
export const SplitList = ({
  title,
  count,
  actions,
  toolbar,
  children,
  className,
}: {
  title: string;
  count?: React.ReactNode;
  actions?: React.ReactNode;
  /** A search box or filter row, pinned under the header. */
  toolbar?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) => (
  <section className={`${styles.pane} ${styles.listPane} ${className || ""}`}>
    <header className={styles.paneHead}>
      <div className={styles.paneHeadText}>
        <h2 className={styles.paneTitle}>{title}</h2>
        {count != null && <span className={styles.paneCount}>{count}</span>}
      </div>
      {actions && <div className={styles.paneActions}>{actions}</div>}
    </header>
    {toolbar && <div className={styles.paneToolbar}>{toolbar}</div>}
    <div className={styles.listScroll}>{children}</div>
  </section>
);

/**
 * One selectable row. Always a button, so it is reachable by keyboard and by a
 * shaky tap; the selected state is an orange left border plus a lighter fill,
 * never a hover-only hint.
 */
export const SplitRow = ({
  selected = false,
  onSelect,
  dot,
  title,
  meta,
  trailing,
  className,
}: {
  selected?: boolean;
  onSelect: () => void;
  /** Status colour for the leading dot. Omit for no dot. */
  dot?: "green" | "orange" | "red" | "blue" | "muted";
  title: React.ReactNode;
  meta?: React.ReactNode;
  /** Right-hand column — a time, a tag, a count. */
  trailing?: React.ReactNode;
  className?: string;
}) => (
  <button
    type="button"
    onClick={onSelect}
    aria-current={selected ? "true" : undefined}
    className={`${styles.row} ${selected ? styles.rowSelected : ""} ${className || ""}`}
  >
    {dot && <span className={`${styles.dot} ${styles[`dot_${dot}`]}`} aria-hidden="true" />}
    <span className={styles.rowText}>
      <span className={styles.rowTitle}>{title}</span>
      {meta && <span className={styles.rowMeta}>{meta}</span>}
    </span>
    {trailing && <span className={styles.rowTrailing}>{trailing}</span>}
  </button>
);

/** The right pane. */
export const SplitDetail = ({
  title,
  eyebrow,
  actions,
  children,
  className,
}: {
  title?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) => (
  <section className={`${styles.pane} ${styles.detailPane} ${className || ""}`}>
    {(title || actions) && (
      <header className={styles.paneHead}>
        <div className={styles.paneHeadText}>
          {eyebrow && <span className={styles.detailEyebrow}>{eyebrow}</span>}
          {title && <h2 className={styles.detailTitle}>{title}</h2>}
        </div>
        {actions && <div className={styles.paneActions}>{actions}</div>}
      </header>
    )}
    <div className={styles.detailScroll} tabIndex={0}>
      {children}
    </div>
  </section>
);

/** What the right pane shows before anything is picked. */
export const SplitEmpty = ({
  icon: Icon,
  title,
  body,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  body?: string;
}) => (
  <div className={styles.empty}>
    {Icon && <Icon className={styles.emptyIcon} />}
    <p className={styles.emptyTitle}>{title}</p>
    {body && <p className={styles.emptyBody}>{body}</p>}
  </div>
);

/** A titled block inside the detail pane. */
export const DetailSection = ({
  title,
  hint,
  children,
  className,
}: {
  title?: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <div className={`${styles.section} ${className || ""}`}>
    {title && <h3 className={styles.sectionTitle}>{title}</h3>}
    {hint && <p className={styles.sectionHint}>{hint}</p>}
    {children}
  </div>
);

/** A label / value pair for read-only facts. */
export const DetailFact = ({
  label,
  children,
  tone,
}: {
  label: string;
  children: React.ReactNode;
  tone?: "green" | "orange" | "red";
}) => (
  <div className={styles.fact}>
    <span className={styles.factLabel}>{label}</span>
    <span className={`${styles.factValue} ${tone ? styles[`fact_${tone}`] : ""}`}>{children}</span>
  </div>
);

/** A labelled form control. The label is always visible — never a placeholder. */
export const DetailField = ({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <label className={`${styles.field} ${className || ""}`}>
    <span className={styles.fieldLabel}>{label}</span>
    {children}
    {hint && <span className={styles.fieldHint}>{hint}</span>}
  </label>
);

/** Side-by-side fields; stacks under 620px. */
export const FieldGrid = ({
  columns = 2,
  children,
}: {
  columns?: 2 | 3;
  children: React.ReactNode;
}) => (
  <div className={`${styles.fieldGrid} ${columns === 3 ? styles.fieldGrid3 : ""}`}>{children}</div>
);

/** An explained on/off row — the switch is never alone with a bare word. */
export const ToggleRow = ({
  label,
  hint,
  checked,
  children,
}: {
  label: string;
  hint?: string;
  /** Reads the state in words beside the control, for people who don't read switches. */
  checked?: boolean;
  children: React.ReactNode;
}) => {
  const id = useId();
  const control = React.isValidElement<Record<string, unknown>>(children)
    ? React.cloneElement(children, {
        "aria-labelledby": `${id}-label`,
        ...(hint ? { "aria-describedby": `${id}-hint` } : {}),
      })
    : children;
  return (
  <div className={styles.toggleRow}>
    <div className={styles.toggleText}>
      <span id={`${id}-label`} className={styles.fieldLabel}>{label}</span>
      {hint && <span id={`${id}-hint`} className={styles.fieldHint}>{hint}</span>}
    </div>
    <div className={styles.toggleControl}>
      {checked !== undefined && (
        <span className={`${styles.toggleState} ${checked ? styles.toggleStateOn : ""}`}>
          {checked ? "Yes" : "No"}
        </span>
      )}
      {control}
    </div>
  </div>
  );
};

/** A numbered instruction block — the doors screen leans on this. */
export const StepBlock = ({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: React.ReactNode;
}) => (
  <div className={styles.step}>
    <div className={styles.stepHead}>
      <span className={styles.stepNumber}>{String(step).padStart(2, "0")}</span>
      <h3 className={styles.stepTitle}>
        Step {step} — {title}
      </h3>
    </div>
    <div className={styles.stepBody}>{children}</div>
  </div>
);

/** The sticky Save / Cancel bar at the foot of an editable detail pane. */
export const DetailActions = ({ children }: { children: React.ReactNode }) => (
  <div className={styles.detailActions}>{children}</div>
);

export default SplitView;
