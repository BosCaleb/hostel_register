/**
 * Every time shown in this app is the hostel's local time, not the viewing
 * device's. A supervisor checking the board from a phone abroad, or a tablet
 * whose clock was never set to SAST, must still read the same 21:40 that is
 * written in the register.
 */
const TIME_ZONE = "Africa/Johannesburg";

const time = new Intl.DateTimeFormat("en-ZA", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const longDate = new Intl.DateTimeFormat("en-ZA", {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

const hourOnly = new Intl.DateTimeFormat("en-ZA", {
  timeZone: TIME_ZONE,
  hour: "numeric",
  hour12: false,
});

const weekdayName = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, weekday: "short" });
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const hostelTime = {
  timeZone: TIME_ZONE,
  /** 0 = Sunday … 6 = Saturday, in the hostel. */
  weekday: (value: Date | string) => WEEKDAYS.indexOf(weekdayName.format(new Date(value))),
  /** 21:40 */
  time: (value: Date | string) => time.format(new Date(value)),
  /** Sunday, 20 September */
  longDate: (value: Date | string) => longDate.format(new Date(value)),
  /** The hour in the hostel right now, for greetings. */
  hour: (value: Date | string) => Number(hourOnly.format(new Date(value))),
  // The two below read and fill a <input type="datetime-local"> in hostel time.
  // South Africa has no daylight saving, so the offset is always +02:00.
  /** "2026-11-16T21:40" */
  toInput: (value: Date | string) => new Date(new Date(value).getTime() + 2 * 3600_000).toISOString().slice(0, 16),
  fromInput: (value: string) => new Date(`${value}:00+02:00`),
};