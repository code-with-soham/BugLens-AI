import React, { useRef, useLayoutEffect } from "react";
import {
  ArrowRight,
  ArrowUp,
  FolderPlus,
  ScanLine,
  PanelsTopLeft,
} from "lucide-react";
import "./walkthrough.css";

const chapters = ["Set up", "Report", "Explore"];
const symbols = [FolderPlus, ScanLine, PanelsTopLeft];
const starts = new Map([
  ["setup", 0],
  ["report", 3],
  ["tools", 9],
]);
export const onboardingKey = (user) =>
  "bl-onboard-v1-" + (user?.email || "guest");
const steps = [
  [
    "Overview",
    "nav-Overview",
    "Start in your workspace",
    "Overview summarizes your online workspace. Use the workspace selector to switch between personal and team projects. On small screens, ☰ opens the menu. Continue previews controls without saving.",
  ],
  [
    "Projects",
    "nav-Projects",
    "Organize work by project",
    "Open Projects to see the apps you track. A project keeps related reports together. Choose one to see its issues and progress.",
  ],
  [
    "Projects",
    "new",
    "Create your first project",
    "Choose New project, enter a name and pick a color. A description and GitHub repository are optional. Click Create project to save.",
  ],
  [
    "Projects",
    "analyze",
    "Capture a problem",
    "Choose Analyze to turn evidence into an issue. Have a written report already? Use New issue from Issues instead.",
  ],
  [
    "Analyze",
    "sample",
    "Try a sample first",
    "Choose Sample screenshot to see a checkout failure. You can also add your own screenshot or a recording up to 60 seconds and 12 MiB.",
  ],
  [
    "Analyze",
    "context",
    "Describe the expected result",
    "In What did you expect?, explain what should have happened. For example, “Payment should complete.” Leave out private details.",
  ],
  [
    "Analyze",
    "generate",
    "Generate a report",
    "On device processes evidence locally. Signed-in users can choose Gemini when available and consent to sharing. With a file selected, click Generate report.",
  ],
  [
    "Analyze",
    "draft",
    "Check the draft",
    "Verify the title and steps, choose the project and priority, then check for duplicates. Choose Create issue when ready. A project is required.",
  ],
  [
    "Issues",
    "nav-Issues",
    "Find or file an issue",
    "Open Issues to edit a report or add notes. For a manual report, click New issue, choose a project, enter a title and save.",
  ],
  [
    "Board",
    "nav-Board",
    "Track the fix",
    "Open Board and move a card from Open to In progress, In review and Resolved. You can also edit the status from the issue.",
  ],
  [
    "Search",
    "nav-Search",
    "Find duplicates",
    "Open Search, describe the symptom and compare related reports. Try local matching or sign in for semantic search. Review matches before linking duplicates.",
  ],
  [
    "Triage",
    "nav-Triage",
    "Investigate a failure",
    "In Triage, select a saved issue. Sign in for Gemini analysis or explore a sample as a guest. Verify the suspected cause and fix before applying a suggested priority.",
  ],
  [
    "Team",
    "nav-Team",
    "Work with teammates",
    "Sign in and open Team to create a workspace or join by code. Invite members, then use Share on a personal project to work on the same issues. Assign issues to members.",
  ],
  [
    "Inbox",
    "nav-Inbox",
    "Catch up on changes",
    "Open Inbox for recent project and issue activity. Select an issue to review it. Read status stays on this device.",
  ],
  [
    "GitHub",
    "nav-GitHub",
    "Connect a repository",
    "Optionally add a repository in Projects. In GitHub, browse public issues and sync on demand. Private access or posting requires a scoped GitHub token.",
  ],
  [
    "Monitor",
    "nav-Monitor",
    "Watch for browser errors",
    "Owners connect a site in Monitor. Select an error group and choose Session replay to inspect opt-in actions, or Investigate for suggested fixes. Guests can try a simulation.",
  ],
  [
    "Analytics",
    "nav-Analytics",
    "Review progress",
    "Open Analytics to check workload, priorities and resolution times. You’re ready to start. Return to Getting started in the sidebar to replay any chapter.",
  ],
];
export function tourStart(page, seen) {
  if (page.startsWith("#app/Tour")) return starts.get(page.split("/")[2]) ?? 0;
  return !seen && ["#app", "#workspace"].includes(page) ? 0 : null;
}
export function tourStep(index, user, canCreate) {
  const [tab, target, title, body] = steps[index];
  if (index === 0 && !user)
    return {
      tab,
      target,
      title,
      body: "Guest changes stay in this browser. For online storage, choose Sign in → Create account. On small screens, ☰ opens the sidebar. Continue previews controls without saving.",
    };
  if (index === 2 && !canCreate)
    return {
      tab,
      target: "nav-Projects",
      title: "Choose a shared project",
      body: "Open a project you can access. Only owners manage projects. Switch to Personal to create your own.",
    };
  return { tab, target, title, body };
}

