import { assign } from "./collaboration.js";
import { prepareReport } from "./triage.js";
import { teams, stream, memberKey } from "./teams.js";
import { similar, removeVector } from "./vectors.js";
import { media } from "./media.js";
import { apply, empty } from "./src/model.js";
export function tracker(database, digest) {
  return async (req, res, next) => {
    const { resource, id } = req.query;
    if (!resource) return next();
    if (
      ![
        "projects",
        "issues",
        "workspace",
        "evidence",
        "similar",
        "triage",
        "teams",
        "stream",
      ].includes(resource)
    )
      return res.sendStatus(404);
    if (!req.cookies.sid || !process.env.MONGODB_URI)
      return res.sendStatus(401);
    const db = await database();
    const session = await db
      .collection("sessions")
      .findOne({ _id: digest(req.cookies.sid), expires: { $gt: new Date() } });
    if (!session) return res.sendStatus(401);
    const store = db.collection("workspaces"),
      user = session.user;
    if (resource === "teams") return teams(store, user, req, res);
    const team = req.get("X-BugLens-Space");
    if (team && !/^team-[a-f0-9-]{36}$/.test(team)) return res.sendStatus(403);
    const owner = team || user.email;
    const filter = team
      ? { _id: owner, "team.members.key": memberKey(user) }
      : { _id: owner };
    if (resource === "stream") {
      if (!team || req.method !== "GET") return res.sendStatus(400);
      return stream(store, filter, req, res);
    }
    const row = await store.findOne(filter);
    if (team && !row)
      return res.status(403).json({ error: "Workspace access revoked." });
    if (resource === "evidence") return media(req, res, db, owner);
    if (
      team &&
      row.team.owner !== memberKey(user) &&
      (req.method === "DELETE" ||
        (resource === "projects" && req.method !== "GET"))
    )
      return res.status(403).json({
        error:
          "Only the workspace owner can manage projects or delete records.",
      });
    const state = row?.state ?? empty();
    if (resource === "similar") {
      if (req.method !== "POST") return res.sendStatus(405);
      try {
        return res.json(await similar(db, owner, state, req.body));
      } catch (e) {
        return res.status(e.safe ? e.status : 503).json({
          error: e.safe
            ? e.message
            : "Search unavailable. Try on-device matching.",
        });
      }
    }
    if (resource === "triage" && req.method !== "POST")
      return res.sendStatus(405);
    if (req.method === "GET")
      return res.json(resource === "workspace" ? state : state[resource]);
    if (req.body?.version !== state.version)
      return res
        .status(409)
        .json({ error: "Workspace changed. Refresh and try again." });
    let updated;
    try {
      if (resource === "triage") {
        try {
          updated = await prepareReport(db, user, state, id, req.body.values);
        } catch (e) {
          if (e.safe) return res.status(e.status).json({ error: e.message });
          throw e;
        }
        if (updated === state) return res.json(state);
      } else
        updated = apply(
          state,
          resource,
          req.method,
          id,
          team && resource === "issues" && req.method !== "DELETE"
            ? assign(req.body.values, row.team.members)
            : req.body.values,
          Date.now(),
          user.name,
        );
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    if (team && resource === "issues" && req.method !== "DELETE") {
      const item =
        req.method === "POST"
          ? updated.issues[0]
          : updated.issues.find((i) => i.id === id);
      const prev = state.issues.find((i) => i.id === item.id);
      if (
        req.body.values?.assigneeId !== undefined ||
        req.body.values?.assignee !== undefined
      ) {
        const resolved = assign(req.body.values, row.team.members);
        item.assigneeId = resolved.assigneeId;
        if ((prev?.assigneeId || "") !== item.assigneeId) {
          updated.activity[0].action = item.assigneeId
            ? "assigned to " + item.assignee + " ·"
            : "unassigned";
          updated.activity[0].recipient = item.assigneeId;
        }
      }
    }
    const evidence = db.collection("evidence");
    const attachment = req.body?.values?.attachment;
    let claim;
    if (resource === "issues" && req.method === "POST" && attachment) {
      if (typeof attachment !== "string") return res.sendStatus(400);
      const item = updated.issues[0];
      const file = await evidence.findOne(
        { _id: attachment, owner, issue: { $exists: false } },
        { projection: { received: 1, size: 1, mime: 1 } },
      );
      if (!file || file.received !== file.size)
        return res
          .status(400)
          .json({ error: "Attachment incomplete or expired." });
      item.evidence = { id: attachment, mime: file.mime, size: file.size };
      claim = { _id: attachment, owner };
    }
    const discarded =
      resource === "issues" && req.method === "DELETE"
        ? state.issues.find((i) => i.id === id)?.evidence
        : null;
    if (Buffer.byteLength(JSON.stringify(updated)) > 2500000)
      return res
        .status(413)
        .json({ error: "Workspace limit reached. Remove older items." });
    try {
      if (claim) {
        const linked = await evidence.updateOne(
          { ...claim, issue: { $exists: false } },
          { $set: { issue: updated.issues[0].id }, $unset: { expires: 1 } },
        );
        if (!linked.matchedCount)
          return res.status(409).json({ error: "Attachment already in use." });
      }
      const write = await store.updateOne(
        { ...filter, "state.version": state.version },
        { $set: { state: updated } },
        { upsert: !row },
      );
      if (!write.matchedCount && !write.upsertedCount)
        throw Object.assign(Error("Conflict"), { code: 11000 });
    } catch (e) {
      if (claim)
        await evidence.updateOne(claim, {
          $set: { expires: new Date(Date.now() + 86400000) },
          $unset: { issue: 1 },
        });
      if (e.code === 11000)
        return res
          .status(409)
          .json({ error: "Refresh to see the latest changes." });
      throw e;
    }
    if (resource === "issues" && req.method !== "POST") {
      const before = state.issues.find((i) => i.id === id),
        after = updated.issues.find((i) => i.id === id);
      if (
        !after ||
        after.title !== before.title ||
        after.description !== before.description ||
        after.project !== before.project
      )
        await removeVector(db, owner, id);
    }
    if (discarded)
      await evidence.deleteOne({ _id: discarded.id, owner, issue: id });
    res.json(updated);
  };
}
