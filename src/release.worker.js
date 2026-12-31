import { investigate, example } from "./regression.js";
import { readGit } from "./gitClient.js";
self.onmessage = async ({ data: { repo, access, from, to, sample } }) => {
  try {
    const read = (op, sha) =>
      readGit({ op, repo, sha }, access, AbortSignal.timeout(20000));
    const result = sample
      ? await example()
      : await investigate(read, from, to, (done, total) =>
          postMessage({ progress: done + " / " + total + " files reviewed" }),
        );
    postMessage({ result });
  } catch (e) {
    postMessage({ error: e.message || "Comparison failed." });
  }
};
