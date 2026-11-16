import React, { useEffect } from "react";
import { Link, NavLink } from "react-router-dom";
import { ClipboardList, DoorOpen, ListChecks, LogOut, Monitor, Settings, Users } from "lucide-react";
import { Button } from "./Button";
import { BrandBackdrop } from "./BrandBackdrop";
import { StatEdgeMark } from "./StatEdgeMark";
import { useMe } from "../helpers/useMe";
import { postAuthLogout } from "../endpoints/auth/logout_POST.schema";
import { postOpenSchool } from "../endpoints/statedge/open_school_POST.schema";
import styles from "./AdminLayout.module.css";

const navItems = [
  { to: "/admin", label: "Live board", index: "01", icon: ClipboardList, end: true, statedgeOnly: false },
  { to: "/admin/learners", label: "Learners", index: "02", icon: Users, end: false, statedgeOnly: false },
  { to: "/admin/reasons", label: "Reasons", index: "03", icon: ListChecks, end: false, statedgeOnly: false },
  // Doors hold the scanner's secret address, so only StatEdge sets them up.
  { to: "/admin/doors", label: "Doors", index: "04", icon: DoorOpen, end: false, statedgeOnly: true },
];

export const AdminLayout = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => {
  const { data } = useMe();
  const me = data?.me ?? null;
  const allowed = me !== null && !me.mustChangePassword && me.school !== null;

  // Not signed in, or no school to work in: leave. A full page load, so the
  // live connection starts again with the right access.
  useEffect(() => {
    if (!data || allowed) return;
    window.location.replace(me && !me.mustChangePassword ? "/statedge" : "/login");
  }, [data, allowed, me]);

  if (!allowed || !me) return null;

  const isStatEdge = me.role === "statedge_admin";

  const signOut = async () => {
    await postAuthLogout().catch(() => undefined);
    window.location.assign("/login");
  };

  const backToConsole = async () => {
    await postOpenSchool({ schoolId: null }).catch(() => undefined);
    window.location.assign("/statedge");
  };

  return (
    <div className={`${styles.shell} ${className || ""}`}>
      <BrandBackdrop intensity="ambient" />

      <aside className={styles.sidebar}>
        <Link to="/admin" className={styles.brand}>
          <StatEdgeMark variant="lockup" className={styles.brandLogo} />
          <span className={styles.product}>Hostel Register</span>
        </Link>

        <nav className={styles.nav}>
          <span className={styles.navHeading}>{me.school?.name ?? "Supervisor"}</span>
          {navItems
            .filter((item) => isStatEdge || !item.statedgeOnly)
            .map(({ to, label, index, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `${styles.navLink} ${isActive ? styles.navLinkActive : ""}`
                }
              >
                <span className={styles.navIndex}>{index}</span>
                <Icon className={styles.navIcon} />
                {label}
              </NavLink>
            ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <span className={styles.footTag}>{me.displayName}</span>
          {isStatEdge && (
            <Button variant="outline" size="sm" className={styles.kioskButton} onClick={() => void backToConsole()}>
              <Settings />
              StatEdge console
            </Button>
          )}
          <Button asChild variant="outline" size="sm" className={styles.kioskButton}>
            <Link to="/">
              <Monitor />
              Door kiosk
            </Link>
          </Button>
          <Button variant="outline" size="sm" className={styles.kioskButton} onClick={() => void signOut()}>
            <LogOut />
            Sign out
          </Button>
        </div>
      </aside>

      <main className={styles.main}>
        <div className={styles.container}>{children}</div>
      </main>
    </div>
  );
};

export default AdminLayout;
