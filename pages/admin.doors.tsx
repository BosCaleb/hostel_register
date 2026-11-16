import React, { useState } from "react";
import { Helmet } from "react-helmet";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, CircleAlert, Copy, DoorOpen, ExternalLink, Plus, RefreshCw } from "lucide-react";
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
  DetailFact,
  DetailField,
  DetailSection,
  SplitDetail,
  SplitEmpty,
  SplitList,
  SplitRow,
  SplitView,
  StepBlock,
  ToggleRow,
} from "../components/SplitView";
import { getAdminDoors, type AdminDoor } from "../endpoints/admin/doors_GET.schema";
import { postDoorSave, type InputType as DoorInput } from "../endpoints/admin/door_save_POST.schema";
import { hostelTime } from "../helpers/hostelTime";
import { useMe } from "../helpers/useMe";
import styles from "./admin.doors.module.css";

type Draft = {
  id: number | null;
  /** A hostel id as text; "" until one is chosen. Only asked for when there is more than one. */
  hostel: string;
  name: string;
  location: string;
  externalId: string;
  isActive: boolean;
  rotateToken: boolean;
};

const emptyDraft = (): Draft => ({
  id: null,
  hostel: "",
  name: "",
  location: "",
  externalId: "",
  isActive: true,
  rotateToken: false,
});

const toDraft = (door: AdminDoor): Draft => ({
  id: door.id,
  hostel: String(door.hostelId),
  name: door.name,
  location: door.location ?? "",
  externalId: door.externalId ?? "",
  isActive: door.isActive,
  rotateToken: false,
});

/** A long address with a copy button — the one thing people get wrong here. */
const CopyLine = ({ value, label }: { value: string; label: string }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Could not copy — select the address and copy it by hand.");
    }
  };
  return (
    <div className={styles.copyLine}>
      <code className={styles.code}>{value}</code>
      <Button variant="outline" size="lg" onClick={() => void copy()} aria-label={label}>
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
};

