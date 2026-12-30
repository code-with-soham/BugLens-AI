import { recorder } from "./replay";
export interface Options {
  replay?: string;
  key: string;
  endpoint: string;
  release?: string;
  environment?: "production" | "staging" | "development";
}
let consent: ((granted: boolean) => boolean) | undefined;
export function setReplayConsent(granted: boolean) {
  return consent?.(granted) ?? false;
}
let detach: (() => void) | undefined;
function describe(reason: unknown) {
  const error = reason instanceof Error ? reason : null;
  const message = error?.message || "";
  const category = /cannot read propert/i.test(message)
    ? "Property access"
    : /is not a function/i.test(message)
      ? "Invalid call"
      : /is not defined/i.test(message)
        ? "Undefined variable"
        : /fetch|networkerror/i.test(message)
          ? "Network failure"
          : /maximum call stack/i.test(message)
            ? "Stack overflow"
            : /unexpected token/i.test(message)
              ? "Parsing failure"
              : "Exception";
  const type =
    [
      "TypeError",
      "ReferenceError",
      "RangeError",
      "SyntaxError",
      "URIError",
      "EvalError",
    ].find((t) => t === error?.name) || "Error";
  return { category, type };
}
export function init(options: Options) {
  detach?.();
  const replay = recorder(options.replay);
  consent = replay.consent;
  const {
    key,
    endpoint,
    release = "current",
    environment = "production",
  } = options;
  let start = Date.now(),
    sent = 0;
  function capture(
    kind: "error" | "rejection",
    reason: unknown,
    file = "",
    line = 0,
    column = 0,
  ) {
    try {
      if (Date.now() - start >= 60000) {
        start = Date.now();
        sent = 0;
      }
      if (sent++ >= 20) return;
      if (!file && reason instanceof Error) {
        const frame = reason.stack
          ?.split("\n")
          .slice(1, 10)
          .map((s) => s.match(/(https?:\/\/[^\s()]+):(\d+):(\d+)\)?$/))
          .find(Boolean);
        if (frame) {
          file = frame[1];
          line = Number(frame[2]);
          column = Number(frame[3]);
        }
      }
      let source = "unknown";
      if (file) {
        try {
          const name = new URL(file).pathname.split("/").pop() || "";
          if (/^[\w.-]{1,72}\.[cm]?js$/i.test(name)) source = name;
        } catch {}
      }
      const body = JSON.stringify({
        key,
        kind,
        ...describe(reason),
        replay: replay.snapshot(),
        source,
        line,
        column,
        release,
        environment,
      });
      void fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        keepalive: true,
        body,
      }).catch(() => {});
    } catch {
      /* Monitoring must never interrupt the host application. */
    }
  }
  const onError = (e: ErrorEvent) =>
    capture("error", e.error, e.filename, e.lineno, e.colno);
  const onReject = (e: PromiseRejectionEvent) => capture("rejection", e.reason);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onReject);
  return (detach = () => {
    replay.stop();
    if (consent === replay.consent) consent = undefined;
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onReject);
  });
}
const script = document.currentScript as HTMLScriptElement | null;
if (script?.dataset.key && script.src) {
  init({
    key: script.dataset.key,
    replay: script.dataset.replay,
    endpoint: new URL("/api?resource=collect", script.src).href,
    release: script.dataset.release,
    environment: script.dataset.environment as Options["environment"],
  });
}