export default function Walkthrough({
  step,
  index,
  move,
  finish,
  hasProjects,
}) {
  const dialog = useRef(),
    panel = useRef(),
    spot = useRef(),
    arrow = useRef(),
    next = useRef();
  const chapter =
    index < starts.get("report") ? 0 : index < starts.get("tools") ? 1 : 2;
  const ChapterIcon = symbols[chapter];
  const last = index === steps.length - 1;
  useLayoutEffect(() => {
    const d = dialog.current;
    d.showModal();
    return () => d.close();
  }, []);
  useLayoutEffect(() => {
    const el = document.querySelector('[data-tour="' + step.target + '"]');
    const card = panel.current,
      ring = spot.current,
      pointer = arrow.current;
    function position() {
      const w = dialog.current.clientWidth,
        h = dialog.current.clientHeight;
      const side = el?.closest("aside");
      if (side || el?.closest(".toolbar"))
        window.scrollTo({ top: 0, behavior: "instant" });
      if (side) side.scrollTop = el.offsetTop - 96;
      else if (el && !el.closest(".toolbar")) {
        const bounds = el.getBoundingClientRect();
        window.scrollBy({
          top: bounds.top - Math.max(90, Math.min(145, h * 0.2)),
          behavior: "instant",
        });
      }
      const r = el?.getBoundingClientRect();
      const visible =
        r &&
        r.width > 0 &&
        r.height > 0 &&
        r.top >= 0 &&
        r.bottom <= h &&
        r.left >= 0 &&
        r.right <= w + 1;
      card.style.maxHeight = h - 24 + "px";
      ring.hidden = pointer.hidden = !visible;
      dialog.current.classList.toggle("fallback9", !visible);
      if (!visible) {
        card.style.left = (w - card.offsetWidth) / 2 + "px";
        card.style.top = (h - card.offsetHeight) / 2 + "px";
        return;
      }
      const x = r.left + r.width / 2;
      const right = w - r.right > card.offsetWidth + 72 && side;
      const below = h - r.bottom >= r.top;
      const gap = 48;
      const room = right ? h - 24 : (below ? h - r.bottom : r.top) - gap - 12;
      card.style.maxHeight = Math.max(108, room) + "px";
      const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
      const left = right
        ? r.right + gap
        : clamp(x - card.offsetWidth / 2, 12, w - card.offsetWidth - 12);
      const top = right
        ? clamp(r.top - 55, 12, h - card.offsetHeight - 12)
        : below
          ? r.bottom + gap
          : r.top - gap - card.offsetHeight;
      Object.assign(card.style, { left: left + "px", top: top + "px" });
      Object.assign(ring.style, {
        left: r.left - 4 + "px",
        top: r.top - 4 + "px",
        width: r.width + 8 + "px",
        height: r.height + 8 + "px",
      });
      Object.assign(pointer.style, {
        left: (right ? r.right + 9 : x - 16) + "px",
        top:
          (right
            ? r.top + r.height / 2 - 16
            : below
              ? r.bottom + 9
              : r.top - 41) + "px",
        transform: "rotate(" + (right ? -90 : below ? 0 : 180) + "deg)",
      });
    }
    position();
    next.current.focus({ preventScroll: true });
    card.scrollTop = 0;
    const observer = new ResizeObserver(position);
    observer.observe(dialog.current);
    if (el) observer.observe(el);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
    };
  }, [index, step.target]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="tour-title"
      aria-describedby="tour-copy"
      className="walk9"
      onCancel={(e) => {
        e.preventDefault();
        finish(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" && index > 0) move(index - 1);
        if (e.key === "ArrowRight" && !last) move(index + 1);
      }}
    >
      <span aria-hidden="true" ref={spot} className="spot9" />
      <span aria-hidden="true" ref={arrow} className="point9">
        <ArrowUp />
      </span>
      <section ref={panel} className="coach9">
        <div className="coachhead9">
          <ChapterIcon key={index} />
          <b>{chapters[chapter]}</b>
          <span>
            {index + 1} of {steps.length}
          </span>
        </div>
        <progress
          aria-label="Tour progress"
          value={index + 1}
          max={steps.length}
        />
        <div aria-live="polite" aria-atomic="true">
          <h2 id="tour-title">{step.title}</h2>
          <p id="tour-copy">{step.body}</p>
        </div>
        <div className="nav9">
          <button onClick={() => finish(false)}>Skip for now</button>
          <button disabled={!index} onClick={() => move(index - 1)}>
            Back
          </button>
          <button
            className="primary"
            ref={next}
            onClick={() => (last ? finish(true) : move(index + 1))}
          >
            {last ? (hasProjects ? "Open Analyze" : "Projects") : "Continue"}
            <ArrowRight />
          </button>
        </div>
      </section>
    </dialog>
  );
}
