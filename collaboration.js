// The personal workspace remains the sole source of project and issue data.
export async function share(store, user, admin, body, res, remove = false) {
  const { project, version } = body;
  if (
    typeof project !== "string" ||
    !/^\d+$/.test(project) ||
    !Number.isSafeInteger(version)
  )
    return res.status(400).json({ error: "Select a project." });
  if (!(await store.findOne(admin, { projection: { _id: 1 } })))
    return res
      .status(403)
      .json({ error: "Only team owners can manage live projects." });
  const id = admin._id;
  const change = remove
    ? { $pull: { "state.projects.$.sharedWith": id } }
    : { $addToSet: { "state.projects.$.sharedWith": id } };
  if (remove)
    Object.assign(change, {
      $unset: {
        "state.issues.$[assigned].assignedByTeam": 1,
        "state.issues.$[assigned].assigneeId": 1,
      },
      $set: { "state.issues.$[assigned].assignee": "" },
    });
  const personal = await store.findOneAndUpdate(
    {
      _id: user.email,
      "state.version": version,
      "state.projects": {
        $elemMatch: { id: project, sharedWith: remove ? id : { $ne: id } },
      },
    },
    { ...change, $inc: { "state.version": 1 } },
    {
      returnDocument: "after",
      ...(remove
        ? {
            arrayFilters: [
              { "assigned.assignedByTeam": id, "assigned.project": project },
            ],
          }
        : {}),
    },
  );
  if (!personal)
    return res.status(409).json({
      error: "Project or sharing settings changed. Refresh to continue.",
    });
  await store.updateOne(admin, { $inc: { "state.version": 1 } });
  return res.json({
    id,
    project,
    count: personal.state.issues.filter((i) => i.project === project).length,
  });
}

export function projectView(state, pid) {
  if (!pid) return state;
  const projects = state.projects
    .filter((p) => p.id === pid)
    .map(({ sharedWith, ...p }) => p);
  const issues = state.issues
    .filter((i) => i.project === pid)
    .map(({ assignedByTeam, ...issue }) => issue);
  const activity = (state.activity || []).filter(
    (a) =>
      a.project === pid &&
      (!a.issue ||
        issues.some((i) => i.id === a.issue) ||
        a.action === "deleted"),
  );
  return { version: state.version, projects, issues, activity };
}
export function allowed(view, pid, resource, method, id, values) {
  if (
    !pid ||
    method === "GET" ||
    resource === "similar" ||
    resource === "evidence"
  )
    return true;
  if (resource === "projects") return false;
  if (resource === "issues" && method === "POST")
    return values?.project === pid;
  return (
    view.issues.some((i) => i.id === id) &&
    (values?.project === undefined || values.project === pid)
  );
}
export function assign(values, members) {
  if (!values || (!("assigneeId" in values) && !("assignee" in values)))
    return values;
  if (
    values.assigneeId === "" ||
    (!("assigneeId" in values) && values.assignee === "")
  )
    return { ...values, assignee: "", assigneeId: "" };
  const matches = members.filter((m) =>
    "assigneeId" in values
      ? m.key === values.assigneeId
      : m.name === values.assignee,
  );
  if (matches.length !== 1) throw Error("Choose a current team member.");
  return { ...values, assignee: matches[0].name, assigneeId: matches[0].key };
}
