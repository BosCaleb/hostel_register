import { pickAutoReason } from "./autoReason";

const school = { label: "School", autoDays: "12345", autoStart: "06:30", autoEnd: "07:45" };
const church = { label: "Church", autoDays: "0", autoStart: "08:00", autoEnd: "09:00" };
const town = { label: "Town", autoDays: null, autoStart: null, autoEnd: null };
const reasons = [town, school, church];

// Hostel time is UTC+2, so 05:00Z is 07:00 in the hostel. 16 Nov 2026 is a Monday.
describe("pickAutoReason", () => {
  it("picks the reason whose window covers a weekday morning scan", () => {
    expect(pickAutoReason(reasons, new Date("2026-11-16T05:00:00Z"))?.label).toBe("School");
  });

  it("includes both ends of the window", () => {
    expect(pickAutoReason(reasons, new Date("2026-11-16T04:30:00Z"))?.label).toBe("School");
    expect(pickAutoReason(reasons, new Date("2026-11-16T05:45:00Z"))?.label).toBe("School");
  });

  it("picks nothing outside the window", () => {
    expect(pickAutoReason(reasons, new Date("2026-11-16T05:46:00Z"))).toBeNull();
    expect(pickAutoReason(reasons, new Date("2026-11-16T04:29:00Z"))).toBeNull();
  });

  it("picks nothing on a day the window does not run", () => {
    // Saturday 21 Nov, 07:00 in the hostel.
    expect(pickAutoReason(reasons, new Date("2026-11-21T05:00:00Z"))).toBeNull();
  });

  it("uses the hostel's weekday, not UTC's", () => {
    // 22:30Z on Saturday is already 00:30 on Sunday in the hostel: too early for church.
    expect(pickAutoReason(reasons, new Date("2026-11-21T22:30:00Z"))).toBeNull();
    // 06:30Z on Sunday is 08:30 in the hostel.
    expect(pickAutoReason(reasons, new Date("2026-11-22T06:30:00Z"))?.label).toBe("Church");
  });
});
