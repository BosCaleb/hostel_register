import { parseHikvisionEvent } from "./hikvisionEvent";

/**
 * Fixtures are real alertStream payloads captured from a DS-K1T804AMF
 * (firmware V1.4.21 build 260327) on 2026-11-16. Card numbers and the MAC
 * address are replaced with dummies; everything else is verbatim.
 */
const access = (sub: number, extra: Record<string, unknown> = {}, serialNo = 219) => ({
  ipAddress: "192.168.0.64",
  portNo: 80,
  protocol: "HTTP",
  dateTime: "2026-11-16T22:03:28+02:00",
  activePostCount: 1,
  eventType: "AccessControllerEvent",
  eventState: "active",
  eventDescription: "Access Controller Event",
  AccessControllerEvent: {
    deviceName: "DS-K1T804AMF",
    majorEventType: 5,
    subEventType: sub,
    cardReaderNo: 1,
    doorNo: 1,
    employeeNoString: "",
    serialNo,
    attendanceStatus: "undefined",
    statusValue: 0,
    picturesNumber: 0,
    purePwdVerifyEnable: true,
    ...extra,
  },
});

const fingerprintPass = access(38, {
  cardNo: "0000000001",
  cardType: 6,
  employeeNoString: "1",
  userType: "normal",
});
const fingerprintUnknown = access(49, {}, 221);
const cardUnknown = access(9, { cardNo: "0000000002", cardType: 1 }, 225);
const doorUnlocked = access(21, {}, 218);
const doorLocked = access(22, {}, 220);
const keepAlive = {
  ipAddress: "192.168.0.64",
  portNo: 80,
  protocol: "HTTP",
  macAddress: "00:00:00:00:00:00",
  channelID: 1,
  dateTime: "2026-11-16T22:03:52+02:00",
  activePostCount: 1,
  eventType: "videoloss",
  eventState: "inactive",
  eventDescription: "videoloss alarm",
};

const json = 'application/json; charset="UTF-8"';
// The device pretty-prints with tabs; keep that so parsing is tested on the real shape.
const body = (o: unknown) => JSON.stringify(o, null, "\t");

describe("parseHikvisionEvent (DS-K1T804AMF captures)", () => {
  it("treats a verified fingerprint as granted with the employee number", () => {
    const e = parseHikvisionEvent(body(fingerprintPass), json);
    expect(e.kind).toBe("granted");
    expect(e.employeeNo).toBe("1");
    expect(e.minor).toBe(38);
    expect(e.serialNo).toBe(219);
    expect(e.deviceTime?.toISOString()).toBe("2026-11-16T20:03:28.000Z");
  });

  it("denies an unregistered fingerprint (minor 49, no employee number)", () => {
    const e = parseHikvisionEvent(body(fingerprintUnknown), json);
    expect(e.kind).toBe("denied");
    expect(e.employeeNo).toBeNull();
    expect(e.label).toBe("Fingerprint not registered");
  });

  it("denies an unregistered card", () => {
    expect(parseHikvisionEvent(body(cardUnknown), json).kind).toBe("denied");
  });

  it("ignores the door unlock/lock events that wrap every good scan", () => {
    expect(parseHikvisionEvent(body(doorUnlocked), json).kind).toBe("other");
    expect(parseHikvisionEvent(body(doorLocked), json).kind).toBe("other");
  });

  it("recognises the inactive videoloss keep-alive as a heartbeat", () => {
    expect(parseHikvisionEvent(body(keepAlive), json).kind).toBe("heartbeat");
  });

  it("reads the same event from a multipart body (HTTP Listening shape)", () => {
    const multipart =
      '--MIME_boundary\r\nContent-Disposition: form-data; name="event_log"\r\nContent-Type: application/json\r\n\r\n' +
      body(fingerprintPass) +
      "\r\n--MIME_boundary--\r\n";
    const e = parseHikvisionEvent(multipart, "multipart/form-data; boundary=MIME_boundary");
    expect(e.kind).toBe("granted");
    expect(e.employeeNo).toBe("1");
  });

  it("never grants a pass that carries no employee number", () => {
    const e = parseHikvisionEvent(body(access(38)), json);
    expect(e.kind).not.toBe("granted");
  });

  it("marks garbage as unparseable", () => {
    expect(parseHikvisionEvent("not an event", null).kind).toBe("unparseable");
  });
});
