export function metrics(items, days, now = Date.now()) {
  const start = new Date(now);
  start.setDate(start.getDate() - days + 1);
  start.setHours(0, 0, 0, 0);
  const active = items.filter((i) => i.status !== "Resolved");
  const times = items
    .filter(
      (i) => i.closed >= +start && i.closed <= now && i.status === "Resolved",
    )
    .map((i) => (i.closed - i.created) / 3600000)
    .sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  const ages = [0, 0, 0, 0],
    people = new Map();
  for (const i of active) {
    const age = (now - i.created) / 86400000;
    ages[age < 2 ? 0 : age < 7 ? 1 : age < 30 ? 2 : 3]++;
    const name = i.assignee || "Unassigned";
    people.set(name, (people.get(name) || 0) + 1);
  }
  return {
    opened: items.filter((i) => i.created >= +start && i.created <= now).length,
    resolved: times.length,
    median: times.length
      ? (times[mid] + times[Math.floor((times.length - 1) / 2)]) / 2
      : null,
    active: active.length,
    overdue: active.filter((i) => i.due && new Date(i.due + "T23:59:59") < now),
    ages,
    people: [...people].sort((a, b) => b[1] - a[1]),
  };
}
export function csv(rows) {
  return rows
    .map((row) =>
      row
        .map((x) => {
          const s = String(x ?? "");
          return (
            '"' +
            (/^[\s]*[=+@-]|^[\t\r\n]/.test(s) ? "'" : "") +
            s.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
}
