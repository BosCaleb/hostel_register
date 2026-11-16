import React, { useMemo, useState } from "react";
import { Helmet } from "react-helmet";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CircleAlert,
  MessageSquareOff,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/Select";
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
import { getAdminLearners, type LearnerRow } from "../endpoints/admin/learners_GET.schema";
import {
  postLearnerSave,
  type InputType as LearnerInput,
} from "../endpoints/admin/learner_save_POST.schema";
import { useMe } from "../helpers/useMe";
import styles from "./admin.learners.module.css";

type GuardianDraft = {
  id: number | null;
  name: string;
  relationship: string;
  phone: string;
  receivesSms: boolean;
};

type Draft = {
  id: number | null;
  /** A hostel id as text; "" until one is chosen. Only asked for when there is more than one. */
  hostel: string;
  code: string;
  firstName: string;
  lastName: string;
  grade: string;
  house: string;
  fingerprintId: string;
  isActive: boolean;
  guardians: GuardianDraft[];
};

const blankGuardian = (): GuardianDraft => ({
  id: null,
  name: "",
  relationship: "",
  phone: "",
  receivesSms: true,
});

const emptyDraft = (): Draft => ({
  id: null,
  hostel: "",
  code: "",
  firstName: "",
  lastName: "",
  grade: "",
  house: "",
  fingerprintId: "",
  isActive: true,
  guardians: [blankGuardian()],
});

const toDraft = (learner: LearnerRow): Draft => ({
  id: learner.id,
  hostel: String(learner.hostelId),
  code: learner.code,
  firstName: learner.firstName,
  lastName: learner.lastName,
  grade: learner.grade != null ? String(learner.grade) : "",
  house: learner.house ?? "",
  fingerprintId: learner.fingerprintId ?? "",
  isActive: learner.isActive,
  guardians: learner.guardians.length
    ? learner.guardians.map((g) => ({
        id: g.id,
        name: g.name,
        relationship: g.relationship ?? "",
        phone: g.phone,
        receivesSms: g.receivesSms,
      }))
    : [blankGuardian()],
});

