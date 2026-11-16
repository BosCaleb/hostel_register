/**
 * Parser for Hikvision access-controller event notifications (HTTP Listening).
 *
 * Built for the DS-K1T804AMF (firmware V1.4.x, JSON event mode). The terminal
 * POSTs multipart/form-data with a JSON part (named "event_log" or
 * "AccessControllerEvent"); some firmware posts plain JSON. Both are handled.
 *
 * Pure function, no I/O — shared by endpoints/scanner/event_POST.ts and the
 * local capture/bridge tool (tools/hik-listen.ts) so both classify identically.
 */

export type HikEventKind =
  /** A verified person: the only kind that may move a learner. */
  | "granted"
  /** Access-control event that is a failure / denial (wrong finger, no permission, ...). */
  | "denied"
  /** Keep-alive the device sends when idle. */
  | "heartbeat"
  /** Door / tamper / system events — no person involved. */
  | "other"
  /** Body could not be read as an event. */
  | "unparseable";

export type HikEvent = {
  kind: HikEventKind;
  eventType: string | null;
  major: number | null;
  minor: number | null;
  /** Human label for the major/minor pair, for logs. */
  label: string;
  /** The enrolled user's Employee No. on the terminal — matches learners.fingerprint_id. */
  employeeNo: string | null;
  cardNo: string | null;
  /** Device's running event counter; increases per event, used to spot replays. */
  serialNo: number | null;
  /** When the device says the event happened (device clock). */
  deviceTime: Date | null;
  verifyMode: string | null;
  deviceIp: string | null;
  macAddress: string | null;
  /** The decoded JSON payload, for logging. */
  payload: unknown;
};

/** Major type 5 = access-control event. Minor codes from Hikvision's ISAPI/SDK event tables. */
const MAJOR_EVENT = 5;

/**
 * Minor codes (under major 5) that mean a person was successfully verified.
 * Fingerprint-only for now; card codes are kept so cards work when added.
 */
const GRANTED_MINORS = new Map<number, string>([
  [0x01, "Card verified"],
  [0x02, "Card + password verified"],
  [0x26, "Fingerprint verified"],
  [0x28, "Card + fingerprint verified"],
  [0x2b, "Card + fingerprint + password verified"],
  [0x2e, "Fingerprint + password verified"],
  [0x4b, "Face verified"],
]);

const KNOWN_MINORS = new Map<number, string>([
  [0x03, "Card + password failed"],
  [0x06, "Card has no permission"],
  [0x07, "Card outside valid period"],
  [0x08, "Card expired"],
  [0x09, "Card not registered"],
  [0x15, "Door unlocked"],
  [0x16, "Door locked"],
  [0x17, "Door opened normally"],
  [0x18, "Door closed normally"],
  [0x19, "Door opened abnormally"],
  [0x1a, "Door held open"],
  [0x27, "Fingerprint not matched"],
  [0x29, "Card + fingerprint failed"],
  [0x2a, "Card + fingerprint timed out"],
  // DS-K1T804AMF sends this (empty employeeNoString) for an unenrolled or unreadable finger.
  [0x31, "Fingerprint not registered"],
  [0x4c, "Face not matched"],
]);

const toNumber = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
};

const toText = (v: unknown): string | null => {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return null;
};

const toDate = (v: unknown): Date | null => {
  if (typeof v !== "string" || !v.trim()) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Pulls every JSON object out of a multipart body (or returns the body itself if it is JSON). */
export const extractJsonParts = (rawBody: string, contentType: string | null): unknown[] => {
  const tryParse = (text: string): unknown | undefined => {
    const t = text.trim();
    if (!t.startsWith("{")) return undefined;
    try {
      return JSON.parse(t);
    } catch {
      return undefined;
    }
  };

  const whole = tryParse(rawBody);
  if (whole !== undefined) return [whole];

  const boundaryMatch = contentType?.match(/boundary="?([^";]+)"?/i);
  const parts: unknown[] = [];

  if (boundaryMatch) {
    for (const section of rawBody.split(`--${boundaryMatch[1]}`)) {
      const split = section.search(/\r?\n\r?\n/);
      if (split === -1) continue;
      const parsed = tryParse(section.slice(split));
      if (parsed !== undefined) parts.push(parsed);
    }
  }

  // Last resort: the outermost {...} in the body.
  if (parts.length === 0) {
    const start = rawBody.indexOf("{");
    const end = rawBody.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const parsed = tryParse(rawBody.slice(start, end + 1));
      if (parsed !== undefined) parts.push(parsed);
    }
  }
  return parts;
};

export const parseHikvisionEvent = (rawBody: string, contentType: string | null): HikEvent => {
  const parts = extractJsonParts(rawBody, contentType);
  // Prefer the part that actually carries an access-controller event.
  const payload =
    parts.find((p) => p && typeof p === "object" && "AccessControllerEvent" in (p as object)) ?? parts[0];

  const empty: HikEvent = {
    kind: "unparseable",
    eventType: null,
    major: null,
    minor: null,
    label: "Unreadable body",
    employeeNo: null,
    cardNo: null,
    serialNo: null,
    deviceTime: null,
    verifyMode: null,
    deviceIp: null,
    macAddress: null,
    payload: payload ?? null,
  };

  if (!payload || typeof payload !== "object") return empty;

  const root = payload as Record<string, unknown>;
  const ace = (root.AccessControllerEvent ?? {}) as Record<string, unknown>;
  const eventType = toText(root.eventType);

  const base = {
    ...empty,
    eventType,
    deviceTime: toDate(root.dateTime),
    deviceIp: toText(root.ipAddress),
    macAddress: toText(root.macAddress),
  };

  // Push mode sends "heartBeat"; the alertStream keep-alive on DS-K1T804AMF
  // (V1.4.21) is an inactive "videoloss" event roughly every 30 seconds.
  const lowerType = eventType?.toLowerCase();
  if (lowerType === "heartbeat" || (lowerType === "videoloss" && toText(root.eventState) === "inactive")) {
    return { ...base, kind: "heartbeat", label: "Heartbeat" };
  }

  const major = toNumber(ace.majorEventType);
  const minor = toNumber(ace.subEventType);
  const employeeNo = toText(ace.employeeNoString) ?? toText(ace.employeeNo);

  const event: HikEvent = {
    ...base,
    major,
    minor,
    employeeNo,
    cardNo: toText(ace.cardNo),
    serialNo: toNumber(ace.serialNo),
    verifyMode: toText(ace.currentVerifyMode) ?? toText(ace.verifyMode),
    label: "Unknown event",
    kind: "other",
  };

  if (major !== MAJOR_EVENT || minor === null) {
    return { ...event, label: `Non-access event (major ${major ?? "?"}, minor ${minor ?? "?"})` };
  }

  const granted = GRANTED_MINORS.get(minor);
  if (granted) {
    // A pass without a person id cannot move anyone.
    return employeeNo ? { ...event, kind: "granted", label: granted } : { ...event, kind: "other", label: `${granted} (no employee no.)` };
  }

  const known = KNOWN_MINORS.get(minor);
  const isDoorEvent = minor >= 0x15 && minor <= 0x1a;
  return {
    ...event,
    kind: isDoorEvent ? "other" : "denied",
    label: known ?? `Access event minor ${minor} (0x${minor.toString(16)})`,
  };
};
