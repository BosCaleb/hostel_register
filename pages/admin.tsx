import React, { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeftToLine,
  ArrowRightFromLine,
  CircleAlert,
  ClockAlert,
  MessageSquareText,
  Phone,
  Search,
  Users,
} from "lucide-react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Checkbox } from "../components/Checkbox";
import { Input } from "../components/Input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../components/Select";
import { Skeleton } from "../components/Skeleton";
import { GlassPanel } from "../components/GlassPanel";
import { SectionHead } from "../components/SectionHead";
import { StatTile } from "../components/StatTile";
import {
  DetailActions,
  DetailFact,
  DetailSection,
  SplitDetail,
  SplitEmpty,
  SplitList,
  SplitRow,
  SplitView,
} from "../components/SplitView";
import { useRealtimeQuery } from "../components/FlootRealtimeProvider";
import { channels } from "../helpers/realtimeChannels";
import { formatMinutes } from "../helpers/formatMinutes";
import { hostelTime } from "../helpers/hostelTime";
import { useMe } from "../helpers/useMe";
import {
  getAdminBoard,
  type OutputType,
  type RosterEntry,
} from "../endpoints/admin/board_GET.schema";
import { getReasons, type ReasonOption } from "../endpoints/reasons_GET.schema";
import { postResolveReason } from "../endpoints/admin/resolve_reason_POST.schema";
import { postManualMovement } from "../endpoints/admin/manual_movement_POST.schema";
import { postReviewMovement } from "../endpoints/admin/review_movement_POST.schema";
import styles from "./admin.module.css";

const timeOf = (value: Date) => hostelTime.time(value);
const minutesBetween = (from: Date, to: Date | number) =>
  Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000));

/** Something a supervisor should look into: a learner away past their limit. */
type Flag = {
  movementId: number;
  learnerId: number;
  learnerName: string;
  reasonLabel: string | null;
  recordedAt: Date;
  /** Null while the learner is still out. */
  returnedAt: Date | null;
};

