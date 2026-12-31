export const statuses = ["Open", "In progress", "In review", "Resolved"];
export const priorities = ["Critical", "High", "Medium", "Low"];
export const colors = [
  "#a485ff",
  "#48c9ee",
  "#ffb273",
  "#6ddbb1",
  "#fa7ca5",
  "#849cff",
];
export const empty = () => ({ version: 0, next: 1, projects: [], issues: [] });
const field = (s, max, required = false) => {
  if (typeof s !== "string" || s.length > max || (required && !s.trim()))
    throw Error("Enter valid text for each field.");
  return s.trim();
};
export function repository(value) {
  const input = field(value ?? "", 2048);
  if (!input) return "";
  const url = /^https:\/\/(?:www\.)?github\.com\/([^?#]+)(?:[?#].*)?$/i.exec(
    input,
  );
  const repo = url ? url[1].replace(/\/$/, "").replace(/\.git$/i, "") : input;
  if (repo.length > 140 || !/^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(repo))
    throw Error(
      "Enter owner/repository or https://github.com/owner/repository.",
    );
  return repo;
}
function choice(v, allowed) {
  if (!allowed.includes(v)) throw Error("Invalid selection.");
  return v;
}
export function apply(
  state,
  resource,
  method,
  id,
  values = {},
  now = Date.now(),
  actor = "You",
) {
  const data = structuredClone(state);
  const list = data[choice(resource, ["projects", "issues"])];
  const create = method === "POST";
  const item = create
    ? { id: String(data.next++), created: now }
    : list.find((x) => x.id === id);
  const oldStatus = item?.status,
    oldAssignee = item?.assignee;
  if (!item) throw Error("Item no longer exists.");
  if (method === "DELETE") {
    if (resource === "projects" && data.issues.some((x) => x.project === id))
      throw Error("Move or delete the project’s issues first.");
    if (resource === "issues")
      for (const row of list) {
        if (row.duplicateOf === id) delete row.duplicateOf;
      }
    list.splice(list.indexOf(item), 1);
  } else {
    choice(method, ["POST", "PATCH"]);
    const v = { ...item, ...values };
    if (resource === "projects") {
      const name = field(v.name, 60, true);
      if (
        list.some(
          (x) => x !== item && x.name.toLowerCase() === name.toLowerCase(),
        )
      )
        throw Error("Choose a unique project name.");
      const repo = repository(v.repo);
      if (
        repo !== item.repo &&
        data.issues.some((i) => i.project === item.id && i.github)
      )
        throw Error("Unlink GitHub issues before changing repositories.");
      Object.assign(item, {
        name,
        repo,
        description: field(v.description ?? "", 500),
        color: choice(v.color ?? colors[0], colors),
      });
    } else {
      const project = data.projects.find((x) => x.id === v.project);
      if (!project) throw Error("Choose an existing project.");
      if (v.duplicateOf) {
        const target = list.find((x) => x.id === v.duplicateOf);
        if (
          !target ||
          target === item ||
          target.project !== project.id ||
          target.duplicateOf ||
          list.some((x) => x.duplicateOf === item.id)
        )
          throw Error(
            "Select an original issue in the same project. Unlink any dependent issues first.",
          );
        item.duplicateOf = target.id;
      } else delete item.duplicateOf;
      if (
        item.project &&
        item.project !== project.id &&
        list.some((x) => x.duplicateOf === item.id)
      )
        throw Error("Unlink dependent issues before moving the original.");
      const due = field(v.due ?? "", 10);
      if (
        due &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(due) ||
          !Number.isFinite(Date.parse(due)) ||
          new Date(due).toISOString().slice(0, 10) !== due)
      )
        throw Error("Invalid due date.");
      const status = choice(v.status ?? statuses[0], statuses);
      if (status !== item.status)
        item.closed = status === "Resolved" ? now : null;
      const title = field(v.title, 110, true),
        description = field(v.description ?? "", 2000);
      if (
        item.title !== title ||
        item.description !== description ||
        item.project !== v.project
      )
        delete item.report;
      Object.assign(item, {
        project: project.id,
        status,
        title,
        description,
        priority: choice(v.priority ?? "Medium", priorities),
        assignee: field(v.assignee ?? "", 60),
        due,
        notes: item.notes || [],
      });
      if (values.github === null) delete item.github;
      else if (v.github) {
        const { number, repo, remoteState } = v.github;
        if (
          !project.repo ||
          project.repo !== repo ||
          !Number.isSafeInteger(number) ||
          number < 1 ||
          !["open", "closed"].includes(remoteState)
        )
          throw Error("Unlink the GitHub issue before changing projects.");
        if (
          list.some(
            (i) =>
              i.id !== item.id &&
              i.project === item.project &&
              i.github?.number === number,
          )
        )
          throw Error("GitHub issue already linked in this project.");
        if (values.github)
          item.github = { number, repo, remoteState, synced: now };
      }
      if (values.note)
        item.notes.push({
          body: field(values.note, 500, true),
          at: now,
          actor,
        });
    }
    item.updated = now;
    if (create) list.unshift(item);
  }
  data.version++;
  const action =
    method === "DELETE"
      ? "deleted"
      : create
        ? "created"
        : values.note
          ? "commented on"
          : values.github !== undefined
            ? "updated GitHub link for"
            : oldStatus !== item.status
              ? "moved to " + item.status
              : oldAssignee !== item.assignee
                ? "changed assignee for"
                : "updated";
  data.activity = [
    {
      version: data.version,
      actor,
      action,
      at: now,
      title: item.title || item.name,
      issue: resource === "issues" ? item.id : null,
      project: resource === "issues" ? item.project : item.id,
    },
    ...(data.activity || []),
  ].slice(0, 100);
  return data;
}
export function example() {
  let d = empty();
  const now = Date.now();
  const projects = ["Orbit Store", "Pulse Mobile", "Atlas API"];
  projects.forEach(
    (name, i) =>
      (d = apply(
        d,
        "projects",
        "POST",
        "",
        {
          name,
          color: colors[i],
          description: [
            "Checkout, cart and customer accounts",
            "Mobile app for iOS and Android",
            "Payments and developer tools",
          ][i],
        },
        now - 30 * 86400000,
      )),
  );
  const titles = [
    "Receipt email arrives twice",
    "Stale profile after sign out",
    "Missing invoice currency",
    "Thumbnail cropped on tablets",
    "Invalid date on refund",
    "Cart quantity resets",
    "Webhook retries too early",
    "Logo overlaps menu",
    "Keyboard covers search results",
    "Error on password reset",
    "Shipping address disappears",
    "Duplicate push notifications",
    "Order total excludes discount",
    "Upload fails on slow connections",
    "Empty screen after login",
    "Filters reset on refresh",
    "Payment request times out",
    "Checkout button is unresponsive",
  ];
  titles.forEach((title, i) => {
    const ago = [13, 12, 12, 11, 10, 9, 9, 9, 7, 6, 6, 5, 4, 3, 2, 1, 0, 0][i];
    const t = now - ago * 86400000 - i * 10000;
    d = apply(
      d,
      "issues",
      "POST",
      "",
      {
        title,
        project: String(
          [1, 2, 3, 1, 3, 1, 3, 1, 2, 2, 1, 2, 1, 3, 2, 1, 3, 1][i],
        ),
        priority:
          priorities[[2, 1, 3, 3, 2, 1, 2, 3, 2, 1, 2, 2, 1, 2, 0, 3, 1, 0][i]],
        status: i < 8 ? "Resolved" : statuses[i % 3],
        assignee: ["Maya Chen", "Sam Lee", "Aria Patel"][i % 3],
        description:
          i === 17
            ? "Add the Aurora Pack to the cart. Click Checkout. The order summary stays open instead of navigating to payment."
            : "",
      },
      t,
    );
    if (i < 8)
      d.issues[0].closed = d.issues[0].updated = t + ((i % 4) + 1) * 86400000;
  });
  return apply(
    d,
    "issues",
    "POST",
    "",
    {
      title: "Checkout button does not respond",
      project: "1",
      priority: "High",
      description:
        "Tapping checkout leaves the cart open instead of starting payment.",
    },
    now - 3600000,
  );
}
