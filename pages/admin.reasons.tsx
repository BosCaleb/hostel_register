import React, { useState } from "react";
import { Helmet } from "react-helmet";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CircleAlert,
  ListChecks,
  MessageSquareOff,
  MessageSquareText,
  Plus,
} from "lucide-react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Checkbox } from "../components/Checkbox";
import { Input } from "../components/Input";
import { Skeleton } from "../components/Skeleton";
import { Switch } from "../components/Switch";
import { GlassPanel } from "../components/GlassPanel";
import { SectionHead } from "../components/SectionHead";
import {
  DetailActions,
  DetailField,
  DetailSection,
  FieldGrid,
  SplitDetail,
  SplitEmpty,
  SplitList,
  SplitRow,
  SplitView,
  ToggleRow,
} from "../components/SplitView";
import { getAdminReasons, type AdminReason } from "../endpoints/admin/reasons_GET.schema";
import {
  postReasonSave,
  type InputType as ReasonInput,
} from "../endpoints/admin/reason_save_POST.schema";
import { formatMinutes } from "../helpers/formatMinutes";
import styles from "./admin.reasons.module.css";

type Draft = {
  id: number | null;
  label: string;
  description: string;
  notifyParents: boolean;
  expectedMinutes: string;
  sortOrder: string;
  isActive: boolean;
  /** Weekday digits, 0 = Sunday. Empty = this reason is never set automatically. */
  autoDays: string;
  autoStart: string;
  autoEnd: string;
};

const WEEK = [
  ["1", "Mon"],
  ["2", "Tue"],
  ["3", "Wed"],
  ["4", "Thu"],
  ["5", "Fri"],
  ["6", "Sat"],
  ["0", "Sun"],
] as const;

const emptyDraft = (): Draft => ({
  id: null,
  label: "",
  description: "",
  notifyParents: false,
  expectedMinutes: "",
  sortOrder: "100",
  isActive: true,
  autoDays: "",
  autoStart: "",
  autoEnd: "",
});

const toDraft = (reason: AdminReason): Draft => ({
  id: reason.id,
  label: reason.label,
  description: reason.description ?? "",
  notifyParents: reason.notifyParents,
  expectedMinutes: reason.expectedMinutes ? String(reason.expectedMinutes) : "",
  sortOrder: String(reason.sortOrder),
  isActive: reason.isActive,
  autoDays: reason.autoDays ?? "",
  autoStart: reason.autoStart ?? "",
  autoEnd: reason.autoEnd ?? "",
});

