import React, { useEffect, useState } from "react";
import { Helmet } from "react-helmet";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, LogOut, Plus, UserPlus } from "lucide-react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/Select";
import { Switch } from "../components/Switch";
import { BrandBackdrop } from "../components/BrandBackdrop";
import { SectionHead } from "../components/SectionHead";
import { StatEdgeMark } from "../components/StatEdgeMark";
import {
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
import { useMe } from "../helpers/useMe";
import { postAuthLogout } from "../endpoints/auth/logout_POST.schema";
import {
  getStatedgeOverview,
  type ConsoleSchool,
  type ConsoleUser,
} from "../endpoints/statedge/overview_GET.schema";
import { postSchoolSave } from "../endpoints/statedge/school_save_POST.schema";
import { postHostelSave } from "../endpoints/statedge/hostel_save_POST.schema";
import { postUserSave } from "../endpoints/statedge/user_save_POST.schema";
import { postOpenSchool } from "../endpoints/statedge/open_school_POST.schema";
import styles from "./statedge.module.css";

type SchoolDraft = { id: number | null; name: string; limitHours: string; isActive: boolean };
type UserDraft = {
  id: number | null;
  displayName: string;
  email: string;
  /** "all", or a hostel id as text. */
  hostel: string;
  password: string;
  isActive: boolean;
};

const schoolDraft = (school?: ConsoleSchool): SchoolDraft => ({
  id: school?.id ?? null,
  name: school?.name ?? "",
  limitHours: String((school?.defaultMaxAwayMinutes ?? 720) / 60),
  isActive: school?.isActive ?? true,
});

const userDraft = (user?: ConsoleUser): UserDraft => ({
  id: user?.id ?? null,
  displayName: user?.displayName ?? "",
  email: user?.email ?? "",
  hostel: user?.hostelId != null ? String(user.hostelId) : "all",
  password: "",
  isActive: user?.isActive ?? true,
});

/** StatEdge's own screen: schools, their hostels, and the people who sign in to each. */
const StatedgeConsolePage = () => {
  const queryClient = useQueryClient();
  const meQuery = useMe();
  const me = meQuery.data?.me ?? null;
  const isStatEdge = me?.role === "statedge_admin";

  useEffect(() => {
    if (meQuery.data && !isStatEdge) window.location.replace(me ? "/admin" : "/login");
  }, [meQuery.data, isStatEdge, me]);

  const overviewQuery = useQuery({
    queryKey: ["statedge", "overview"],
    queryFn: () => getStatedgeOverview(),
    enabled: isStatEdge,
  });
  const schools = overviewQuery.data?.schools ?? [];

  const [selectedId, setSelectedId] = useState<number | "new" | null>(null);
  const [school, setSchool] = useState<SchoolDraft | null>(null);
  const [hostelName, setHostelName] = useState("");
  const [user, setUser] = useState<UserDraft | null>(null);
  const [busy, setBusy] = useState(false);

  const current = schools.find((s) => s.id === selectedId) ?? null;

  const select = (target: ConsoleSchool | "new") => {
    setSelectedId(target === "new" ? "new" : target.id);
    setSchool(schoolDraft(target === "new" ? undefined : target));
    setHostelName("");
    setUser(null);
  };

  /** Runs one save, reports it, and reloads the list. */
  const act = async (work: () => Promise<string>, failure: string) => {
    setBusy(true);
    try {
      toast.success(await work());
      await queryClient.invalidateQueries({ queryKey: ["statedge", "overview"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : failure);
    } finally {
      setBusy(false);
    }
  };

  const limitHours = Number(school?.limitHours);
  const schoolValid = Boolean(school?.name.trim()) && limitHours >= 1 && limitHours <= 168;

  const saveSchool = () =>
    act(async () => {
      if (!school) return "";
      const saved = await postSchoolSave({
        id: school.id,
        name: school.name.trim(),
        defaultMaxAwayMinutes: Math.round(limitHours * 60),
        isActive: school.isActive,
      });
      setSelectedId(saved.id);
      setSchool({ ...school, id: saved.id });
      return school.id ? "School saved." : "School added. Now add its hostel and its first user.";
    }, "Could not save that school.");

  const addHostel = () =>
    act(async () => {
      if (!current) return "";
      await postHostelSave({ schoolId: current.id, name: hostelName.trim() });
      setHostelName("");
      return "Hostel added.";
    }, "Could not add that hostel.");

  const userValid =
    user !== null &&
    Boolean(user.displayName.trim()) &&
    /^\S+@\S+\.\S+$/.test(user.email.trim()) &&
    (user.id ? user.password === "" || user.password.length >= 10 : user.password.length >= 10);

  const saveUser = () =>
    act(async () => {
      if (!current || !user) return "";
      await postUserSave({
        id: user.id,
        schoolId: current.id,
        hostelId: user.hostel === "all" ? null : Number(user.hostel),
        email: user.email.trim(),
        displayName: user.displayName.trim(),
        password: user.password || null,
        isActive: user.isActive,
      });
      const message = user.password
        ? `Saved. Give ${user.displayName.trim()} the temporary password; they must change it at their first sign-in.`
        : "User saved.";
      setUser(null);
      return message;
    }, "Could not save that user.");

  const openSchool = async (schoolId: number) => {
    setBusy(true);
    try {
      await postOpenSchool({ schoolId });
      // A full page load, so the live connection starts again for this school.
      window.location.assign("/admin");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open that school.");
      setBusy(false);
    }
  };

  const signOut = async () => {
    await postAuthLogout().catch(() => undefined);
    window.location.assign("/login");
  };

  if (!isStatEdge) return null;

  return (
    <div className={styles.page}>
      <Helmet>
        <title>StatEdge console · Hostel Register</title>
      </Helmet>
      <BrandBackdrop intensity="ambient" />

      <div className={styles.container}>
        <header className={styles.topBar}>
          <StatEdgeMark variant="lockup" className={styles.logo} />
          <Button variant="outline" size="md" onClick={() => void signOut()}>
            <LogOut />
            Sign out
          </Button>
        </header>

        <main>
        <SectionHead
          eyebrow="StatEdge"
          title="Schools"
          description="Set up each school, its hostels and the staff who sign in. Open a school to work in its board, learners, reasons and doors."
        />

        <SplitView>
          <SplitList
            title="Schools"
            count={schools.length}
            actions={
              <Button size="lg" onClick={() => select("new")}>
                <Plus />
                Add school
              </Button>
            }
          >
            {schools.length === 0 ? (
              <p className={styles.empty}>
                {overviewQuery.isPending
                  ? "Loading…"
                  : overviewQuery.isError
                    ? overviewQuery.error.message
                    : "No schools yet. Use Add school to set up the first one."}
              </p>
            ) : (
              schools.map((s) => (
                <SplitRow
                  key={s.id}
                  selected={s.id === selectedId}
                  onSelect={() => select(s)}
                  dot={s.isActive ? "green" : "muted"}
                  title={s.name}
                  meta={`${s.hostels.length} hostel${s.hostels.length === 1 ? "" : "s"}  ·  ${s.users.length} user${s.users.length === 1 ? "" : "s"}`}
                  trailing={s.isActive ? null : <span className={styles.tagMuted}>Off</span>}
                />
              ))
            )}
          </SplitList>

          {school === null ? (
            <SplitDetail>
              <SplitEmpty
                icon={Building2}
                title="Pick a school on the left"
                body="Its hostels and users open here. Use Add school for a new one."
              />
            </SplitDetail>
          ) : (
            <SplitDetail
              eyebrow={school.id ? "School" : "New school"}
              title={school.id ? school.name || "School" : "Add a school"}
              actions={
                current && current.hostels.length > 0 ? (
                  <Button size="lg" disabled={busy} onClick={() => void openSchool(current.id)}>
                    Open this school
                  </Button>
                ) : undefined
              }
            >
              <DetailSection title="Details">
                <FieldGrid>
                  <DetailField label="School name">
                    <Input
                      value={school.name}
                      placeholder="Paarl Girls' High School"
                      onChange={(e) => setSchool({ ...school, name: e.target.value })}
                    />
                  </DetailField>
                  <DetailField
                    label="Flag a learner after (hours)"
                    hint="A learner away longer than this is flagged for the hostel mother to look into. A reason with a longer expected time, such as an out weekend, uses its own time instead."
                  >
                    <Input
                      type="number"
                      min={1}
                      max={168}
                      value={school.limitHours}
                      onChange={(e) => setSchool({ ...school, limitHours: e.target.value })}
                    />
                  </DetailField>
                </FieldGrid>
                <ToggleRow
                  label="School is active"
                  hint="Turn off to stop everyone at this school from signing in. Nothing is deleted."
                  checked={school.isActive}
                >
                  <Switch
                    checked={school.isActive}
                    onCheckedChange={(checked) => setSchool({ ...school, isActive: checked })}
                  />
                </ToggleRow>
                <div className={styles.formActions}>
                  <Button size="lg" disabled={!schoolValid || busy} onClick={() => void saveSchool()}>
                    {school.id ? "Save school" : "Add school"}
                  </Button>
                </div>
              </DetailSection>

              {current && (
                <>
                  <DetailSection
                    title="Hostels"
                    hint="Learners and doors belong to a hostel. A user can be limited to one hostel or see all of them."
                  >
                    {current.hostels.length === 0 ? (
                      <p className={styles.empty}>No hostel yet. Add one before opening this school.</p>
                    ) : (
                      <ul className={styles.plainList}>
                        {current.hostels.map((h) => (
                          <li key={h.id} className={styles.plainRow}>
                            {h.name}
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className={styles.inlineForm}>
                      <Input
                        value={hostelName}
                        placeholder="Hostel name, e.g. Boys' hostel"
                        aria-label="New hostel name"
                        onChange={(e) => setHostelName(e.target.value)}
                      />
                      <Button
                        variant="outline"
                        size="lg"
                        disabled={!hostelName.trim() || busy}
                        onClick={() => void addHostel()}
                      >
                        <Plus />
                        Add hostel
                      </Button>
                    </div>
                  </DetailSection>

                  <DetailSection
                    title="Users"
                    hint="Each person signs in with their email address and a password. You set a temporary password; they must choose their own at their first sign-in."
                  >
                    {current.users.length === 0 ? (
                      <p className={styles.empty}>No users yet.</p>
                    ) : (
                      <ul className={styles.plainList}>
                        {current.users.map((u) => (
                          <li key={u.id}>
                            <button type="button" className={styles.userRow} onClick={() => setUser(userDraft(u))}>
                              <span className={styles.userName}>{u.displayName}</span>
                              <span className={styles.userMeta}>{u.email}</span>
                              <span className={styles.userMeta}>
                                {u.hostelId === null
                                  ? "All hostels"
                                  : (current.hostels.find((h) => h.id === u.hostelId)?.name ?? "")}
                              </span>
                              {!u.isActive ? (
                                <Badge variant="secondary">Off</Badge>
                              ) : u.mustChangePassword ? (
                                <Badge variant="warning">Temporary password</Badge>
                              ) : (
                                <Badge variant="success">Active</Badge>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}

                    {user === null ? (
                      <Button variant="outline" size="lg" onClick={() => setUser(userDraft())}>
                        <UserPlus />
                        Add user
                      </Button>
                    ) : (
                      <div className={styles.userForm}>
                        <FieldGrid>
                          <DetailField label="Name">
                            <Input
                              value={user.displayName}
                              placeholder="Mrs Jacobs"
                              onChange={(e) => setUser({ ...user, displayName: e.target.value })}
                            />
                          </DetailField>
                          <DetailField label="Email address">
                            <Input
                              type="email"
                              value={user.email}
                              placeholder="hostel@school.co.za"
                              onChange={(e) => setUser({ ...user, email: e.target.value })}
                            />
                          </DetailField>
                        </FieldGrid>
                        <FieldGrid>
                          <DetailField label="Can see">
                            <Select value={user.hostel} onValueChange={(hostel) => setUser({ ...user, hostel })}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="all">All hostels</SelectItem>
                                {current.hostels.map((h) => (
                                  <SelectItem key={h.id} value={String(h.id)}>
                                    {h.name} only
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </DetailField>
                          <DetailField
                            label={user.id ? "Reset password (optional)" : "Temporary password"}
                            hint={
                              user.id
                                ? "Leave blank to keep their password. Typing one signs them out everywhere and they must change it at their next sign-in."
                                : "At least 10 characters. Pass it on by phone or in person."
                            }
                          >
                            <Input
                              value={user.password}
                              autoComplete="off"
                              onChange={(e) => setUser({ ...user, password: e.target.value })}
                            />
                          </DetailField>
                        </FieldGrid>
                        {user.id && (
                          <ToggleRow
                            label="Can sign in"
                            hint="Turn off when this person leaves the school. They are signed out at once."
                            checked={user.isActive}
                          >
                            <Switch
                              checked={user.isActive}
                              onCheckedChange={(checked) => setUser({ ...user, isActive: checked })}
                            />
                          </ToggleRow>
                        )}
                        <div className={styles.formActions}>
                          <Button size="lg" disabled={!userValid || busy} onClick={() => void saveUser()}>
                            {user.id ? "Save user" : "Add user"}
                          </Button>
                          <Button variant="outline" size="lg" disabled={busy} onClick={() => setUser(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    )}
                  </DetailSection>
                </>
              )}
            </SplitDetail>
          )}
        </SplitView>
        </main>
      </div>
    </div>
  );
};

export default StatedgeConsolePage;
