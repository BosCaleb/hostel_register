import React, { useEffect, useMemo, useState } from "react";
import { Helmet } from "react-helmet";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeftToLine,
  CircleAlert,
  MessageSquareText,
  Phone,
  Search,
  Users,
} from "lucide-react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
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
import {
  getAdminBoard,
  type OutputType,
  type RosterEntry,
} from "../endpoints/admin/board_GET.schema";
import { getReasons } from "../endpoints/reasons_GET.schema";
import { postResolveReason } from "../endpoints/admin/resolve_reason_POST.schema";
import { postKioskMovement } from "../endpoints/kiosk/movement_POST.schema";
import styles from "./admin.module.css";

const timeOf = (value: Date) => hostelTime.time(value);

/**
 * NOTE — there is deliberately NO manual "sign out" action on this screen.
 * Signing a learner out from the office would bypass the door scanner, which
 * is the only thing that proves they actually left. Raised with the user; not
 * decided. Signing a learner back IN is here, because a learner who returns to
 * a broken scanner otherwise stays "out" all night.
 */

const AdminBoardPage = () => {
  const queryClient = useQueryClient();
  const [tick, setTick] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [chosenReason, setChosenReason] = useState<string>("");
  const [busy, setBusy] = useState(false);

  // Minutes-out ticks locally so the board stays truthful between pushes.
  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const boardQuery = useRealtimeQuery<OutputType>({
    queryKey: ["admin", "board"],
    queryFn: () => getAdminBoard(),
    channel: channels.board(),
  });

  const [reasons, setReasons] = useState<{ id: number; label: string }[]>([]);
  useEffect(() => {
    let cancelled = false;
    getReasons()
      .then((r) => {
        if (!cancelled) setReasons(r.reasons.map((x) => ({ id: x.id, label: x.label })));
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
          minutesOut: Math.max(0, Math.round((tick - new Date(entry.recordedAt).getTime()) / 60_000)),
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

  const signIn = async (entry: RosterEntry) => {
    setBusy(true);
    try {
      await postKioskMovement({ learnerId: entry.learnerId, direction: "in", method: "manual" });
      toast.success(`${entry.firstName} ${entry.lastName} signed in.`);
      void queryClient.invalidateQueries({ queryKey: ["admin", "board"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign that learner in.");
    } finally {
      setBusy(false);
    }
  };

  const saveReason = async (entry: RosterEntry) => {
    if (!entry.movementId || !chosenReason) return;
    setBusy(true);
    try {
      const result = await postResolveReason({
        movementId: entry.movementId,
        reasonId: Number(chosenReason),
      });
      toast.success(
        result.sms.sent > 0
          ? `Reason set. ${result.sms.sent} parent SMS sent.`
          : "Reason set. No parent SMS for this reason.",
      );
      setChosenReason("");
      void queryClient.invalidateQueries({ queryKey: ["admin", "board"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not set that reason.");
    } finally {
      setBusy(false);
    }
  };

  const statusOf = (entry: RosterEntry) => {
    if (!entry.isOut) return { dot: "green" as const, word: "In the hostel" };
    if (entry.overdue) return { dot: "red" as const, word: "Overdue" };
    return { dot: "orange" as const, word: "Signed out" };
  };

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
                value={board.counts.pendingReason}
                caption="parents not yet told"
                tone={board.counts.pendingReason > 0 ? "orange" : "neutral"}
              />
            </div>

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
                        onSelect={() => {
                          setSelectedId(entry.learnerId);
                          setChosenReason("");
                        }}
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
                            (selected.reasonLabel ?? "—")
                          )}
                        </DetailFact>
                        <DetailFact label="Signed out at">
                          {selected.recordedAt ? timeOf(selected.recordedAt) : "—"}
                          {selected.minutesOut != null
                            ? `  ·  ${formatMinutes(selected.minutesOut)} ago`
                            : ""}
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

                  {selected.isOut && selected.pendingReason && (
                    <DetailSection
                      title="Set the missing reason"
                      hint="This learner was scanned out without choosing a reason, so nobody at home was told. Choosing a reason that messages parents sends it now."
                    >
                      <div className={styles.reasonPicker}>
                        <Select value={chosenReason} onValueChange={setChosenReason}>
                          <SelectTrigger className={styles.reasonSelect}>
                            <SelectValue placeholder="Choose a reason" />
                          </SelectTrigger>
                          <SelectContent>
                            {reasons.map((r) => (
                              <SelectItem key={r.id} value={String(r.id)}>
                                {r.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Button
                          size="lg"
                          disabled={!chosenReason || busy}
                          onClick={() => void saveReason(selected)}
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

                  {selected.isOut && (
                    <DetailActions>
                      <Button size="lg" disabled={busy} onClick={() => void signIn(selected)}>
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
