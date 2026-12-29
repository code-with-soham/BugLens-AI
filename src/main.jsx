import Dashboard from "./Dashboard";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  Play,
  Sparkles,
  Eye,
  EyeOff,
  LogOut,
  ArrowLeft,
  Video,
  ScanLine,
  ListChecks,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import Waves from "./Waves";
import Demo from "./Demo.jsx";
import Report from "./Report";

async function request(op, data = {}) {
  const r = await fetch(
    op ? "/api?op=" + op : "/api",
    op
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-BugLens": "1" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Please try again.");
  return result;
}
function Auth({ signup, onUser }) {
  const [show, toggle] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await request(
        signup ? "signup" : "login",
        Object.fromEntries(new FormData(e.target)),
      );
      onUser(result.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <img src="/lens.svg" width="46" />
      <h2>{signup ? "Create your account" : "Welcome back"}</h2>
      {signup && (
        <label>
          Full name
          <input name="name" required autoComplete="name" maxLength={60} />
        </label>
      )}
      <label>
        Email address
        <input
          name="email"
          required
          type="email"
          autoComplete="email"
          maxLength={254}
        />
      </label>
      <label>
        Password
        <div className="field">
          <input
            name="password"
            required
            type={show ? "text" : "password"}
            minLength={10}
            maxLength={128}
            placeholder="At least 10 characters"
            autoComplete={signup ? "new-password" : "current-password"}
          />
          <button
            type="button"
            aria-label={show ? "Hide password" : "Show password"}
            onClick={() => toggle(!show)}
          >
            {show ? <EyeOff /> : <Eye />}
          </button>
        </div>
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}{" "}
        <ArrowRight />
      </button>
      {signup ? "Already registered? " : "New to BugLens? "}
      <a href={signup ? "#login" : "#signup"}>
        {signup ? "Sign in" : "Create account"}
      </a>
    </form>
  );
}
const features = [
  [
    Video,
    "Capture the issue",
    "Follow the sample checkout flow and watch the cursor move.",
  ],
  [
    ScanLine,
    "Find the failed click",
    "Jump to 00:04 to see exactly where checkout stops.",
  ],
  [
    ListChecks,
    "Share the evidence",
    "Copy the steps and expected behavior into your issue tracker.",
  ],
];
function Home({ start, label }) {
  return (
    <>
      <section className="hero">
        <a className="badge" href="#example">
          <Sparkles />
          AI-powered bug reporting
        </a>
        <h1>
          See the bug.
          <br />
          <em>Skip the guesswork.</em>
        </h1>
        <p>
          See how a screen recording becomes a bug report with clear steps,
          timestamps, and expected behavior.
        </p>
        <div className="buttons">
          <a className="primary" href={start}>
            {label}
            <ArrowRight />
          </a>
          <a className="secondary" href="#demo">
            <Play /> Guided demo
          </a>
        </div>
      </section>
      <Report />
      <section id="how">
        <h2>How it works</h2>
        <div className="features">
          {features.map(([Icon, title, desc]) => (
            <div key={title}>
              <Icon />
              <h3>{title}</h3>
              {desc}
            </div>
          ))}
        </div>
      </section>
      <section id="faq">
        <h2>Questions & answers</h2>
        {[
          [
            "Can I upload a recording?",
            "Open Analyze to inspect a screenshot or a recording up to 60 seconds and 12 MiB. Sign in to save evidence in the cloud.",
          ],
          [
            "Is the demo free?",
            "Yes. Explore three sample cases, review reports and update issues in a private tab without an account or API key.",
          ],
          [
            "What gets shared?",
            "The demo runs in your browser. Copy report places the sample text on your clipboard. Nothing is sent to an AI provider.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            {a}
          </details>
        ))}
      </section>
      <footer>
        © BugLens AI <a href="#">Back to top ↑</a>
      </footer>
    </>
  );
}
function captureInvite() {
  const token = location.hash.match(/^#join\/([a-zA-Z0-9_-]{32})$/)?.[1];
  if (token) {
    sessionStorage.setItem("bl-invite", token);
    history.replaceState(null, "", "#app/Team");
  }
}
captureInvite();
function App() {
  const [page, go] = useState(location.hash),
    [session, set] = useState({}),
    [error, warn] = useState("");
  useEffect(() => {
    const change = () => {
      captureInvite();
      go(location.hash);
      if (!["#faq", "#how", "#example"].includes(location.hash))
        window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const inDemo = page === "#demo";
  useEffect(() => {
    if (inDemo) return;
    let active = true;
    request()
      .then((value) => {
        if (active) set(value);
      })
      .catch(() => {
        if (active) set({ accounts: false });
      });
    return () => {
      active = false;
    };
  }, [inDemo]);
  const { user, accounts } = session;
  if (page.startsWith("#app") || page === "#workspace")
    return accounts === undefined ? (
      <div>Loading…</div>
    ) : (
      <Dashboard
        key={user?.email || "guest"}
        page={page}
        user={user}
        logout={logout}
        auth={accounts}
        error={error}
      />
    );
  if (page === "#demo") return <Demo />;
  const auth = ["#login", "#signup", "#workspace"].includes(page);
  const home = !auth;
  const start = user ? "#workspace" : !accounts ? "#app" : "#signup";
  const label = user
    ? "Workspace"
    : !accounts
      ? "Open dashboard"
      : "Get started free";
  async function logout() {
    try {
      await request("logout");
      sessionStorage.removeItem("bl-space");
      sessionStorage.removeItem("bl-live");
      set({ accounts: true });
      location.hash = "";
      warn("");
    } catch {
      warn("Sign out failed. Please retry.");
    }
  }
  return (
    <>
      <Waves />
      <header>
        <a className="brand" href="#">
          <img src="/lens.svg" alt="" />
          BugLens <b>AI</b>
        </a>
        {home && (
          <nav>
            <a href="#app">Dashboard</a>
            <a href="#app/Analyze">Analyze</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </nav>
        )}
        <div className="actions">
          {user ? (
            <button onClick={logout}>
              <LogOut />
              Sign out
            </button>
          ) : home && accounts ? (
            <a href="#login">Sign in</a>
          ) : null}
          {home ? (
            <a className="primary" href={start}>
              {label}
              <ArrowRight />
            </a>
          ) : (
            <a href="#">
              <ArrowLeft />
              Home
            </a>
          )}
        </div>
      </header>
      {error && <p role="alert">{error}</p>}
      <main>
        {home ? (
          <Home start={start} label={label} />
        ) : user ? (
          <section className="workspace">
            <h2>{"Welcome, " + user.name}</h2>
            <p>Scripted example · Open Analyze to try your own file.</p>
            <a href="#app/Analyze" style={{ marginBottom: 24 }}>
              Analyze your own file →
            </a>
            <Report key={page} />
          </section>
        ) : accounts ? (
          <Auth
            key={page}
            signup={page === "#signup"}
            onUser={(user) => {
              set({ user, accounts: true });
              location.hash = sessionStorage.getItem("bl-invite")
                ? "app/Team"
                : "workspace";
            }}
          />
        ) : (
          <section className="workspace">
            {accounts === false ? (
              <>
                <h2>Accounts are offline</h2>
                <a href="#demo">Explore the guest demo →</a>
              </>
            ) : (
              "Connecting…"
            )}
          </section>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
