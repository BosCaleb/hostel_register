import { hostelTime } from "./hostelTime";

export type AutoWindow = {
  /** Weekday digits, 0 = Sunday: "12345" is Monday to Friday. */
  autoDays: string | null;
  /** "HH:MM" in hostel time. */
  autoStart: string | null;
  autoEnd: string | null;
};

/**
 * The reason a fingerprint sign-out gets without anyone choosing it: the first
 * one whose window covers this moment (e.g. School, weekdays 06:30 to 07:45).
 * Pass the reasons in the order they should win.
 */
export const pickAutoReason = <T extends AutoWindow>(reasons: T[], at: Date): T | null => {
  const day = String(hostelTime.weekday(at));
  const clock = hostelTime.time(at);
  return (
    reasons.find(
      (r) => r.autoDays?.includes(day) && r.autoStart && r.autoEnd && clock >= r.autoStart && clock <= r.autoEnd,
    ) ?? null
  );
};