const AdminLearnersPage = () => {
  const queryClient = useQueryClient();
  const hostels = useMe().data?.me?.hostels ?? [];
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const learnersQuery = useQuery({
    queryKey: ["admin", "learners"],
    queryFn: () => getAdminLearners(),
  });

  const saveMutation = useMutation({
    mutationFn: (input: LearnerInput) => postLearnerSave(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "learners"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "board"] });
    },
  });

  const learners = learnersQuery.data?.learners ?? [];

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return learners;
    return learners.filter((l) =>
      [l.firstName, l.lastName, l.code, l.house ?? "", l.grade != null ? `grade ${l.grade}` : ""]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [learners, search]);

  const select = (learner: LearnerRow) => {
    setSelectedId(learner.id);
    setDraft(toDraft(learner));
  };

  const startNew = () => {
    setSelectedId("new");
    setDraft(emptyDraft());
  };

  const cancel = () => {
    if (selectedId === "new") {
      setSelectedId(null);
      setDraft(null);
      return;
    }
    // Revert the pane to what is actually on record.
    const original = learners.find((l) => l.id === selectedId);
    setDraft(original ? toDraft(original) : null);
  };

  const setGuardian = (index: number, patch: Partial<GuardianDraft>) => {
    if (!draft) return;
    setDraft({
      ...draft,
      guardians: draft.guardians.map((g, i) => (i === index ? { ...g, ...patch } : g)),
    });
  };

  const save = async () => {
    if (!draft) return;
    const guardians = draft.guardians
      .filter((g) => g.name.trim() || g.phone.trim())
      .map((g) => ({
        id: g.id,
        name: g.name.trim(),
        relationship: g.relationship.trim() || null,
        phone: g.phone.trim(),
        receivesSms: g.receivesSms,
      }));

    try {
      const result = await saveMutation.mutateAsync({
        id: draft.id,
        hostelId: draft.hostel ? Number(draft.hostel) : null,
        code: draft.code.trim(),
        firstName: draft.firstName.trim(),
        lastName: draft.lastName.trim(),
        grade: draft.grade.trim() ? Number(draft.grade) : null,
        house: draft.house.trim() || null,
        fingerprintId: draft.fingerprintId.trim() || null,
        isActive: draft.isActive,
        guardians,
      });
      toast.success(draft.id ? "Changes saved." : "Learner added.");
      setSelectedId(result.id);
      setDraft({ ...draft, id: result.id });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save that learner.");
    }
  };

  const canSave =
    Boolean(draft?.code.trim()) &&
    Boolean(draft?.firstName.trim()) &&
    Boolean(draft?.lastName.trim()) &&
    (hostels.length <= 1 || Boolean(draft?.hostel));

  const noContactCount = learners.filter(
    (l) => l.isActive && l.guardians.filter((g) => g.receivesSms).length === 0,
  ).length;

  return (
    <>
      <Helmet>
        <title>Learners · Hostel Register</title>
        <meta
          name="description"
          content="Boarders, their fingerprint ids and the parents who get notified."
        />
      </Helmet>

      <SectionHead
        index="02"
        eyebrow="Roll"
        title="Learners"
        description="Every boarder, the fingerprint they scan with, and the parents who are texted when they sign out."
      />

      {noContactCount > 0 && (
        <GlassPanel className={styles.warn}>
          <MessageSquareOff className={styles.warnIcon} />
          <p className={styles.warnText}>
            {noContactCount} learner{noContactCount === 1 ? " has" : "s have"} no parent set to receive
            messages. {noContactCount === 1 ? "That learner" : "Those learners"} can still sign out, but
            nobody at home will be told.
          </p>
        </GlassPanel>
      )}

      {learnersQuery.isError ? (
        <GlassPanel className={styles.errorPanel}>
          <CircleAlert className={styles.errorPanelIcon} />
          <p className={styles.errorPanelBody}>{learnersQuery.error.message}</p>
        </GlassPanel>
      ) : (
        <SplitView>
          <SplitList
            title="Boarders"
            count={`${filtered.length}/${learners.length}`}
            actions={
              <Button size="lg" onClick={startNew}>
                <UserPlus />
                Add learner
              </Button>
            }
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
            {learnersQuery.isPending ? (
              <div className={styles.listLoading}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className={styles.rowSkeleton} />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className={styles.listEmpty}>
                <p className={styles.listEmptyText}>
                  {learners.length === 0
                    ? "No learners yet. Use Add learner to start the roll."
                    : "Nothing matches that search."}
                </p>
              </div>
            ) : (
              filtered.map((learner) => (
                <SplitRow
                  key={learner.id}
                  selected={learner.id === selectedId}
                  onSelect={() => select(learner)}
                  dot={!learner.isActive ? "muted" : learner.isOut ? "orange" : "green"}
                  title={`${learner.firstName} ${learner.lastName}`}
                  meta={[
                    learner.grade != null ? `Gr ${learner.grade}` : null,
                    learner.house,
                    `#${learner.code}`,
                  ]
                    .filter(Boolean)
                    .join("  ·  ")}
                  trailing={
                    !learner.isActive ? (
                      <span className={styles.tagMuted}>Archived</span>
                    ) : learner.guardians.filter((g) => g.receivesSms).length === 0 ? (
                      <span className={styles.tagWarn}>No contact</span>
                    ) : learner.isOut ? (
                      <span className={styles.tagOut}>Out</span>
                    ) : null
                  }
                />
              ))
            )}
          </SplitList>

          {draft === null ? (
            <SplitDetail>
              <SplitEmpty
                icon={Users}
                title="Pick a learner on the left"
                body="Their full record opens here — name, code, fingerprint and the parents who get the messages. Use Add learner for a new boarder."
              />
            </SplitDetail>
          ) : (
            <SplitDetail
              eyebrow={draft.id ? "Editing" : "New learner"}
              title={
                draft.id
                  ? `${draft.firstName || "Learner"} ${draft.lastName}`.trim()
                  : "Add a learner"
              }
            >
              <DetailSection title="Name">
                <FieldGrid>
                  <DetailField label="First name">
                    <Input
                      value={draft.firstName}
                      onChange={(e) => setDraft({ ...draft, firstName: e.target.value })}
                    />
                  </DetailField>
                  <DetailField label="Last name">
                    <Input
                      value={draft.lastName}
                      onChange={(e) => setDraft({ ...draft, lastName: e.target.value })}
                    />
                  </DetailField>
                </FieldGrid>
              </DetailSection>

              <DetailSection title="At the hostel">
                {hostels.length > 1 && (
                  <DetailField label="Hostel">
                    <Select value={draft.hostel} onValueChange={(hostel) => setDraft({ ...draft, hostel })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a hostel" />
                      </SelectTrigger>
                      <SelectContent>
                        {hostels.map((h) => (
                          <SelectItem key={h.id} value={String(h.id)}>
                            {h.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </DetailField>
                )}
                <FieldGrid columns={3}>
                  <DetailField label="Kiosk code" hint="4 digits works best on the keypad.">
                    <Input
                      value={draft.code}
                      placeholder="4821"
                      onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                    />
                  </DetailField>
                  <DetailField label="Grade">
                    <Input
                      type="number"
                      min={0}
                      max={13}
                      value={draft.grade}
                      onChange={(e) => setDraft({ ...draft, grade: e.target.value })}
                    />
                  </DetailField>
                  <DetailField label="House">
                    <Input
                      value={draft.house}
                      placeholder="Du Toit"
                      onChange={(e) => setDraft({ ...draft, house: e.target.value })}
                    />
                  </DetailField>
                </FieldGrid>

                <DetailField
                  label="Fingerprint id"
                  hint="The person number the Hikvision scanner sends. Leave it blank until the learner is enrolled on the device — without it the scanner cannot recognise them and they must use their code."
                >
                  <Input
                    value={draft.fingerprintId}
                    placeholder="HIK-PERSON-4821"
                    onChange={(e) => setDraft({ ...draft, fingerprintId: e.target.value })}
                  />
                </DetailField>
              </DetailSection>

              <DetailSection
                title="Parents & guardians"
                hint="Everyone with SMS turned on is texted the moment this learner signs out for a reason that notifies parents."
              >
                {draft.guardians.map((guardian, index) => (
                  <div key={index} className={styles.guardianCard}>
                    <div className={styles.guardianHead}>
                      <span className={styles.guardianIndex}>
                        Contact {String(index + 1).padStart(2, "0")}
                      </span>
                      <Button
                        variant="ghost"
                        size="lg"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            guardians:
                              draft.guardians.length === 1
                                ? [blankGuardian()]
                                : draft.guardians.filter((_, i) => i !== index),
                          })
                        }
                      >
                        <Trash2 />
                        Remove
                      </Button>
                    </div>

                    <FieldGrid>
                      <DetailField label="Name">
                        <Input
                          value={guardian.name}
                          placeholder="Thandi Mokoena"
                          onChange={(e) => setGuardian(index, { name: e.target.value })}
                        />
                      </DetailField>
                      <DetailField label="Relationship">
                        <Input
                          value={guardian.relationship}
                          placeholder="Mother"
                          onChange={(e) => setGuardian(index, { relationship: e.target.value })}
                        />
                      </DetailField>
                    </FieldGrid>

                    <DetailField label="Mobile number">
                      <Input
                        value={guardian.phone}
                        placeholder="082 555 0112"
                        inputMode="tel"
                        onChange={(e) => setGuardian(index, { phone: e.target.value })}
                      />
                    </DetailField>

                    <ToggleRow
                      label="Send this person the SMS"
                      hint="Turn off to keep the number on record without messaging them."
                      checked={guardian.receivesSms}
                    >
                      <Switch
                        checked={guardian.receivesSms}
                        onCheckedChange={(checked) => setGuardian(index, { receivesSms: checked })}
                      />
                    </ToggleRow>
                  </div>
                ))}

                <Button
                  variant="outline"
                  size="lg"
                  disabled={draft.guardians.length >= 6}
                  onClick={() =>
                    setDraft({ ...draft, guardians: [...draft.guardians, blankGuardian()] })
                  }
                >
                  <Plus />
                  Add another contact
                </Button>
              </DetailSection>

              <DetailSection title="Status">
                <ToggleRow
                  label="Active boarder"
                  hint="Turn off when a learner leaves the hostel. Their history stays on record and they drop off the live board."
                  checked={draft.isActive}
                >
                  <Switch
                    checked={draft.isActive}
                    onCheckedChange={(checked) => setDraft({ ...draft, isActive: checked })}
                  />
                </ToggleRow>
              </DetailSection>

              <DetailActions>
                <Button size="lg" onClick={() => void save()} disabled={!canSave || saveMutation.isPending}>
                  {saveMutation.isPending ? "Saving…" : "Save changes"}
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={cancel}
                  disabled={saveMutation.isPending}
                >
                  Cancel
                </Button>
                {!canSave && (
                  <span className={styles.saveHint}>
                    A first name, last name{hostels.length > 1 ? ", hostel" : ""} and kiosk code are needed
                    before this can be saved.
                  </span>
                )}
              </DetailActions>
            </SplitDetail>
          )}
        </SplitView>
      )}
    </>
  );
};

export default AdminLearnersPage;
