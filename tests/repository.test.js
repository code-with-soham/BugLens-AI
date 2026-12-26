import test from "node:test";
import assert from "node:assert/strict";
import { apply, empty } from "../src/model.js";
const slug = "code-with-soham/TCS-NQT-2027";
const url = "https://github.com/" + slug;
const create = (repo) =>
  apply(empty(), "projects", "POST", "", {
    name: "TCS NQT",
    repo,
    description: "Daily Progress",
  });
test("Create and edit projects with GitHub links or short names", () => {
  for (const repo of [
    url,
    slug,
    url + "/",
    url + ".git",
    " " + url + "?tab=readme-ov-file#overview ",
    url.replace("github.com", "www.github.com"),
  ]) {
    const data = create(repo);
    assert.equal(data.projects[0].repo, slug);
    assert.equal(
      apply(create(""), "projects", "PATCH", "1", { repo }).projects[0].repo,
      slug,
    );
  }
  assert.equal(create("").projects[0].repo, "");
});
test("Reject unrelated hosts, credentials, incomplete URLs and nested GitHub pages", () => {
  for (const repo of [
    "https://github.com.evil.example/org/repo",
    "https://key@github.com/org/repo",
    "https://github.com/org",
    url + "/issues",
    url + "/../other",
    "org//repo",
    "https://example.com/org/repo",
  ])
    assert.throws(() => create(repo), /owner\/repository/);
});
test("Equivalent GitHub URLs preserve existing links and repository changes remain guarded", () => {
  const state = apply(create(slug), "issues", "POST", "", {
    title: "test",
    project: "1",
    github: { repo: slug, number: 1, remoteState: "open" },
  });
  assert.equal(
    apply(state, "projects", "PATCH", "1", { repo: url }).issues[0].github.repo,
    slug,
  );
  assert.throws(
    () => apply(state, "projects", "PATCH", "1", { repo: url + "2" }),
    /Unlink/,
  );
});
