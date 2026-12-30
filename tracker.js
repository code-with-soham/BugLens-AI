import { removeMonitor } from "./replays.js";
import { monitor, monitorId } from "./monitor.js";
import { assign, projectView, allowed } from "./collaboration.js";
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
        "monitor",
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
    const pid = req.get("X-BugLens-Project") || "";
    if (pid && (!team || !/^\d+$/.test(pid))) return res.sendStatus(403);
    let owner = team || user.email;
    const access = team
      ? { _id: owner, "team.members.key": memberKey(user) }
      : { _id: owner };
    const membership = pid
      ? await store.findOne(access, { projection: { team: 1 } })
      : null;
    if (pid && !membership) return res.sendStatus(403);
    const scope = pid
      ? { "state.projects": { $elemMatch: { id: pid, sharedWith: team } } }
      : null;
    const source = pid ? await store.findOne(scope) : null;
    if (pid && !source)
      return res.status(403).json({ error: "Live project access ended." });
    if (pid) owner = source._id;
    const filter = pid ? { _id: owner, ...scope } : access;
    if (resource === "stream") {
      if (req.method !== "GET") return res.sendStatus(400);
      return stream(store, filter, req, res, pid ? access : null);
    }
    const row = source || (await store.findOne(filter));
    const group = membership?.team || row?.team;
    if (team && !row)
      return res.status(403).json({ error: "Workspace access revoked." });
    const state = row?.state ?? empty();
    const view = projectView(state, pid);
    if (resource === "monitor") {
      if (!view.projects.some((p) => p.id === id)) return res.sendStatus(403);
      return monitor(
        req,
        res,
        db,
        owner,
        !pid && (!team || group.owner === memberKey(user)),
        user,
      );
    }
    if (!allowed(view, pid, resource, req.method, id, req.body?.values))
      return res.status(403).json({ error: "Outside the shared project." });
    if (resource === "evidence") return media(req, res, db, owner, pid, view);
    if (
      team &&
      group.owner !== memberKey(user) &&
      (req.method === "DELETE" ||
        (resource === "projects" && req.method !== "GET"))
    )
      return res.status(403).json({
        error:
          "Only the workspace owner can manage projects or delete records.",
      });

    if (resource === "similar") {
      if (req.method !== "POST") return res.sendStatus(405);
      try {
        return res.json(
          await similar(
            db,
            owner,
            view,
            pid ? { ...req.body, project: pid } : req.body,
          ),
        );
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
      return res.json(resource === "workspace" ? view : view[resource]);
    if (req.body?.version !== state.version)
      return res
        .status(409)
        .json({ error: "Workspace changed. Refresh and try again." });
    let updated, resolved;
    try {
      if (resource === "triage") {
        try {
          updated = await prepareReport(db, user, state, id, req.body.values);
        } catch (e) {
          if (e.safe) return res.status(e.status).json({ error: e.message });
          throw e;
        }
        if (updated === state) return res.json(view);
      } else
        updated = apply(
          state,
          resource,
          req.method,
          id,
          team && resource === "issues" && req.method !== "DELETE"
            ? (resolved = assign(req.body.values, group.members))
            : req.body.values,
          Date.now(),
          user.name,
        );
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
    if (resolved?.assigneeId !== undefined) {
      const item =
        req.method === "POST"
          ? updated.issues[0]
          : updated.issues.find((i) => i.id === id);
      const prev = state.issues.find((i) => i.id === item.id);
      item.assigneeId = resolved.assigneeId;
      if (pid && item.assigneeId) item.assignedByTeam = team;
      else delete item.assignedByTeam;
      if ((prev?.assigneeId || "") !== item.assigneeId) {
        updated.activity[0].action = item.assigneeId
          ? "assigned to " + item.assignee + " ·"
          : "unassigned";
        updated.activity[0].recipient = item.assigneeId;
      }
    }
    if (!team && resource === "issues" && req.method === "PATCH") {
      const current = updated.issues.find((i) => i.id === id);
      const prior = state.issues.find((i) => i.id === id);
      if (
        current.assignee !== prior.assignee ||
        current.project !== prior.project
      ) {
        delete current.assigneeId;
        delete current.assignedByTeam;
      }
    }
    const evidence = db.collection("evidence");
    const attachment = req.body?.values?.attachment;
    let claim;
    if (resource === "issues" && req.method === "POST" && attachment) {
      if (typeof attachment !== "string") return res.sendStatus(400);
      const item = updated.issues[0];
      const file = await evidence.findOne(
        {
          _id: attachment,
          owner,
          ...(pid ? { scope: pid } : {}),
          issue: { $exists: false },
        },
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
      if (pid && !(await store.findOne(access, { projection: { _id: 1 } })))
        throw Object.assign(Error("Revoked"), { code: 11000 });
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
    if (resource === "projects" && req.method === "DELETE")
      await removeMonitor(db, monitorId(owner, id));
    if (discarded)
      await evidence.deleteOne({ _id: discarded.id, owner, issue: id });
    res.json(projectView(updated, pid));
  };
}
