import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftToLine,
  ArrowRightFromLine,
  Delete,
  Fingerprint,
  KeyRound,
  MessageSquareText,
  Settings2,
  TriangleAlert,
  X,
} from "lucide-react";
import { Button } from "../components/Button";
import { Skeleton } from "../components/Skeleton";
import { BrandBackdrop } from "../components/BrandBackdrop";
import { Eyebrow } from "../components/Eyebrow";
import { StatEdgeMark } from "../components/StatEdgeMark";
import { useRealtimeChannel } from "../components/FlootRealtimeProvider";
import { channels } from "../helpers/realtimeChannels";
import { hostelTime } from "../helpers/hostelTime";
import { useMe } from "../helpers/useMe";
import { getReasons, type ReasonOption } from "../endpoints/reasons_GET.schema";
import { getDoors } from "../endpoints/doors_GET.schema";
import { postKioskIdentify } from "../endpoints/kiosk/identify_POST.schema";
import { postKioskMovement } from "../endpoints/kiosk/movement_POST.schema";
import type { MovementReceipt } from "../helpers/recordMovement";
import styles from "./_index.module.css";

type Learner = {
  id: number;
  code: string;
  firstName: string;
  lastName: string;
  grade: number | null;
  house: string | null;
};

type Stage = "idle" | "keypad" | "identified" | "reason" | "working" | "done";

/** Realtime arrives as JSON, so date fields come back as strings. */
const reviveReceipt = (raw: MovementReceipt): MovementReceipt => ({
  ...raw,
  recordedAt: new Date(raw.recordedAt),
  expectedReturnAt: raw.expectedReturnAt ? new Date(raw.expectedReturnAt) : null,
});