const AdminDoorsPage = () => {
  const queryClient = useQueryClient();
  const hostels = useMe().data?.me?.hostels ?? [];
  const [selectedId, setSelectedId] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);

  const doorsQuery = useQuery({
    queryKey: ["admin", "doors"],
    queryFn: () => getAdminDoors(),
  });

  const saveMutation = useMutation({
    mutationFn: (input: DoorInput) => postDoorSave(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "doors"] });
      void queryClient.invalidateQueries({ queryKey: ["doors"] });
    },
  });

  const doors = doorsQuery.data?.doors ?? [];
  const selectedDoor = doors.find((d) => d.id === selectedId) ?? null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const webhookUrl = (door: AdminDoor) => `${origin}/_api/scanner/event?token=${door.webhookToken}`;
  const kioskUrl = (door: AdminDoor) =>
    door.externalId ? `${origin}/?door=${encodeURIComponent(door.externalId)}` : origin;

  const cancel = () => {
    if (selectedId === "new") {
      setSelectedId(null);
      setDraft(null);
      return;
    }
    const original = doors.find((d) => d.id === selectedId);
    setDraft(original ? toDraft(original) : null);
  };

  const save = async () => {
    if (!draft) return;
    try {
      const result = await saveMutation.mutateAsync({
        id: draft.id,
        hostelId: draft.hostel ? Number(draft.hostel) : null,
        name: draft.name.trim(),
        location: draft.location.trim() || null,
        externalId: draft.externalId.trim() || null,
        isActive: draft.isActive,
        rotateToken: draft.rotateToken,
      });
      toast.success(
        draft.rotateToken
          ? "Saved with a new address — update the scanner before the next sign-out."
          : draft.id
            ? "Changes saved."
            : "Door added.",
      );
      setSelectedId(result.id);
      setDraft({ ...draft, id: result.id, rotateToken: false });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save that door.");
    }
  };

  return (
    <>
      <Helmet>
        <title>Doors &amp; scanners · Hostel Register</title>
        <meta name="description" content="Hikvision scanner setup for each hostel door." />
      </Helmet>

      <SectionHead
        index="04"
        eyebrow="Hardware"
        title="Doors & scanners"
        description="One entry per hostel door. Pick a door on the left and follow the numbered steps to connect its scanner and tablet."
      />

      {doorsQuery.isError ? (
        <GlassPanel className={styles.errorPanel}>
          <CircleAlert className={styles.errorPanelIcon} />
          <p className={styles.errorPanelBody}>{doorsQuery.error.message}</p>
        </GlassPanel>
      ) : (
        <SplitView>
          <SplitList
            title="Doors"
            count={doors.length}
            actions={
              <Button
                size="lg"
                onClick={() => {
                  setSelectedId("new");
                  setDraft(emptyDraft());
                }}
              >
                <Plus />
                Add door
              </Button>
            }
          >
            {doorsQuery.isPending ? (
              <div className={styles.listLoading}>
                {[0, 1].map((i) => (
                  <Skeleton key={i} className={styles.rowSkeleton} />
                ))}
              </div>
            ) : doors.length === 0 ? (
              <div className={styles.listEmpty}>
                <p className={styles.listEmptyText}>
                  No doors yet. Add one for each scanner in the hostel.
                </p>
              </div>
            ) : (
              doors.map((door) => (
                <SplitRow
                  key={door.id}
                  selected={door.id === selectedId}
                  onSelect={() => {
                    setSelectedId(door.id);
                    setDraft(toDraft(door));
                  }}
                  dot={!door.isActive ? "muted" : door.lastSeenAt ? "green" : "orange"}
                  title={door.name}
                  meta={door.location ?? "No location set"}
                  trailing={
                    !door.isActive ? (
                      <span className={styles.tagMuted}>Off</span>
                    ) : door.lastSeenAt ? (
                      <span className={styles.tagSeen}>{hostelTime.time(door.lastSeenAt)}</span>
                    ) : (
                      <span className={styles.tagWarn}>Not connected</span>
                    )
                  }
                />
              ))
            )}
          </SplitList>

          {draft === null ? (
            <SplitDetail>
              <SplitEmpty
                icon={DoorOpen}
                title="Pick a door on the left"
                body="Each door has its own address for the scanner to send to, and its own address for the tablet. Both appear here with step-by-step instructions."
              />
            </SplitDetail>
          ) : (
            <SplitDetail
              eyebrow={draft.id ? "Setting up" : "New door"}
              title={draft.id ? draft.name || "Door" : "Add a door"}
              actions={
                selectedDoor ? (
                  !selectedDoor.isActive ? (
                    <Badge variant="secondary">Not accepting scans</Badge>
                  ) : selectedDoor.lastSeenAt ? (
                    <Badge variant="success">
                      Last scan {hostelTime.time(selectedDoor.lastSeenAt)}
                    </Badge>
                  ) : (
                    <Badge variant="warning">Never connected</Badge>
                  )
                ) : undefined
              }
            >
              {selectedDoor ? (
                <>
                  <DetailSection title="Connect this door">
                    <StepBlock step={1} title="connect the scanner through the hostel bridge">
                      <p className={styles.stepText}>
                        The DS-K1T804AMF cannot send to the internet itself. An always-on computer at the
                        hostel reads its scans and forwards them here. Give that computer this address as its
                        <strong> --forward</strong> value, together with the scanner&rsquo;s IP address.
                      </p>
                      <CopyLine value={webhookUrl(selectedDoor)} label="Copy the scanner address" />
                      <p className={styles.stepWarn}>
                        This address is a password. Anyone who has it can record sign-ins at this door, so
                        do not email it or put it in a shared document.
                      </p>
                    </StepBlock>

                    <StepBlock step={2} title="optional: a tablet at this door">
                      <p className={styles.stepText}>
                        Not needed: scans record by themselves and reasons are set on the live board. A
                        tablet showing this address only lets a learner see their scan and type their code
                        if the scanner is down.
                      </p>
                      <CopyLine value={kioskUrl(selectedDoor)} label="Copy the tablet address" />
                      {!selectedDoor.externalId && (
                        <p className={styles.stepWarn}>
                          This door has no device id yet, so the address above is the plain kiosk and will
                          not receive this scanner&rsquo;s events. Set a device id further down, save, then
                          copy the address again.
                        </p>
                      )}
                      <Button variant="outline" size="lg" asChild className={styles.openButton}>
                        <a href={kioskUrl(selectedDoor)} target="_blank" rel="noreferrer">
                          <ExternalLink />
                          Open the tablet page
                        </a>
                      </Button>
                    </StepBlock>

                    <StepBlock step={3} title="link each learner's finger">
                      <p className={styles.stepText}>
                        Enrol every boarder on the scanner itself, then copy the person number the device
                        gives them into that learner&rsquo;s <strong>fingerprint id</strong> on the
                        Learners screen. That number is the only thing joining a finger to a name — without
                        it the scanner sees a stranger.
                      </p>
                    </StepBlock>
                  </DetailSection>

                  <DetailSection title="How this door is doing">
                    <DetailFact
                      label="Last scan"
                      tone={selectedDoor.lastSeenAt ? "green" : "orange"}
                    >
                      {selectedDoor.lastSeenAt
                        ? `${hostelTime.longDate(selectedDoor.lastSeenAt)} at ${hostelTime.time(selectedDoor.lastSeenAt)}`
                        : "Nothing has arrived from this scanner yet."}
                    </DetailFact>
                    <DetailFact label="Movements recorded">
                      {selectedDoor.eventCount}
                    </DetailFact>
                    <DetailFact label="Device id">
                      {selectedDoor.externalId ? (
                        <code className={styles.inlineCode}>{selectedDoor.externalId}</code>
                      ) : (
                        "Not set"
                      )}
                    </DetailFact>
                  </DetailSection>
                </>
              ) : (
                <DetailSection
                  title="Before the steps appear"
                  hint="Fill in the name and device id below and press Save changes. The scanner and tablet addresses are created at that moment, and the numbered setup steps open here."
                >
                  <React.Fragment />
                </DetailSection>
              )}

              <DetailSection title="Door settings">
                {hostels.length > 1 && (
                  <DetailField label="Hostel" hint="Only learners of this hostel are recognised at this door.">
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
                <DetailField label="Name" hint="What staff call this door.">
                  <Input
                    value={draft.name}
                    placeholder="Main entrance scanner"
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  />
                </DetailField>

                <DetailField label="Location" hint="Where in the hostel it stands.">
                  <Input
                    value={draft.location}
                    placeholder="Main entrance"
                    onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                  />
                </DetailField>

                <DetailField
                  label="Device id"
                  hint="Your own short label for this unit — letters, numbers and dashes. The tablet at this door opens with ?door= this exact value, so keep it simple."
                >
                  <Input
                    value={draft.externalId}
                    placeholder="HIK-MAIN-001"
                    onChange={(e) => setDraft({ ...draft, externalId: e.target.value })}
                  />
                </DetailField>

                <ToggleRow
                  label="Accepting scans"
                  hint="Turn off to make this scanner stop recording without deleting it."
                  checked={draft.isActive}
                >
                  <Switch
                    checked={draft.isActive}
                    onCheckedChange={(checked) => setDraft({ ...draft, isActive: checked })}
                  />
                </ToggleRow>

                {draft.id && (
                  <div className={draft.rotateToken ? styles.rotateWarn : undefined}>
                    <ToggleRow
                      label="Issue a new address"
                      hint="Only if the old one leaked. The moment you save, the old address stops working and the scanner must be updated with the new one by hand — until then this door records nothing."
                      checked={draft.rotateToken}
                    >
                      <Switch
                        checked={draft.rotateToken}
                        onCheckedChange={(checked) => setDraft({ ...draft, rotateToken: checked })}
                      />
                    </ToggleRow>
                    {draft.rotateToken && (
                      <p className={styles.rotateNotice}>
                        <RefreshCw className={styles.rotateIcon} />
                        Saving now replaces this door&rsquo;s address. Have the scanner in front of you.
                      </p>
                    )}
                  </div>
                )}
              </DetailSection>

              <DetailActions>
                <Button
                  size="lg"
                  onClick={() => void save()}
                  disabled={
                    !draft.name.trim() || (hostels.length > 1 && !draft.hostel) || saveMutation.isPending
                  }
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

export default AdminDoorsPage;
