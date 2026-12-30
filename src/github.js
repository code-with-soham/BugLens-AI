export async function github(repo, token = "", number = 0, body, page = 1) {
  if (
    !/^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(repo) ||
    !Number.isSafeInteger(number) ||
    number < 0 ||
    !Number.isSafeInteger(page) ||
    page < 1
  )
    throw Error("Choose a valid repository and issue number.");
  const url =
    "https://api.github.com/repos/" +
    repo +
    "/issues" +
    (number ? "/" + number : body ? "" : "?state=all&per_page=20&page=" + page);
  const r = await fetch(url, {
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(15000),
    method: body ? (number ? "PATCH" : "POST") : "GET",
    headers: {
      Accept: "application/vnd.github+json",
      ...(token.trim() ? { Authorization: "Bearer " + token.trim() } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok)
    throw Error(
      {
        401: "Invalid or expired GitHub token.",
        403: "Check Issues permissions or GitHub rate limits.",
        404: "Repository or issue unavailable. Check the name and access.",
        429: "GitHub rate limit reached. Try again later.",
      }[r.status] || "GitHub request failed (" + r.status + ").",
    );
  const data = await r.json();
  if (Array.isArray(data))
    return {
      rows: data.filter((x) => !x.pull_request),
      more: data.length === 20,
    };
  if (data.pull_request)
    throw Error("Choose an issue instead of a pull request.");
  return data;
}
export function mapped(repo, row, local) {
  const github = { repo, number: row.number, remoteState: row.state };
  const status =
    row.state === "closed"
      ? "Resolved"
      : local && local.status !== "Resolved"
        ? local.status
        : "Open";
  return local
    ? { github, status }
    : {
        github,
        status,
        title: row.title.slice(0, 110),
        description: (row.body || "").slice(0, 2000),
      };
}
