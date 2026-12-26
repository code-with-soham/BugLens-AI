// Credentials are read only by the server. Never use request headers to construct the invite destination.
export function mailReady() {
  return !!(
    process.env.BREVO_API_KEY?.trim() && process.env.BREVO_SENDER_EMAIL?.trim()
  );
}
export async function deliverInvite(email, code, transport = fetch) {
  const link = "https://buglens-ai-sk.vercel.app/#join/" + code;
  const response = await transport("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    redirect: "error",
    headers: {
      "content-type": "application/json",
      "api-key": process.env.BREVO_API_KEY?.trim(),
    },
    body: JSON.stringify({
      sender: {
        name: "BugLens AI",
        email: process.env.BREVO_SENDER_EMAIL?.trim(),
      },
      to: [{ email }],
      subject: "Your BugLens AI workspace invitation",
      textContent:
        "You have been invited to collaborate on BugLens AI. Sign in with this email address, then select Join. This private link expires in 24 hours and works once.\n\n" +
        link +
        "\n\nIf you weren't expecting this invitation, ignore this email.",
    }),
  });
  if (!response.ok || !(await response.json()).messageId)
    throw Error("Mail unavailable");
}
export async function sendInvite(
  store,
  admin,
  email,
  recipient,
  token,
  digest,
  res,
  send = deliverInvite,
) {
  const fail = (status, error) => res.status(status).json({ error });
  const previous = await store.findOne(admin, { projection: { team: 1 } });
  if (!previous) return fail(403, "Owner access required.");
  if (!recipient) return fail(400, "Enter an email address.");
  if (!mailReady())
    return fail(
      503,
      "Email delivery is not configured. Use a single-use code instead.",
    );
  const now = Date.now(),
    day = new Date(now).toISOString().slice(0, 10);
  const locked = await store.updateOne(
    {
      ...admin,
      $or: [
        { "team.sentAt": { $lt: now - 60000 } },
        { "team.sentAt": { $exists: false } },
      ],
    },
    { $set: { "team.sentAt": now } },
  );
  if (!locked.modifiedCount)
    return fail(429, "Wait one minute before sending another email.");
  // Keep public signups from consuming more than a small portion of the provider quota.
  const counter = await store.findOneAndUpdate(
    { _id: "mail-budget" },
    [
      {
        $set: {
          day,
          count: {
            $cond: [{ $eq: ["$day", day] }, { $add: ["$count", 1] }, 1],
          },
        },
      },
    ],
    { upsert: true, returnDocument: "after" },
  );
  if (counter.count > 100)
    return fail(429, "The daily email limit was reached. Use an invite code.");
  const hash = digest(token);
  const saved = await store.updateOne(
    { ...admin, "team.invite": previous.team.invite ?? null },
    {
      $set: {
        "team.invite": hash,
        "team.until": now + 86400000,
        "team.recipient": recipient,
      },
    },
  );
  if (!saved.modifiedCount)
    return fail(409, "Invitation changed. Please try again.");
  try {
    await send(email, token);
    return res.json({ sent: true });
  } catch {
    const old = previous.team;
    const restore = old.invite
      ? {
          $set: {
            "team.invite": old.invite,
            "team.until": old.until,
            "team.recipient": old.recipient ?? null,
          },
        }
      : { $unset: { "team.invite": 1, "team.until": 1, "team.recipient": 1 } };
    await store.updateOne({ ...admin, "team.invite": hash }, restore);
    return fail(
      502,
      "Email could not be sent. Use an invite code or try again later.",
    );
  }
}