const greetingFor = (date: Date) => {
  const hour = hostelTime.hour(date);
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

const KioskPage = () => {
  const [searchParams] = useSearchParams();
  const doorParam = searchParams.get("door");

  // The kiosk shows learners, so a signed-in staff member has to open it first.
  const signedOut = useMe().data?.me === null;
  useEffect(() => {
    if (signedOut) window.location.replace("/login");
  }, [signedOut]);

  const [now, setNow] = useState(() => new Date());
  const [stage, setStage] = useState<Stage>("idle");
  const [entry, setEntry] = useState("");
  const [learner, setLearner] = useState<Learner | null>(null);
  const [learnerIsOut, setLearnerIsOut] = useState(false);
  const [receipt, setReceipt] = useState<MovementReceipt | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reasonsQuery = useQuery({
    queryKey: ["reasons"],
    queryFn: () => getReasons(),
    staleTime: 60_000,
  });
  const doorsQuery = useQuery({
    queryKey: ["doors"],
    queryFn: () => getDoors(),
    staleTime: 5 * 60_000,
  });

  const door = useMemo(() => {
    const doors = doorsQuery.data?.doors ?? [];
    if (doorParam) return doors.find((d) => d.externalId === doorParam) ?? doors[0] ?? null;
    return doors[0] ?? null;
  }, [doorsQuery.data, doorParam]);

  const branding = doorsQuery.data?.branding;

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const reset = useCallback(() => {
    setStage("idle");
    setEntry("");
    setLearner(null);
    setLearnerIsOut(false);
    setReceipt(null);
    setError(null);
  }, []);

  // Nobody should walk away leaving their name on a door screen.
  const stageRef = useRef(stage);
  stageRef.current = stage;
  useEffect(() => {
    if (stage === "idle" || stage === "working") return;
    const timeout = stage === "done" ? 8000 : 45000;
    const t = setTimeout(reset, timeout);
    return () => clearTimeout(t);
  }, [stage, reset, receipt, learner]);

  // The Hikvision reader at this door talks to this screen.
  const doorChannel = door?.externalId ? channels.door(door.externalId) : null;

  useRealtimeChannel(doorChannel, (message: any) => {
    if (!message || typeof message !== "object") return;

    if (message.type === "identified" && message.learner) {
      setError(null);
      setLearner(message.learner as Learner);
      setLearnerIsOut(false);
      // They scanned from inside the hostel, so they are on their way out —
      // go straight to the reason grid rather than making them tap twice.
      setStage("reason");
      return;
    }

    if (message.type === "completed" && message.receipt) {
      setError(null);
      setReceipt(reviveReceipt(message.receipt as MovementReceipt));
      setStage("done");
      return;
    }

    if (message.type === "unknown") {
      setError("That fingerprint is not linked to a learner yet. Ask the supervisor.");
      setStage("keypad");
      setEntry("");
    }
  });

  const identifyByCode = async (code: string) => {
    setStage("working");
    setError(null);
    try {
      const result = await postKioskIdentify({ code });
      setLearner(result.learner);
      setLearnerIsOut(result.isOut);
      setStage("identified");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not find that learner.");
      setEntry("");
      setStage("keypad");
    }
  };

  const pressKey = (key: string) => {
    setError(null);
    if (key === "del") {
      setEntry((e) => e.slice(0, -1));
      return;
    }
    const next = (entry + key).slice(0, 4);
    setEntry(next);
    if (next.length === 4) void identifyByCode(next);
  };

  const submitMovement = async (direction: "out" | "in", reasonId: number | null) => {
    if (!learner) return;
    setStage("working");
    setError(null);
    try {
      const result = await postKioskMovement({
        learnerId: learner.id,
        direction,
        reasonId,
        method: "code",
        deviceId: door?.id ?? null,
      });
      setReceipt(result);
      setStage("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record that.");
      setStage(direction === "out" ? "reason" : "identified");
    }
  };

  const clock = useMemo(() => hostelTime.time(now), [now]);
  const dateLabel = useMemo(() => hostelTime.longDate(now), [now]);

  const reasons: ReasonOption[] = reasonsQuery.data?.reasons ?? [];

  return (
    <>
      <Helmet>
        <title>Hostel Door · Sign In &amp; Out</title>
        <meta name="description" content="Fingerprint sign in and sign out for the school hostel." />
      </Helmet>

      <div className={styles.kiosk}>
        <BrandBackdrop intensity="hero" />

        <header className={styles.topBar}>
          <div className={styles.brand}>
            <span className={styles.schoolName}>{branding?.schoolName ?? "Hostel Register"}</span>
            <span className={styles.doorLine}>
              <span className={styles.liveDot} aria-hidden="true" />
              {doorsQuery.isFetching && !door ? "Connecting…" : (door?.name ?? "No door configured")}
            </span>
          </div>

          <div className={styles.clockBlock}>
            <span className={styles.clock}>{clock}</span>
            <span className={styles.date}>{dateLabel}</span>
          </div>

          <Button asChild variant="ghost" size="icon-lg" className={styles.adminLink}>
            <Link to="/admin" aria-label="Supervisor area">
              <Settings2 />
            </Link>
          </Button>
        </header>

        <main className={styles.stage}>
          {stage === "idle" && (
            <div className={styles.idle}>
              <div className={styles.scanTarget}>
                <span className={styles.scanRing} aria-hidden="true" />
                <span className={styles.scanRingTwo} aria-hidden="true" />
                <Fingerprint className={styles.scanIcon} />
              </div>
              <Eyebrow className={styles.stageEyebrow}>Hostel Register</Eyebrow>
              <h1 className={styles.headline}>Place your finger on the scanner</h1>
              <p className={styles.subhead}>
                Sign out before you leave. Sign in the moment you are back.
              </p>
              <Button
                variant="outline"
                size="lg"
                className={styles.altAction}
                onClick={() => {
                  setStage("keypad");
                  setEntry("");
                }}
              >
                <KeyRound />
                Scanner not working? Use your code
              </Button>
            </div>
          )}

          {stage === "keypad" && (
            <div className={styles.keypadStage}>
              <Eyebrow className={styles.stageEyebrow}>Manual entry</Eyebrow>
              <h1 className={styles.headline}>Enter your learner code</h1>
              <div className={styles.pinRow} aria-live="polite">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`${styles.pinCell} ${entry.length > i ? styles.pinCellFilled : ""}`}
                  >
                    {entry[i] ? "•" : ""}
                  </span>
                ))}
              </div>
              {error && (
                <p className={styles.errorText}>
                  <TriangleAlert className={styles.errorIcon} />
                  {error}
                </p>
              )}
              <div className={styles.keypad}>
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((k) => (
                  <button key={k} type="button" className={styles.key} onClick={() => pressKey(k)}>
                    {k}
                  </button>
                ))}
                <button type="button" className={`${styles.key} ${styles.keyMuted}`} onClick={reset}>
                  <X className={styles.keyIcon} />
                </button>
                <button type="button" className={styles.key} onClick={() => pressKey("0")}>
                  0
                </button>
                <button
                  type="button"
                  className={`${styles.key} ${styles.keyMuted}`}
                  onClick={() => pressKey("del")}
                >
                  <Delete className={styles.keyIcon} />
                </button>
              </div>
            </div>
          )}

          {stage === "working" && (
            <div className={styles.working}>
              <Skeleton className={styles.workingBar} />
              <p className={styles.subhead}>One moment…</p>
            </div>
          )}

          {stage === "identified" && learner && (
            <div className={styles.identified}>
              <Eyebrow className={styles.stageEyebrow}>{greetingFor(now)}</Eyebrow>
              <h1 className={styles.learnerName}>
                {learner.firstName} {learner.lastName}
              </h1>
              <p className={styles.learnerMeta}>
                {[
                  learner.grade ? `Grade ${learner.grade}` : null,
                  learner.house ? `${learner.house} House` : null,
                  `#${learner.code}`,
                ]
                  .filter(Boolean)
                  .join("  ·  ")}
              </p>

              <div className={styles.statusLine}>
                <span
                  className={`${styles.statusDot} ${learnerIsOut ? styles.statusDotOut : styles.statusDotIn}`}
                  aria-hidden="true"
                />
                {learnerIsOut ? "Currently signed OUT" : "Currently signed IN"}
              </div>

              {error && (
                <p className={styles.errorText}>
                  <TriangleAlert className={styles.errorIcon} />
                  {error}
                </p>
              )}

              <div className={styles.choiceRow}>
                {learnerIsOut ? (
                  <button
                    type="button"
                    className={`${styles.choice} ${styles.choiceIn}`}
                    onClick={() => void submitMovement("in", null)}
                  >
                    <ArrowLeftToLine className={styles.choiceIcon} />
                    <span className={styles.choiceLabel}>Sign in</span>
                    <span className={styles.choiceHint}>I am back at the hostel</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className={`${styles.choice} ${styles.choiceOut}`}
                    onClick={() => setStage("reason")}
                  >
                    <ArrowRightFromLine className={styles.choiceIcon} />
                    <span className={styles.choiceLabel}>Sign out</span>
                    <span className={styles.choiceHint}>I am leaving the hostel</span>
                  </button>
                )}
              </div>

              <Button variant="ghost" size="lg" onClick={reset} className={styles.cancel}>
                Not you? Cancel
              </Button>
            </div>
          )}

          {stage === "reason" && learner && (
            <div className={styles.reasonStage}>
              <Eyebrow className={styles.stageEyebrow}>
                {learner.firstName} {learner.lastName} · #{learner.code}
              </Eyebrow>
              <h1 className={styles.headline}>Why are you signing out?</h1>

              {error && (
                <p className={styles.errorText}>
                  <TriangleAlert className={styles.errorIcon} />
                  {error}
                </p>
              )}

              {reasonsQuery.isPending ? (
                <div className={styles.reasonGrid}>
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className={styles.reasonSkeleton} />
                  ))}
                </div>
              ) : reasons.length === 0 ? (
                <p className={styles.errorText}>
                  No sign-out reasons have been set up yet. A supervisor must add them in the admin area.
                </p>
              ) : (
                <div className={styles.reasonGrid}>
                  {reasons.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={styles.reasonTile}
                      onClick={() => void submitMovement("out", r.id)}
                    >
                      <span className={styles.reasonLabel}>{r.label}</span>
                      {r.description && <span className={styles.reasonDesc}>{r.description}</span>}
                      <span className={styles.reasonFoot}>
                        {r.notifyParents ? (
                          <span className={styles.reasonNotify}>
                            <MessageSquareText className={styles.reasonNotifyIcon} />
                            Parents notified
                          </span>
                        ) : (
                          <span className={styles.reasonQuiet}>Register only</span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <Button variant="ghost" size="lg" onClick={reset} className={styles.cancel}>
                Cancel
              </Button>
            </div>
          )}

          {stage === "done" && receipt && (
            <div className={styles.receipt}>
              <div
                className={`${styles.stamp} ${receipt.direction === "out" ? styles.stampOut : styles.stampIn}`}
              >
                {receipt.direction === "out" ? "SIGNED OUT" : "SIGNED IN"}
              </div>
              <h1 className={styles.receiptName}>
                {receipt.learner.firstName} {receipt.learner.lastName}
              </h1>
              <p className={styles.receiptTime}>
                <span className={styles.receiptClock}>{hostelTime.time(receipt.recordedAt)}</span>
                {receipt.reason ? <span className={styles.receiptSep}>·</span> : null}
                {receipt.reason ? receipt.reason.label : null}
                {receipt.direction === "in" && receipt.awayMinutes != null ? (
                  <>
                    <span className={styles.receiptSep}>·</span>
                    {`away ${Math.floor(receipt.awayMinutes / 60)}h ${receipt.awayMinutes % 60}m`}
                  </>
                ) : null}
              </p>

              {receipt.sms.sent > 0 && (
                <p className={styles.receiptSms}>
                  <MessageSquareText className={styles.receiptSmsIcon} />
                  SMS sent to{" "}
                  {receipt.sms.recipients
                    .filter((r) => r.status === "sent")
                    .map((r) => r.name)
                    .join(", ")}
                </p>
              )}
              {receipt.sms.failed > 0 && (
                <p className={styles.receiptWarn}>
                  <TriangleAlert className={styles.receiptSmsIcon} />
                  {receipt.sms.failed} parent message{receipt.sms.failed === 1 ? "" : "s"} could not be sent — the
                  supervisor has been left a record.
                </p>
              )}
              {!receipt.sms.attempted && receipt.direction === "out" && (
                <p className={styles.receiptQuiet}>Recorded for the hostel register only.</p>
              )}

              <Button variant="outline" size="lg" onClick={reset} className={styles.cancel}>
                Done
              </Button>
            </div>
          )}
        </main>

        <footer className={styles.footBar}>
          <span className={styles.footHostel}>{branding?.hostelName ?? ""}</span>
          <StatEdgeMark powered />
        </footer>
      </div>
    </>
  );
};

export default KioskPage;
