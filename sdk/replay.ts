// Never retain event objects, target names, URLs or DOM contents.
type Action = "button" | "link" | "click" | "up" | "down" | "history";
type Entry = { at: number; action: Action; zone: number };

export function recorder(token?: string) {
  let entries: Entry[] = [],
    active = false,
    timer: number | undefined;
  let previous = 0,
    lastScroll = -Infinity;
  const clock = () => performance.now();
  function prune() {
    const cutoff = clock() - 30000;
    entries = entries.filter((e) => e.at >= cutoff);
  }
  function note(action: Action, zone = 0) {
    if (!active || document.hidden) return;
    prune();
    entries.push({ action, zone, at: clock() });
    if (entries.length > 24) entries.shift();
  }
  function click(e: MouseEvent) {
    if (!e.isTrusted) return;
    const target = e.target;
    if (
      !(target instanceof Element) ||
      target.shadowRoot ||
      target.tagName.includes("-")
    )
      return;
    if (
      target.closest(
        "input,textarea,select,option,label,form,[contenteditable],[role=textbox],[data-buglens-private]",
      )
    )
      return;
    const cell = (n: number, d: number) =>
      Math.min(2, Math.max(0, Math.floor((n * 3) / Math.max(1, d))));
    const zone = e.detail
      ? 1 +
        cell(e.clientX, window.innerWidth) +
        3 * cell(e.clientY, window.innerHeight)
      : 0;
    note(
      target.closest("button,[role=button]")
        ? "button"
        : target.closest("a,[role=link]")
          ? "link"
          : "click",
      zone,
    );
  }
  function scroll() {
    if (Math.abs(window.scrollY - previous) < 80 || clock() - lastScroll < 600)
      return;
    note(window.scrollY > previous ? "down" : "up");
    previous = window.scrollY;
    lastScroll = clock();
  }
  function history() {
    note("history");
  }
  function clear() {
    entries = [];
    previous = window.scrollY;
    lastScroll = -Infinity;
  }
  function hide() {
    if (document.hidden) clear();
  }
  function stop() {
    active = false;
    entries = [];
    if (timer === undefined) return;
    window.clearInterval(timer);
    timer = undefined;
    window.removeEventListener("click", click, true);
    window.removeEventListener("scroll", scroll);
    window.removeEventListener("popstate", history);
    window.removeEventListener("pagehide", stop);
    document.removeEventListener("visibilitychange", hide);
  }
  function consent(granted: boolean) {
    if (granted !== true || !token) {
      stop();
      return false;
    }
    if (active) return true;
    clear();
    timer = window.setInterval(prune, 1000);
    window.addEventListener("click", click, true);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("popstate", history);
    window.addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", hide);
    active = true;
    return true;
  }
  function snapshot() {
    if (!active || document.hidden) return undefined;
    prune();
    if (!entries.length) return undefined;
    const now = clock();
    return {
      token,
      actions: entries.map((e) => [
        Math.min(120, Math.round((now - e.at) / 250)),
        e.action,
        e.zone,
      ]),
    };
  }
  return { consent, stop, snapshot };
}
