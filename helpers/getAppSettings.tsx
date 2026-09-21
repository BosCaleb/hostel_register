import { db } from "./db";

/** BACKEND ONLY. Reads the app_settings key/value rows with sane defaults. */
export const getAppSettings = async (): Promise<Record<string, string>> => {
  const rows = await db.selectFrom("appSettings").selectAll().execute();
  const settings: Record<string, string> = {
    school_name: "The Hostel",
    hostel_name: "Hostel",
    sms_provider: "simulated",
    sms_sender_id: "HOSTEL",
  };
  for (const row of rows) settings[row.key] = row.value;
  return settings;
};