import React, { useEffect, useState } from "react";
import { Helmet } from "react-helmet";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { GlassPanel } from "../components/GlassPanel";
import { BrandBackdrop } from "../components/BrandBackdrop";
import { StatEdgeMark } from "../components/StatEdgeMark";
import { useMe } from "../helpers/useMe";
import { getAuthMe, type Me } from "../endpoints/auth/me_GET.schema";
import { postAuthLogin } from "../endpoints/auth/login_POST.schema";
import { postAuthPassword } from "../endpoints/auth/password_POST.schema";
import styles from "./login.module.css";

const homeOf = (me: Me) => (me.school ? "/admin" : "/statedge");

/**
 * Sign-in, and the "choose a new password" step a user lands on while their
 * password is still the temporary one StatEdge gave them.
 */
const LoginPage = () => {
  const meQuery = useMe();
  const me = meQuery.data?.me ?? null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in: go to the right screen. A full page load, so the live
  // connection starts again with this user's access.
  useEffect(() => {
    if (me && !me.mustChangePassword) window.location.replace(homeOf(me));
  }, [me]);

  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) return setError("Enter your email address and password.");
    setBusy(true);
    setError(null);
    try {
      await postAuthLogin({ email: email.trim(), password });
      const fresh = (await getAuthMe()).me;
      if (fresh && !fresh.mustChangePassword) window.location.assign(homeOf(fresh));
      else await meQuery.refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password) return setError("Enter the password you were given.");
    if (newPassword.length < 10) return setError("Use at least 10 characters for the new password.");
    if (newPassword !== repeat) return setError("The two new passwords are not the same.");
    setBusy(true);
    setError(null);
    try {
      await postAuthPassword({ currentPassword: password, newPassword });
      const fresh = (await getAuthMe()).me;
      if (fresh) window.location.assign(homeOf(fresh));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the password.");
    } finally {
      setBusy(false);
    }
  };

  const changing = Boolean(me?.mustChangePassword);

  return (
    <main className={styles.page}>
      <Helmet>
        <title>Sign in · Hostel Register</title>
      </Helmet>
      <BrandBackdrop intensity="ambient" />

      <GlassPanel className={styles.panel}>
        <StatEdgeMark variant="lockup" className={styles.logo} />
        <h1 className={styles.title}>{changing ? "Choose a new password" : "Hostel Register"}</h1>
        <p className={styles.lede}>
          {changing
            ? "The password you were given is temporary. Choose your own before you carry on."
            : "Sign in with the email address and password you were given."}
        </p>

        {meQuery.isPending ? null : changing ? (
          <form className={styles.form} onSubmit={(e) => void changePassword(e)}>
            <label className={styles.label} htmlFor="current">
              Password you were given
            </label>
            <Input
              id="current"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <label className={styles.label} htmlFor="new">
              New password (10 characters or more)
            </label>
            <Input
              id="new"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <label className={styles.label} htmlFor="repeat">
              New password again
            </label>
            <Input
              id="repeat"
              type="password"
              autoComplete="new-password"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
            />
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <Button size="lg" type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save and continue"}
            </Button>
          </form>
        ) : (
          <form className={styles.form} onSubmit={(e) => void signIn(e)}>
            <label className={styles.label} htmlFor="email">
              Email address
            </label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <label className={styles.label} htmlFor="password">
              Password
            </label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            <Button size="lg" type="submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
            <p className={styles.help}>Forgot your password? Ask StatEdge to reset it.</p>
          </form>
        )}
      </GlassPanel>
    </main>
  );
};

export default LoginPage;