const AdminBoardPage = () => {
  const queryClient = useQueryClient();
  const schoolId = useMe().data?.me?.school?.id ?? null;
  const [tick, setTick] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  /** Sign-outs ticked in the "Needs a reason" queue, by movement id. */
  const [picked, setPicked] = useState<Set<number>>(new Set());
  // The detail pane's small forms. Cleared whenever another learner is opened.
  const [chosenReason, setChosenReason] = useState("");
  const [handReason, setHandReason] = useState("");
  const [missedReason, setMissedReason] = useState("");
  const [manualNote, setManualNote] = useState("");
  const [missedAt, setMissedAt] = useState("");
  const [reviewNote, setReviewNote] = useState("");

  // Minutes-out ticks locally so the board stays truthful between pushes.
  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const boardQuery = useRealtimeQuery<OutputType>({
    queryKey: ["admin", "board"],
    queryFn: () => getAdminBoard(),
    channel: schoolId === null ? null : channels.board(schoolId),
  });

  const [reasons, setReasons] = useState<ReasonOption[]>([]);
  useEffect(() => {
    let cancelled = false;
    getReasons()
      .then((r) => {
        if (!cancelled) setReasons(r.reasons);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const board = boardQuery.data;
  const roster = board?.roster ?? [];

  // Recompute minutes-out and overdue against the local clock so the numbers
  // keep moving between realtime pushes.
  const live = useMemo(
    () =>
      roster.map((entry) => {
        if (!entry.isOut || !entry.recordedAt) return entry;
        return {
          ...entry,
          minutesOut: minutesBetween(entry.recordedAt, tick),
          overdue: entry.expectedReturnAt
            ? new Date(entry.expectedReturnAt).getTime() < tick
            : false,
        };
      }),
    [roster, tick],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return live;
    return live.filter((l) =>
      [l.firstName, l.lastName, l.code, l.house ?? "", l.grade != null ? `grade ${l.grade}` : ""]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [live, search]);

  const selected = live.find((l) => l.learnerId === selectedId) ?? null;
  const outCount = live.filter((l) => l.isOut).length;
  const overdueCount = live.filter((l) => l.overdue).length;

  // Scans that still need a reason. Longest-out first, so a new scan joins the
  // end of the list and nothing jumps under the supervisor's finger.
  const pending = live.filter((l) => l.isOut && l.pendingReason && l.movementId !== null);
  const pickedNow = pending.filter((p) => picked.has(p.movementId as number));

  const flags: Flag[] = [
    ...live
      .filter((l) => l.isOut && l.flagAt && !l.reviewed && new Date(l.flagAt).getTime() < tick)
      .map((l) => ({
        movementId: l.movementId as number,
        learnerId: l.learnerId,
        learnerName: `${l.firstName} ${l.lastName}`,
        reasonLabel: l.reasonLabel,
        recordedAt: l.recordedAt as Date,
        returnedAt: null,
      })),
    ...(board?.lateReturns ?? []),
  ];
  const selectedFlags = flags.filter((f) => f.learnerId === selectedId);

  const open = (learnerId: number) => {
    setSelectedId(learnerId);
    setChosenReason("");
    setHandReason("");
    setMissedReason("");
    setManualNote("");
    setMissedAt("");
    setReviewNote("");
  };

  /** Runs one action against the server, reports it, and reloads the board. */
  const act = async (work: () => Promise<string>, failure: string) => {
    setBusy(true);
    try {
      toast.success(await work());
      void queryClient.invalidateQueries({ queryKey: ["admin", "board"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : failure);
    } finally {
      setBusy(false);
    }
  };

  const setReason = (movementIds: number[], reasonId: number) =>
    act(async () => {
      const result = await postResolveReason({ movementIds, reasonId });
      setPicked(new Set());
      setChosenReason("");
      const who = result.updated === 1 ? "1 learner" : `${result.updated} learners`;
      const sms =
        result.smsFailed > 0
          ? ` ${result.smsFailed} parent SMS could not be sent.`
          : result.smsSent > 0
            ? ` ${result.smsSent} parent SMS sent.`
            : "";
      return `${result.reasonLabel} set for ${who}.${sms}`;
    }, "Could not set that reason.");

  const moveByHand = (entry: RosterEntry, direction: "in" | "out") =>
    act(async () => {
      await postManualMovement({
        learnerId: entry.learnerId,
        direction,
        reasonId: direction === "out" ? Number(handReason) : null,
        note: manualNote.trim() || null,
      });
      setHandReason("");
      setManualNote("");
      return `${entry.firstName} ${entry.lastName} signed ${direction} by hand.`;
    }, "Could not record that.");

  const addMissedScan = (entry: RosterEntry) =>
    act(async () => {
      const receipt = await postManualMovement({
        learnerId: entry.learnerId,
        at: hostelTime.fromInput(missedAt),
        reasonId: missedReason ? Number(missedReason) : null,
      });
      setMissedAt("");
      setMissedReason("");
      return `Added: ${entry.firstName} signed ${receipt.direction} at ${timeOf(receipt.recordedAt)}. Later scans were corrected to fit.`;
    }, "Could not add that scan.");

  const clearFlag = (flag: Flag) =>
    act(async () => {
      await postReviewMovement({ movementId: flag.movementId, note: reviewNote.trim() });
      setReviewNote("");
      return `Flag cleared for ${flag.learnerName}.`;
    }, "Could not clear that flag.");

  const statusOf = (entry: RosterEntry) => {
    if (!entry.isOut) return { dot: "green" as const, word: "In the hostel" };
    if (entry.overdue) return { dot: "red" as const, word: "Overdue" };
    return { dot: "orange" as const, word: "Signed out" };
  };

  const reasonSelect = (value: string, onChange: (value: string) => void, placeholder: string) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={styles.reasonSelect} aria-label={placeholder}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {reasons.map((r) => (
          <SelectItem key={r.id} value={String(r.id)}>
            {r.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <>
      <Helmet>
        <title>Live board · Hostel Register</title>
        <meta name="description" content="Who is signed out of the hostel right now." />
      </Helmet>

      <SectionHead
        index="01"
        eyebrow="Live"
        title="Live board"
        description="Every boarder and where they are right now. Updates the moment a learner scans."
      />

      {boardQuery.isPending ? (
        <div className={styles.statRow}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className={styles.statSkeleton} />
          ))}
        </div>
      ) : boardQuery.isError ? (
        <GlassPanel className={styles.errorPanel}>
          <CircleAlert className={styles.errorPanelIcon} />
          <div>
            <p className={styles.errorPanelTitle}>The board could not be loaded.</p>
            <p className={styles.errorPanelBody}>{boardQuery.error.message}</p>
          </div>
          <Button variant="outline" size="lg" onClick={() => void boardQuery.refetch()}>
            Try again
          </Button>
        </GlassPanel>
      ) : (
        board && (
          <>
            <div className={styles.statRow}>
              <StatTile
                label="In the hostel"
                value={board.counts.boarders - outCount}
                caption={`of ${board.counts.boarders} boarders`}
                tone="green"
              />
              <StatTile label="Signed out" value={outCount} caption="currently away" tone="orange" />
              <StatTile
                label="Overdue"
                value={overdueCount}
                caption="past expected return"
                tone={overdueCount > 0 ? "red" : "neutral"}
              />
              <StatTile
                label="Needs a reason"
                value={pending.length}
                caption="parents not yet told"
                tone={pending.length > 0 ? "orange" : "neutral"}
              />
              <StatTile
                label="To review"
                value={flags.length}
                caption="away past their limit"
                tone={flags.length > 0 ? "red" : "neutral"}
              />
            </div>

            {pending.length > 0 && (
              <GlassPanel solid as="section" className={styles.queue} aria-label="Needs a reason">
                <div className={styles.queueHead}>
                  <h2 className={styles.queueTitle}>
                    Needs a reason <span className={styles.queueCount}>{pending.length}</span>
                  </h2>
                  <label className={styles.queueAll}>
                    <Checkbox
                      checked={pickedNow.length === pending.length}
                      onChange={(e) =>
                        setPicked(new Set(e.target.checked ? pending.map((p) => p.movementId as number) : []))
                      }
                    />
                    Select all
                  </label>
                </div>

                <ul className={styles.queueList}>
                  {pending.map((p) => (
                    <li key={p.movementId}>
                      <label className={styles.queueRow}>
                        <Checkbox
                          checked={picked.has(p.movementId as number)}
                          onChange={(e) => {
                            const next = new Set(picked);
                            if (e.target.checked) next.add(p.movementId as number);
                            else next.delete(p.movementId as number);
                            setPicked(next);
                          }}
                        />
                        <span className={styles.queueName}>
                          {p.firstName} {p.lastName}
                        </span>
                        <span className={styles.queueMeta}>
                          {[p.grade != null ? `Gr ${p.grade}` : null, p.house].filter(Boolean).join(" · ")}
                        </span>
                        <span className={styles.queueTime}>{p.recordedAt ? timeOf(p.recordedAt) : ""}</span>
                      </label>
                    </li>
                  ))}
                </ul>

                <div className={styles.queueBar}>
                  <span className={styles.queueHint}>
                    {pickedNow.length === 0
                      ? "Tick the learners who left for the same reason, then choose it."
                      : `${pickedNow.length} selected. Choose their reason:`}
                  </span>
                  <div className={styles.queueReasons}>
                    {reasons.map((r) => (
                      <Button
                        key={r.id}
                        variant="outline"
                        size="lg"
                        disabled={pickedNow.length === 0 || busy}
                        title={r.notifyParents ? "Parents are sent an SMS" : "No SMS to parents"}
                        onClick={() =>
                          void setReason(
                            pickedNow.map((p) => p.movementId as number),
                            r.id,
                          )
                        }
                      >
                        {r.notifyParents && <MessageSquareText />}
                        {r.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </GlassPanel>
            )}

            {flags.length > 0 && (
              <GlassPanel solid as="section" className={styles.flags} aria-label="To review">
                <h2 className={styles.queueTitle}>
                  To review <span className={styles.flagCount}>{flags.length}</span>
                </h2>
                <p className={styles.queueHint}>
                  Away longer than their limit. Open each one, check on the learner, then note what you
                  found.
                </p>
                <ul className={styles.flagList}>
                  {flags.map((f) => (
                    <li key={f.movementId}>
                      <button type="button" className={styles.flagRow} onClick={() => open(f.learnerId)}>
                        <ClockAlert className={styles.flagIcon} />
                        <span className={styles.queueName}>{f.learnerName}</span>
                        <span className={styles.flagWhat}>
                          {f.returnedAt
                            ? `Back after ${formatMinutes(minutesBetween(f.recordedAt, f.returnedAt))}`
                            : `Still out, ${formatMinutes(minutesBetween(f.recordedAt, tick))}`}
                        </span>
                        <span className={styles.queueMeta}>{f.reasonLabel ?? "No reason"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </GlassPanel>
            )}

            <SplitView>
              <SplitList
                title="Boarders"
                count={`${filtered.length}/${live.length}`}
                toolbar={
                  <div className={styles.searchRow}>
                    <Search className={styles.searchIcon} />
                    <Input
                      value={search}
                      placeholder="Search by name, code, grade or house"
                      onChange={(e) => setSearch(e.target.value)}
                      className={styles.searchInput}
                    />
                  </div>
                }
              >
                {filtered.length === 0 ? (
                  <div className={styles.listEmpty}>
                    <p className={styles.listEmptyText}>
                      {live.length === 0 ? "No active boarders yet." : "Nothing matches that search."}
                    </p>
                  </div>
                ) : (
                  filtered.map((entry) => {
                    const status = statusOf(entry);
                    return (
                      <SplitRow
                        key={entry.learnerId}
                        selected={entry.learnerId === selectedId}
                        onSelect={() => open(entry.learnerId)}
                        dot={status.dot}
                        title={`${entry.firstName} ${entry.lastName}`}
                        meta={[
                          entry.grade != null ? `Gr ${entry.grade}` : null,
                          entry.house,
                          `#${entry.code}`,
                        ]
                          .filter(Boolean)
                          .join("  ·  ")}
                        trailing={
                          entry.isOut && entry.recordedAt ? (
                            <>
                              <span className={styles.rowClock}>{timeOf(entry.recordedAt)}</span>
                              <span className={entry.overdue ? styles.rowAwayOverdue : styles.rowAway}>
                                {formatMinutes(entry.minutesOut ?? 0)} out
                              </span>
                            </>
                          ) : (
                            <span className={styles.rowIn}>In</span>
                          )
                        }
                      />
                    );
                  })
                )}
              </SplitList>

              {selected === null ? (
                <SplitDetail>
                  <SplitEmpty
                    icon={Users}
                    title="Pick a learner on the left"
                    body="Their status, reason, expected return and parents' numbers appear here."
                  />
                </SplitDetail>
              ) : (
                <SplitDetail
                  eyebrow={statusOf(selected).word}
                  title={`${selected.firstName} ${selected.lastName}`}
                >
                  {selectedFlags.map((flag) => (
                    <DetailSection
                      key={flag.movementId}
                      title="To review"
                      hint={
                        flag.returnedAt
                          ? `Signed out at ${timeOf(flag.recordedAt)} on ${hostelTime.longDate(flag.recordedAt)} and came back ${formatMinutes(minutesBetween(flag.recordedAt, flag.returnedAt))} later. That is longer than the limit.`
                          : `Out since ${timeOf(flag.recordedAt)} on ${hostelTime.longDate(flag.recordedAt)}. That is longer than the limit.`
                      }
                    >
                      <p className={styles.flagHelp}>
                        If the reason is wrong (an out weekend, a stay with a friend), change it below. If a
                        scan was missed, add it under &ldquo;Missed a scan&rdquo;. Otherwise write what you
                        found and clear the flag.
                      </p>
                      <div className={styles.reasonPicker}>
                        {reasonSelect(chosenReason, setChosenReason, "Change the reason")}
                        <Button
                          variant="outline"
                          size="lg"
                          disabled={!chosenReason || busy}
                          onClick={() => void setReason([flag.movementId], Number(chosenReason))}
                        >
                          Change reason
                        </Button>
                      </div>
                      <div className={styles.reasonPicker}>
                        <Input
                          value={reviewNote}
                          placeholder="What you found, e.g. Stayed at a friend, mother confirmed"
                          aria-label="What you found"
                          maxLength={500}
                          onChange={(e) => setReviewNote(e.target.value)}
                          className={styles.noteInput}
                        />
                        <Button
                          size="lg"
                          disabled={!reviewNote.trim() || busy}
                          onClick={() => void clearFlag(flag)}
                        >
                          Clear flag
                        </Button>
                      </div>
                    </DetailSection>
                  ))}

                  <DetailSection title="Right now">
                    <DetailFact
                      label="Status"
                      tone={selected.overdue ? "red" : selected.isOut ? "orange" : "green"}
                    >
                      {selected.isOut
                        ? selected.overdue
                          ? "Overdue — past their expected return"
                          : "Signed out of the hostel"
                        : "In the hostel"}
                    </DetailFact>

                    {selected.isOut && (
                      <>
                        <DetailFact label="Reason">
                          {selected.pendingReason ? (
                            <Badge variant="warning">No reason was given</Badge>
                          ) : (
                            `${selected.reasonLabel ?? "—"}${selected.reasonAuto ? "  ·  set automatically" : ""}`
                          )}
                        </DetailFact>
                        <DetailFact label="Signed out at">
                          {selected.recordedAt ? timeOf(selected.recordedAt) : "—"}
                          {selected.minutesOut != null
                            ? `  ·  ${formatMinutes(selected.minutesOut)} ago`
                            : ""}
                        </DetailFact>
                        <DetailFact label="Recorded by">
                          {selected.method === "manual"
                            ? `Entered by hand${selected.recordedBy ? ` by ${selected.recordedBy}` : ""}`
                            : selected.method === "fingerprint"
                              ? "Fingerprint scanner"
                              : "Door keypad"}
                        </DetailFact>
                        <DetailFact label="Expected back" tone={selected.overdue ? "red" : undefined}>
                          {selected.expectedReturnAt
                            ? `${timeOf(selected.expectedReturnAt)}${selected.overdue ? " — overdue" : ""}`
                            : "Open-ended — no return time set"}
                        </DetailFact>
                        <DetailFact
                          label="Parents told"
                          tone={selected.smsSent > 0 ? "green" : selected.smsFailed > 0 ? "red" : undefined}
                        >
                          {selected.smsSent > 0
                            ? `Yes — ${selected.smsSent} message${selected.smsSent === 1 ? "" : "s"} sent`
                            : selected.smsFailed > 0
                              ? `${selected.smsFailed} message${selected.smsFailed === 1 ? "" : "s"} failed to send`
                              : selected.pendingReason
                                ? "Not yet — no reason has been set"
                                : "No — this reason does not message parents"}
                        </DetailFact>
                      </>
                    )}

                    <DetailFact label="Grade & house">
                      {[
                        selected.grade != null ? `Grade ${selected.grade}` : null,
                        selected.house,
                      ]
                        .filter(Boolean)
                        .join("  ·  ") || "Not set"}
                    </DetailFact>
                    <DetailFact label="Kiosk code">
                      <code className={styles.code}>{selected.code}</code>
                    </DetailFact>
                  </DetailSection>

                  {selected.isOut && selected.movementId !== null && selectedFlags.length === 0 && (
                    <DetailSection
                      title={selected.pendingReason ? "Set the missing reason" : "Change the reason"}
                      hint={
                        selected.pendingReason
                          ? "This learner scanned out and nobody at home has been told yet. Choosing a reason that messages parents sends it now."
                          : "Use this if the wrong reason was set. Parents who were already sent an SMS are not sent another."
                      }
                    >
                      <div className={styles.reasonPicker}>
                        {reasonSelect(chosenReason, setChosenReason, "Choose a reason")}
                        <Button
                          size="lg"
                          disabled={!chosenReason || busy}
                          onClick={() => void setReason([selected.movementId as number], Number(chosenReason))}
                        >
                          <MessageSquareText />
                          Save reason
                        </Button>
                      </div>
                    </DetailSection>
                  )}

                  <DetailSection
                    title="Parents & guardians"
                    hint={
                      selected.guardians.length === 0
                        ? undefined
                        : "A tick means this person is texted when the learner signs out for a reason that notifies parents."
                    }
                  >
                    {selected.guardians.length === 0 ? (
                      <p className={styles.noGuardians}>
                        No parent or guardian is on this learner&rsquo;s record, so nobody can be told when
                        they sign out. Add one on the Learners screen.
                      </p>
                    ) : (
                      <ul className={styles.guardianList}>
                        {selected.guardians.map((g) => (
                          <li key={g.id} className={styles.guardianRow}>
                            <div className={styles.guardianWho}>
                              <span className={styles.guardianName}>{g.name}</span>
                              {g.relationship && (
                                <span className={styles.guardianRel}>{g.relationship}</span>
                              )}
                            </div>
                            <a className={styles.guardianPhone} href={`tel:${g.phone}`}>
                              <Phone className={styles.guardianPhoneIcon} />
                              {g.phone}
                            </a>
                            {g.receivesSms ? (
                              <Badge variant="success">Gets the SMS</Badge>
                            ) : (
                              <Badge variant="secondary">No SMS</Badge>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </DetailSection>

                  {!selected.isOut && (
                    <DetailSection
                      title="Sign out by hand"
                      hint="Only when the scanner cannot be used. It is recorded under your name as entered by hand, and a reason is required."
                    >
                      <div className={styles.reasonPicker}>
                        {reasonSelect(handReason, setHandReason, "Choose a reason")}
                        <Input
                          value={manualNote}
                          placeholder="Note (optional), e.g. Scanner was off"
                          aria-label="Note"
                          maxLength={500}
                          onChange={(e) => setManualNote(e.target.value)}
                          className={styles.noteInput}
                        />
                        <Button
                          size="lg"
                          disabled={!handReason || busy}
                          onClick={() => void moveByHand(selected, "out")}
                        >
                          <ArrowRightFromLine />
                          Sign {selected.firstName} out
                        </Button>
                      </div>
                    </DetailSection>
                  )}

                  <DetailSection
                    title="Missed a scan"
                    hint={`If ${selected.firstName} walked past the scanner, enter when it happened. Scans after that time are corrected to fit. Choose a reason too if it was a sign-out.`}
                  >
                    <div className={styles.reasonPicker}>
                      <Input
                        type="datetime-local"
                        value={missedAt}
                        max={hostelTime.toInput(new Date(tick))}
                        aria-label="When it happened"
                        onChange={(e) => setMissedAt(e.target.value)}
                        className={styles.whenInput}
                      />
                      {reasonSelect(missedReason, setMissedReason, "Reason, if it was a sign-out")}
                      <Button
                        variant="outline"
                        size="lg"
                        disabled={!missedAt || busy}
                        onClick={() => void addMissedScan(selected)}
                      >
                        Add missed scan
                      </Button>
                    </div>
                  </DetailSection>

                  {selected.isOut && (
                    <DetailActions>
                      <Button size="lg" disabled={busy} onClick={() => void moveByHand(selected, "in")}>
                        <ArrowLeftToLine />
                        Sign {selected.firstName} back in
                      </Button>
                      <span className={styles.actionHint}>
                        Use this only when the learner is back but the scanner did not read them.
                      </span>
                    </DetailActions>
                  )}
                </SplitDetail>
              )}
            </SplitView>
          </>
        )
      )}
    </>
  );
};

export default AdminBoardPage;