const AdminReasonsPage = () => {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const reasonsQuery = useQuery({
    queryKey: ["admin", "reasons"],
    queryFn: () => getAdminReasons(),
  });

  const saveMutation = useMutation({
    mutationFn: (input: ReasonInput) => postReasonSave(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "reasons"] });
      void queryClient.invalidateQueries({ queryKey: ["reasons"] });
    },
  });

  const reasons = reasonsQuery.data?.reasons ?? [];
  const smsCount = reasons.filter((r) => r.isActive && r.notifyParents).length;
  const activeCount = reasons.filter((r) => r.isActive).length;

  const select = (reason: AdminReason) => {
    setSelectedId(reason.id);
    setDraft(toDraft(reason));
  };

  const cancel = () => {
    if (selectedId === "new") {
      setSelectedId(null);
      setDraft(null);
      return;
    }
    const original = reasons.find((r) => r.id === selectedId);
    setDraft(original ? toDraft(original) : null);
  };

  const save = async () => {
    if (!draft) return;
    const minutes = draft.expectedMinutes.trim();
    try {
      const result = await saveMutation.mutateAsync({
        id: draft.id,
        label: draft.label.trim(),
        description: draft.description.trim() || null,
        notifyParents: draft.notifyParents,
        expectedMinutes: minutes ? Number(minutes) : null,
        sortOrder: Number(draft.sortOrder || "100"),
        isActive: draft.isActive,
        autoDays: draft.autoDays || null,
        autoStart: draft.autoDays ? draft.autoStart : null,
        autoEnd: draft.autoDays ? draft.autoEnd : null,
      });
      toast.success(draft.id ? "Changes saved." : "Reason added.");
      setSelectedId(result.id);
      setDraft({ ...draft, id: result.id });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save that reason.");
    }
  };

  const selectedReason = reasons.find((r) => r.id === selectedId) ?? null;

  // With any day ticked, both times are needed and the end must come after the start.
  const autoValid =
    !draft?.autoDays || (Boolean(draft.autoStart) && Boolean(draft.autoEnd) && draft.autoStart < draft.autoEnd);

  return (
    <>
      <Helmet>
        <title>Reasons · Hostel Register</title>
        <meta name="description" content="Configure the sign-out reasons learners choose from." />
      </Helmet>

      <SectionHead
        index="03"
        eyebrow="Configuration"
        title="Reasons"
        description="What a learner can choose when signing out, and which of those reach the parents."
      />

      <GlassPanel className={styles.note}>
        <MessageSquareText className={styles.noteIcon} />
        <p className={styles.noteText}>
          {smsCount} of the {activeCount} reasons in use send an SMS to the learner&rsquo;s parents. The
          rest are recorded in the register only — use those for movement inside the school grounds.
        </p>
      </GlassPanel>

      {reasonsQuery.isError ? (
        <GlassPanel className={styles.errorPanel}>
          <CircleAlert className={styles.errorPanelIcon} />
          <p className={styles.errorPanelBody}>{reasonsQuery.error.message}</p>
        </GlassPanel>
      ) : (
        <SplitView>
          <SplitList
            title="Reasons"
            count={reasons.length}
            actions={
              <Button
                size="lg"
                onClick={() => {
                  setSelectedId("new");
                  setDraft(emptyDraft());
                }}
              >
                <Plus />
                Add reason
              </Button>
            }
          >
            {reasonsQuery.isPending ? (
              <div className={styles.listLoading}>
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className={styles.rowSkeleton} />
                ))}
              </div>
            ) : reasons.length === 0 ? (
              <div className={styles.listEmpty}>
                <p className={styles.listEmptyText}>
                  No reasons yet. Add the first one — learners cannot sign out without one.
                </p>
              </div>
            ) : (
              reasons.map((reason) => (
                <SplitRow
                  key={reason.id}
                  selected={reason.id === selectedId}
                  onSelect={() => select(reason)}
                  dot={!reason.isActive ? "muted" : reason.notifyParents ? "orange" : "blue"}
                  title={reason.label}
                  meta={
                    reason.notifyParents ? "Parents are texted" : "Register only — no SMS"
                  }
                  trailing={
                    !reason.isActive ? (
                      <span className={styles.tagMuted}>Retired</span>
                    ) : (
                      <span className={styles.tagUses}>{reason.usageCount} uses</span>
                    )
                  }
                />
              ))
            )}
          </SplitList>

          {draft === null ? (
            <SplitDetail>
              <SplitEmpty
                icon={ListChecks}
                title="Pick a reason on the left"
                body="Its wording, expected return time and whether it texts parents open here."
              />
            </SplitDetail>
          ) : (
            <SplitDetail
              eyebrow={draft.id ? "Editing" : "New reason"}
              title={draft.id ? draft.label || "Reason" : "Add a reason"}
              actions={
                draft.notifyParents ? (
                  <Badge variant="success">
                    <MessageSquareText className={styles.badgeIcon} />
                    Texts parents
                  </Badge>
                ) : (
                  <Badge variant="secondary">
                    <MessageSquareOff className={styles.badgeIcon} />
                    Register only
                  </Badge>
                )
              }
            >
              <DetailSection title="What the learner sees">
                <DetailField label="Label" hint="The words on the button at the door.">
                  <Input
                    value={draft.label}
                    placeholder="Home for the weekend"
                    onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                  />
                </DetailField>

                <DetailField label="Description" hint="Small print under the label on the kiosk.">
                  <Input
                    value={draft.description}
                    placeholder="Signed out to a parent or guardian"
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  />
                </DetailField>
              </DetailSection>

              <DetailSection title="Timing and order">
                <FieldGrid>
                  <DetailField
                    label="Expected back (minutes)"
                    hint="The learner turns red on the live board after this. When it is longer than the school limit, it is also how long they may be away before they are flagged for review, so give an out weekend its full length: 72 hours is 4320."
                  >
                    <Input
                      type="number"
                      min={1}
                      value={draft.expectedMinutes}
                      placeholder="Leave blank for open-ended"
                      onChange={(e) => setDraft({ ...draft, expectedMinutes: e.target.value })}
                    />
                  </DetailField>

                  <DetailField label="Order on the kiosk" hint="Lower numbers appear first.">
                    <Input
                      type="number"
                      min={0}
                      value={draft.sortOrder}
                      onChange={(e) => setDraft({ ...draft, sortOrder: e.target.value })}
                    />
                  </DetailField>
                </FieldGrid>

                {draft.expectedMinutes.trim() && Number(draft.expectedMinutes) > 0 && (
                  <p className={styles.previewLine}>
                    A learner choosing this is expected back in{" "}
                    <strong>{formatMinutes(Number(draft.expectedMinutes))}</strong>, and turns red on the
                    board after that.
                  </p>
                )}
              </DetailSection>

              <DetailSection
                title="Set automatically"
                hint="For exits that happen at the same time every day, such as leaving for school. A fingerprint sign-out on a ticked day, between the two times, gets this reason by itself and never waits on the board."
              >
                <div className={styles.dayRow}>
                  {WEEK.map(([digit, name]) => (
                    <label key={digit} className={styles.dayPick}>
                      <Checkbox
                        checked={draft.autoDays.includes(digit)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            autoDays: e.target.checked
                              ? draft.autoDays + digit
                              : draft.autoDays.replace(digit, ""),
                          })
                        }
                      />
                      {name}
                    </label>
                  ))}
                </div>
                {draft.autoDays && (
                  <FieldGrid>
                    <DetailField label="From">
                      <Input
                        type="time"
                        className={styles.timeInput}
                        value={draft.autoStart}
                        onChange={(e) => setDraft({ ...draft, autoStart: e.target.value })}
                      />
                    </DetailField>
                    <DetailField label="Until">
                      <Input
                        type="time"
                        className={styles.timeInput}
                        value={draft.autoEnd}
                        onChange={(e) => setDraft({ ...draft, autoEnd: e.target.value })}
                      />
                    </DetailField>
                  </FieldGrid>
                )}
                {!autoValid && (
                  <p className={styles.previewLine}>
                    Enter both times, with &ldquo;Until&rdquo; later than &ldquo;From&rdquo;.
                  </p>
                )}
              </DetailSection>

              <DetailSection title="Settings">
                <ToggleRow
                  label="Send parents an SMS"
                  hint="Every guardian on the learner's record who is set to receive messages is texted the moment this reason is chosen."
                  checked={draft.notifyParents}
                >
                  <Switch
                    checked={draft.notifyParents}
                    onCheckedChange={(checked) => setDraft({ ...draft, notifyParents: checked })}
                  />
                </ToggleRow>

                <ToggleRow
                  label="Available on the kiosk"
                  hint="Turn off to retire the reason. Past records keep it, but learners can no longer pick it."
                  checked={draft.isActive}
                >
                  <Switch
                    checked={draft.isActive}
                    onCheckedChange={(checked) => setDraft({ ...draft, isActive: checked })}
                  />
                </ToggleRow>

                {selectedReason && (
                  <p className={styles.usageLine}>
                    Chosen {selectedReason.usageCount} time
                    {selectedReason.usageCount === 1 ? "" : "s"} so far. Renaming it does not change past
                    records — the old wording stays in the register.
                  </p>
                )}
              </DetailSection>

              <DetailActions>
                <Button
                  size="lg"
                  onClick={() => void save()}
                  disabled={!draft.label.trim() || !autoValid || saveMutation.isPending}
                >
                  {saveMutation.isPending ? "Saving…" : "Save changes"}
                </Button>
                <Button variant="outline" size="lg" onClick={cancel} disabled={saveMutation.isPending}>
                  Cancel
                </Button>
              </DetailActions>
            </SplitDetail>
          )}
        </SplitView>
      )}
    </>
  );
};

export default AdminReasonsPage;
