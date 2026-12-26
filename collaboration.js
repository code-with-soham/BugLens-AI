import { apply } from "./src/model.js";

export async function share(store, user, admin, body, res) {
  const { project, version } = body;
  const team = await store.findOne(admin);
  if (!team)
    return res
      .status(403)
      .json({ error: "Only team owners can share projects." });
  const personal = await store.findOne({
    _id: user.email,
    "state.version": version,
  });
  const original = personal?.state.projects.find((p) => p.id === project);
  if (!original)
    return res
      .status(409)
      .json({ error: "Personal project changed. Refresh before sharing." });
  let data;
  try {
    data = apply(
      team.state,
      "projects",
      "POST",
      "",
      original,
      Date.now(),
      user.name,
    );
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  const pid = data.projects[0].id;
  const issues = personal.state.issues.filter((i) => i.project === project);
  const ids = new Map(issues.map((i) => [i.id, String(data.next++)]));
  const copies = issues.map((i) => {
    const { evidence, assigneeId, duplicateOf, ...rest } = i;
    const copy = { ...rest, id: ids.get(i.id), project: pid, assignee: "" };
    if (ids.has(duplicateOf)) copy.duplicateOf = ids.get(duplicateOf);
    return copy;
  });
  data.issues = [...copies, ...data.issues];
  data.activity[0].action =
    "shared a project with " + copies.length + " issues ·";
  if (Buffer.byteLength(JSON.stringify(data)) > 2500000)
    return res
      .status(413)
      .json({ error: "Team workspace is too full for this project." });
  const saved = await store.updateOne(
    { ...admin, "state.version": team.state.version },
    { $set: { state: data } },
  );
  if (!saved.modifiedCount)
    return res.status(409).json({ error: "Team updated. Please try again." });
  return res.json({ id: team._id, project: pid, count: copies.length });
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
