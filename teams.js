import { randomUUID, randomBytes, createHash } from "node:crypto";
import { mailReady, sendInvite } from "./invitations.js";
import { share } from "./collaboration.js";
import { empty } from "./src/model.js";
const hash = (s) => createHash("sha256").update(s).digest("hex");
export const memberKey = (user) => hash(user.email);
const who = (user) => ({ key: memberKey(user), name: user.name });
export async function teams(store, user, req, res) {
  const key = memberKey(user),
    { op } = req.query;
  const error = (status, message) =>
    res.status(status).json({ error: message });
  if (req.method === "GET") {
    const list = await store
      .find({ "team.members.key": key }, { projection: { team: 1 } })
      .toArray();
    const ids = list.map((t) => t._id);
    const sources = ids.length
      ? await store
          .find(
            { "state.projects.sharedWith": { $in: ids } },
            { projection: { "state.projects": 1 } },
          )
          .toArray()
      : [];
    const projects = sources.flatMap((s) => s.state.projects);
    return res.json(
      list.map(({ _id, team }) => ({
        id: _id,
        name: team.name,
        members: team.members,
        me: key,
        emailReady: mailReady(),
        linked: projects
          .filter((p) => p.sharedWith?.includes(_id))
          .map(({ id, name, color }) => ({ id, name, color })),
        admin: team.owner === key,
        owner: team.owner,
      })),
    );
  }
  if (req.method !== "POST") return error(405, "Invalid method.");
  const { name, code, id, target } = req.body || {};
  if (op === "create") {
    if (typeof name !== "string" || !name.trim() || name.length > 50)
      return error(400, "Enter a workspace name.");
    if ((await store.countDocuments({ "team.owner": key })) >= 10)
      return error(400, "Workspace limit reached.");
    const id = "team-" + randomUUID();
    await store.insertOne({
      _id: id,
      team: { name: name.trim(), members: [who(user)], owner: key },
      state: empty(),
    });
    return res.json({ id });
  }
  if (op === "join") {
    if (typeof code !== "string" || !code.trim())
      return error(400, "Enter an invite code.");
    const joined = await store.findOneAndUpdate(
      {
        "team.invite": hash(code.trim()),
        $or: [{ "team.recipient": null }, { "team.recipient": key }],
        "team.until": { $gt: Date.now() },
        "team.members.key": { $ne: key },
        "team.members.19": { $exists: false },
      },
      {
        $push: { "team.members": who(user) },
        $unset: { "team.invite": 1, "team.until": 1, "team.recipient": 1 },
        $inc: { "state.version": 1 },
      },
      { projection: { _id: 1 } },
    );
    return joined
      ? res.json({ id: joined._id })
      : error(400, "Invite expired, used, or already joined.");
  }
  if (typeof id !== "string" || !id.startsWith("team-"))
    return error(400, "Invalid workspace.");
  const admin = { _id: id, "team.owner": key };
  if (op === "share" || op === "unshare")
    return share(store, user, admin, req.body, res, op === "unshare");
  if (op === "invite" || op === "email" || op === "revoke") {
    const email = req.body.email ?? "";
    if (
      typeof email !== "string" ||
      email.length > 254 ||
      (email && !/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email))
    )
      return error(400, "Enter a valid recipient email.");
    const recipient = email ? hash(email.toLowerCase()) : null;
    if (
      recipient &&
      (await store.findOne(
        { ...admin, "team.members.key": recipient },
        { projection: { _id: 1 } },
      ))
    )
      return error(400, "Already a member.");
    const token = randomBytes(24).toString("base64url");
    if (op === "email")
      return sendInvite(store, admin, email, recipient, token, hash, res);
    const r = await store.updateOne(
      admin,
      op === "invite"
        ? {
            $set: {
              "team.invite": hash(token),
              "team.recipient": recipient,
              "team.until": Date.now() + 86400000,
            },
          }
        : {
            $unset: { "team.invite": 1, "team.until": 1, "team.recipient": 1 },
          },
    );
    return r.matchedCount
      ? res.json(op === "invite" ? { code: token } : {})
      : error(403, "Owner access required.");
  }
  if (op === "remove" || op === "leave") {
    const member = op === "leave" ? key : target;
    if (typeof member !== "string" || (op === "remove" && member === key))
      return error(400, "Invalid member.");
    const filter =
      op === "leave" ? { _id: id, "team.owner": { $ne: key } } : admin;
    const r = await store.updateOne(
      { ...filter, "team.members.key": member },
      {
        $pull: { "team.members": { key: member } },
        $set: {
          "state.issues.$[assigned].assignee": "",
          "state.issues.$[assigned].assigneeId": "",
        },
        $inc: { "state.version": 1 },
      },
      { arrayFilters: [{ "assigned.assigneeId": member }] },
    );
    if (!r.modifiedCount) return error(403, "Membership change denied.");
    await store.updateOne(
      {
        "state.issues": {
          $elemMatch: { assignedByTeam: id, assigneeId: member },
        },
      },
      {
        $set: { "state.issues.$[assigned].assignee": "" },
        $unset: {
          "state.issues.$[assigned].assigneeId": 1,
          "state.issues.$[assigned].assignedByTeam": 1,
        },
        $inc: { "state.version": 1 },
      },
      {
        arrayFilters: [
          { "assigned.assigneeId": member, "assigned.assignedByTeam": id },
        ],
      },
    );
    return res.json({});
  }
  if (op === "delete") {
    if (
      await store.findOne(
        { _id: user.email, "state.projects.sharedWith": id },
        { projection: { _id: 1 } },
      )
    )
      return error(
        409,
        "Stop sharing live projects before deleting this team.",
      );
    const r = await store.deleteOne({
      ...admin,
      "state.projects": { $size: 0 },
      "state.issues": { $size: 0 },
      "team.members": { $size: 1 },
    });
    return r.deletedCount
      ? res.json({})
      : error(
          409,
          "Only the owner can delete an empty workspace with no other members.",
        );
  }
  return error(400, "Unsupported action.");
}
let watchers = 0;
export async function stream(store, filter, req, res, access) {
  const version = Number(req.query.version);
  const check = async () => {
    if (access && !(await store.findOne(access, { projection: { _id: 1 } })))
      return undefined;
    return (await store.findOne(filter, { projection: { "state.version": 1 } }))
      ?.state.version;
  };
  const current = await check();
  if (current === undefined) return res.sendStatus(403);
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  const send = (v) =>
    res.write("data: " + JSON.stringify({ version: v ?? -1 }) + "\n\n");
  if (current !== version) {
    send(current);
    return res.end();
  }
  res.write(": connected\n\n");
  let changes,
    stopped = false;
  const until = Date.now() + 24000;
  res.on("close", () => {
    stopped = true;
    changes?.close().catch(() => {});
  });
  try {
    if (watchers >= 2) throw Error("Using version polling");
    changes = store.watch([{ $match: { "documentKey._id": filter._id } }], {
      maxAwaitTimeMS: 2000,
    });
    watchers++;
    await changes.tryNext();
    while (!stopped && Date.now() < until) {
      const next = await check();
      if (next !== version) {
        send(next);
        return;
      }
      await changes.tryNext();
    }
  } catch {
    await changes?.close().catch(() => {});
    while (!stopped && Date.now() < until) {
      const next = await check();
      if (next !== version) {
        send(next);
        return;
      }
      await new Promise((done) => setTimeout(done, 3000));
    }
  } finally {
    if (changes) watchers--;
    await changes?.close().catch(() => {});
    if (!res.writableEnded) res.end();
  }
}
