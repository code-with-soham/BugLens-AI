export function gitPath({
  op,
  repo,
  login,
  sha,
  installation,
  page = 1,
  number = 0,
}) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000)
    throw Error("Invalid page.");
  const paging = "per_page=100&sort=full_name&direction=asc&page=" + page;
  if (op === "installations")
    return "/user/installations?per_page=100&page=" + page;
  if (
    op === "installed" &&
    Number.isSafeInteger(installation) &&
    installation > 0
  )
    return (
      "/user/installations/" +
      installation +
      "/repositories?per_page=100&page=" +
      page
    );
  if (op === "mine") return "/user/repos?visibility=all&" + paging;
  if (
    op === "public" &&
    typeof login === "string" &&
    /^[a-z\d][a-z\d-]{0,38}$/i.test(login)
  )
    return "/users/" + login + "/repos?type=owner&" + paging;
  if (
    typeof repo !== "string" ||
    !/^[\w-]+\/(?!\.{1,2}$)[\w.-]{1,100}$/.test(repo)
  )
    throw Error("Check the owner and repository name.");
  const base = "/repos/" + repo;
  if (op === "history") return base + "/commits?per_page=20";
  if (op === "head") return base + "/commits?per_page=1";
  if (op === "issues" && Number.isSafeInteger(number) && number >= 0)
    return (
      base +
      "/issues" +
      (number ? "/" + number : "?state=all&per_page=20&page=" + page)
    );
  if (typeof sha === "string" && /^[0-9a-f]{40}$/.test(sha)) {
    if (op === "commit") return base + "/git/commits/" + sha;
    if (op === "tree") return base + "/git/trees/" + sha + "?recursive=1";
    if (op === "blob") return base + "/git/blobs/" + sha;
    if (op === "checks")
      return base + "/commits/" + sha + "/check-runs?per_page=100";
    if (op === "status")
      return base + "/commits/" + sha + "/status?per_page=100";
  }
  throw Error("Invalid GitHub request.");
}
export function gitError(status) {
  return (
    {
      401: "GitHub access expired. Reconnect your account.",
      403: "Check GitHub permissions or rate limits.",
      404: "Repository unavailable. Check the name and GitHub App access.",
      409: "This repository has no commits yet.",
      429: "GitHub rate limit reached. Retry later.",
    }[status] || "GitHub request failed (" + status + ")."
  );
}
