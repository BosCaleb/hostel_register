import React from "react";
import { Link, NavLink } from "react-router-dom";
import { ClipboardList, DoorOpen, ListChecks, Monitor, Users } from "lucide-react";
import { Button } from "./Button";
import { BrandBackdrop } from "./BrandBackdrop";
import { StatEdgeMark } from "./StatEdgeMark";
import styles from "./AdminLayout.module.css";

const navItems = [
  { to: "/admin", label: "Live board", index: "01", icon: ClipboardList, end: true },
  { to: "/admin/learners", label: "Learners", index: "02", icon: Users, end: false },
  { to: "/admin/reasons", label: "Reasons", index: "03", icon: ListChecks, end: false },
  { to: "/admin/doors", label: "Doors", index: "04", icon: DoorOpen, end: false },
];

export const AdminLayout = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => {
  return (
    <div className={`${styles.shell} ${className || ""}`}>
      <BrandBackdrop intensity="ambient" />

      <aside className={styles.sidebar}>
        <Link to="/admin" className={styles.brand}>
          <StatEdgeMark variant="lockup" className={styles.brandLogo} />
          <span className={styles.product}>Hostel Register</span>
        </Link>

        <nav className={styles.nav}>
          <span className={styles.navHeading}>Supervisor</span>
          {navItems.map(({ to, label, index, icon: Icon, end }) => (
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
          <Button asChild variant="outline" size="sm" className={styles.kioskButton}>
            <Link to="/">
              <Monitor />
              Door kiosk
            </Link>
          </Button>
          <span className={styles.footTag}>Est. 2025 · ZA</span>
        </div>
      </aside>

      <main className={styles.main}>
        <div className={styles.container}>{children}</div>
      </main>
    </div>
  );
};

export default AdminLayout;