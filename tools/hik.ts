/**
 * Talk to a Hikvision terminal over ISAPI.
 *
 *   npx tsx tools/hik.ts users                 # every enrolled user -> captures/users.json
 *   npx tsx tools/hik.ts get <path>            # any GET, e.g. /ISAPI/AccessControl/capabilities
 *   npx tsx tools/hik.ts put <path> <file>     # PUT a JSON/XML file
 *
 * Options: --device 192.168.0.64 (or HIK_DEVICE). Password from HIK_PASSWORD or prompted.
 * Output is also written to captures/ (gitignored) so it can be reviewed later.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { deviceFromEnv, isapi, type Device } from "./hikClient";

const OUT = path.resolve(import.meta.dirname, "..", "captures");
mkdirSync(OUT, { recursive: true });

const argv = process.argv.slice(2);
const flag = (name: string) => {
  const i = argv.indexOf(`--${name}`);
  if (i === -1) return undefined;
  const value = argv[i + 1];
  argv.splice(i, 2);
  return value;
};
const deviceHost = flag("device");
const [command, target, file] = argv;

const save = (name: string, content: string) => {
  const p = path.join(OUT, name);
  writeFileSync(p, content);
  return p;
};

type HikUser = {
  employeeNo: string;
  name?: string;
  userType?: string;
  numOfCard?: number;
  numOfFP?: number;
  numOfFace?: number;
  Valid?: { enable?: boolean; beginTime?: string; endTime?: string };
  [k: string]: unknown;
};

/** Pages through UserInfo/Search until the device stops answering "MORE". */
const listUsers = async (dev: Device) => {
  const searchID = randomUUID();
  const users: HikUser[] = [];
  for (let position = 0; ; ) {
    const { status, text } = await isapi(dev, "POST", "/ISAPI/AccessControl/UserInfo/Search?format=json", {
      UserInfoSearchCond: { searchID, searchResultPosition: position, maxResults: 30 },
    });
    if (status !== 200) throw new Error(`UserInfo/Search failed (${status}): ${text.slice(0, 300)}`);
    const page = JSON.parse(text).UserInfoSearch ?? {};
    const batch: HikUser[] = page.UserInfo ?? [];
    users.push(...batch);
    position += batch.length;
    if (page.responseStatusStrg !== "MORE" || batch.length === 0) break;
  }
  return users;
};

const main = async () => {
  if (!command || !["users", "get", "put"].includes(command)) {
    console.log("Usage: npx tsx tools/hik.ts users | get <path> | put <path> <file>  [--device <ip>]");
    process.exit(1);
  }
  const dev = await deviceFromEnv(deviceHost);

  if (command === "users") {
    const users = await listUsers(dev);
    const saved = save("users.json", JSON.stringify(users, null, 2));
    console.log(`${users.length} user(s) on ${dev.host}:\n`);
    console.log("employeeNo".padEnd(12) + "name".padEnd(28) + "FP  card  type");
    for (const u of users) {
      console.log(
        String(u.employeeNo).padEnd(12) +
          String(u.name ?? "").padEnd(28) +
          String(u.numOfFP ?? "-").padEnd(4) +
          String(u.numOfCard ?? "-").padEnd(6) +
          String(u.userType ?? ""),
      );
    }
    console.log(`\nSaved to ${saved}`);
    return;
  }

  if (!target) throw new Error("Give an ISAPI path, e.g. /ISAPI/AccessControl/capabilities");

  const { status, text } =
    command === "get"
      ? await isapi(dev, "GET", target)
      : await isapi(dev, "PUT", target, readFileSync(file ?? "", "utf8"));

  const name = `${command}${target.replace(/[^A-Za-z0-9]+/g, "_")}.txt`;
  console.log(`HTTP ${status}\n${text}`);
  console.log(`\nSaved to ${save(name, text)}`);
};

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
