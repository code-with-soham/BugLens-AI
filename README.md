# BugLens AI

[Live app](https://buglens-ai-sk.vercel.app/) · [Team spaces](https://buglens-ai-sk.vercel.app/#app/Team) · [AI triage](https://buglens-ai-sk.vercel.app/#app/Triage)

## Phase 8D · Private session replay

Try [Monitor](https://buglens-ai-sk.vercel.app/#app/Monitor) as a guest. Choose an error and **Session replay**. Simulated examples support play, pause, restart, speed, stepping, scrubbing and event selection.

1. As a project owner, connect your site in Monitor, open **Setup → Enable replay**, then replace the old script with the new snippet. Existing installations continue error-only monitoring.
2. Connect your site's consent controls to the SDK. After a visitor opts in on the current page, call `BugLens.setReplayConsent(true)`. Call `BugLens.setReplayConsent(false)` on withdrawal, sign-out or entry into a sensitive workflow. Check consent again on new pages and after restoring a page from browser history. The SDK does not persist the choice.
3. Exclude click targets with `data-buglens-private` on a container. Form and editable controls are skipped. Leave replay off entirely on sensitive pages. The SDK records generic link, button and page clicks in a coarse 3×3 grid, viewport scroll direction and browser history traversal. It never reads input values, key presses, link destinations or page text for replay. Viewport scrolling and history are page-wide signals.
4. Use a test site with sample data. Click a button, then trigger a test exception. Inspect the event list in Monitor. No standalone replay upload occurs. Each eligible error may include the preceding 30 seconds, capped at 24 actions in quarter-second buckets. Hidden tabs clear the buffer. Withdrawing consent stops future recording and clears buffered actions. It does not retract prior uploads or disable standard error reporting.
5. Only the owner can view the latest recorded sequence for each retained group. Older events may lack a replay. Replays are excluded from Gemini, exported incident text and issues. Read access expires after 24 hours and MongoDB TTL cleanup runs asynchronously. **Disable & erase replays** removes saved traces, invalidates the replay token and keeps aggregates. Remove the site's consent hook and replace its script to stop old clients sending traces. Disconnecting or deleting the project also removes stored traces.

These are approximate action timelines, not screen recordings. Public SDK submissions are untrusted. Timing and coarse positions may still reveal usage patterns. Existing hosting and database quotas apply.

## Phase 8C · Incident investigation

Open [Monitor](https://buglens-ai-sk.vercel.app/#app/Monitor), select an error group and choose **Investigate**. A local assessment works without an API key. Set observed impact to an outcome you can verify. Owners can review the disclosure and choose **Investigate with Gemini**. Project members can read the latest saved report. Copy or download a text snapshot before disconnecting or before a group leaves the most recent 50. Choose **Create … priority issue** to file the assessment as an issue. Existing issues stay unchanged.

Only the server-selected event fields and the impact choice go to Gemini. No origin, project name, key, raw message, full stack or source code is included. Keep filenames and release labels public. Code examples are illustrative, never executed. Counts measure events, not people. Confirm causes and test suggested fixes against your build.

The existing Gemini configuration is reused. Owner requests share the 10-attempt daily UTC limit with issue triage. A project allows one active investigation. Unchanged reports are reused. New events keep the previous snapshot until an owner requests a refresh. Model availability and provider quotas still apply.

## Phase 8A and 8B · Browser monitoring

[Open Monitor](https://buglens-ai-sk.vercel.app/#app/Monitor). Guests can simulate repeat events locally. Sign in, create or select a project, enter its exact HTTPS origin and copy the script into the head before other scripts. HTTP localhost and 127.0.0.1 work with an explicit development port. Use one project per origin. Allow the BugLens host in script-src and connect-src if your site uses a content security policy.

```html
<script src="https://buglens-ai-sk.vercel.app/buglens.js" data-key="YOUR_PUBLIC_PROJECT_KEY" data-release="1.0.0" data-environment="production"></script>
```

Use production, staging or development. Set a public release label (1–40 letters, digits, underscores, dots or hyphens). For a pinned build, run `npm ci && npm run build:sdk`, self-host `dist/buglens.js` without data attributes and call `BugLens.init({ key, endpoint: "https://buglens-ai-sk.vercel.app/api?resource=collect", release, environment })`. The returned function removes both listeners. The TypeScript source lives in sdk/browser.ts.

Test on a connected development page with `setTimeout(() => { throw new TypeError("test") }, 0)` and `Promise.reject(new Error("test"))`. Monitor should show two groups. Repeat from the same position to increment a group. Select a group to file an issue. **Add sample** inserts a labeled dashboard event and counts toward totals. It does not exercise installation.

- Window errors and unhandled rejections send a predefined error class and category, JS basename, line, column, release, environment and public key. Keep sensitive data out of filenames and labels. No raw messages, page paths, cookies or stack traces in the payload. Hosting infrastructure may log request metadata.
- The server fingerprints those fields per project and atomically updates one MongoDB document. Group counts restart after eviction from the latest 50. The graph shows the last 60 minute buckets. The authenticated view follows version events via SSE with a polling fallback. Disconnect erases monitoring history. Filed issues remain.
- Public keys allow submission only. Origin filtering reduces browser misuse but non-browser clients can forge headers. Treat events as untrusted. Only owners configure or rotate keys. Limits are 20 attempts per page per minute, 120 accepted per project per minute, and 180 requests per IP per server instance per minute. Delivery is best effort. Blocked scripts, offline events, caught errors and some cross-origin failures may be missing or indistinguishable. No paid service is required. Hosting and database quotas still apply.

## Phase 7 guided interview demo

[Open the interactive demo](https://buglens-ai-sk.vercel.app/#demo). No account or provider credentials required. Three example reports cover checkout, mobile login and payment timeouts. Use the five steps to explain evidence, triage, local duplicate matching, workflow and analytics. Try applying High priority, linking the checkout duplicate and resolving the issue. Reset restores all 19 sample issues. The demo uses tab-scoped session storage and never writes to a real workspace. Local overlap scores are distinct from Gemini embedding scores.

## Collaborate on a project

1. Sign in, open Team and create a workspace. Switch back to Personal and choose **Projects → Share**. Choose a team you own and confirm. Choose Share live. Team members open Live projects → Open live to work on the original issues, notes, attachments and reports. Changes flow both ways. Use Personal → Projects → Live · Manage → Stop sharing to end access. Older copies remain independent.
2. In Team, enter the recipient address and select Send invitation. The server sends the invite directly through Brevo. With no sender configured, use New invite for a private code. The recipient signs in with the matching address and clicks Join. The link can be used once within 24 hours. A new code or link replaces the previous one. Keep links private because account email addresses are self-declared.
3. Edit an issue and choose a member. Look in **Inbox → Assigned to me** for assignment events. Live notifications work in the active, visible team workspace. Removed members lose access and their assigned issues become unassigned.

[Dashboard](https://buglens-ai-sk.vercel.app/#app) · [Local app](http://127.0.0.1:4173)

Phase 2 includes a dashboard, project catalog, issue list, board and two video guides. Phase 1 includes the landing page, a scripted checkout replay with a copyable report, and a MongoDB account system. The demo is illustrated in React. It does not send data to an AI provider.

## Email delivery

Set BREVO_API_KEY and BREVO_SENDER_EMAIL (verified in Brevo) on the server. Redeploy after changing Vercel settings. The app allows one email attempt per team per minute and 100 daily across the deployment. Only a successful provider response confirms submission. The link targets the production BugLens site.

## Run locally

Use Node 22.20+ and npm. From PowerShell in this directory, run:

```powershell
npm.cmd ci
npm.cmd start
```

Open http://127.0.0.1:4173. Start builds the UI and serves it with Express. After UI edits run `npm.cmd run build` and refresh. Restart for API changes. Run `npm.cmd test` for the isolated MongoDB integration test.

Without MONGODB_URI the launcher downloads MongoDB on first use and starts a loopback-only process with persistent WiredTiger storage under .data. Use only on a trusted development machine. The integration test uses its own temporary database.

## Phase 2 architecture

The React dashboard uses src/store.js to choose between browser-local guest data and authenticated Express requests. Guest data is seeded once per browser and does not sync. Export JSON downloads all projects and issues. Personal assignees are labels.

GET /api?resource=workspace returns one authenticated workspace. GET projects and issues use the same resource parameter. POST creates an item, PATCH and DELETE use an id query parameter. Mutations pass version and values in a JSON body with X-BugLens set to 1. tracker.js derives the owner from the server session. src/model.js shares validation between the two storage modes. MongoDB version comparisons prevent stale overwrites. Refresh on conflict. One document per account is capped at 2.5 MB of JSON for this release.

Search uses a Web Worker for text matching. GitHub links open a draft with the saved title and description, which are sent to GitHub in the URL when opened. Review sensitive content first. The videos in public are original silent WebM guides. The canvas renders a perspective-projected 3D point cloud.

Configure MONGODB_URI and GEMINI_API_KEY as server-side environment variables in Vercel.

## Structure

- src/main.jsx — React navigation, landing page, account forms and protected workspace view
- src/Report.jsx — sample playback, time seeking and clipboard export
- src/Waves.jsx and src/style.css — SVG artwork and responsive styles
- api/index.js — Express endpoint, validation, scrypt passwords, random session cookies and MongoDB indexes
- server/local.js — local static server and database launcher
- tests/auth.test.js — sign-up, validation, login, duplicate handling, session and logout checks

## Hosting

The Vercel project is buglens-ai-sk. Use the Vite preset, npm run build and dist. The api directory contains the Node function. Deploy the project root without .env, .data, logs, node_modules or dist. There is no automatic Git deployment configured.

The production MongoDB workflow passed end-to-end checks. Anonymous users can still try the guest dashboard. The API checks MongoDB connectivity and index initialization before advertising sign-in. Guest changes stay separate from a signed-in workspace. Production uses guest mode when MONGODB_URI is absent. For hosted accounts use a dedicated free Atlas cluster, a database user limited to read/write on buglens, and a network configuration allowing your server's egress. Add MONGODB_URI as a sensitive Production environment variable in Vercel and redeploy. Never prefix it with VITE_. Verify registration and sign-out on the production URL. Local accounts do not sync.

Sessions last seven days. Email ownership verification and password recovery are outside Phase 1. The request limiter is per server instance. Add shared rate limiting before a wider rollout.

## Phase 3 — visual analysis

Open [Analyze](https://buglens-ai-sk.vercel.app/#app/Analyze). Choose a sample or drop a screenshot or video, describe the expected result, generate a draft, then edit it and choose a project. Filing always requires a click. Sign in before starting if you need cloud storage.

- On device runs English OCR using locally hosted Tesseract.js assets. It inspects up to 12 video frames for pixel changes or uniform frames and reads text on up to four frames. It can miss transient events and misread text. It does not infer a verified root cause or inspect audio.
- Gemini mode is available to signed-in accounts when GEMINI_API_KEY exists. Use a Google AI Studio free project without billing. Add GEMINI_API_KEY as a Sensitive Production variable in Vercel and redeploy. Never use a VITE_ prefix. The app cannot infer Google billing status from a key. The server requests gemini-3.1-flash-lite with original media (including any audio), context and a structured response schema. Free-tier inputs may be used by Google to improve products. Redact secrets, faces and personal information before sending. Consent is required. Requests are limited to five per account and 30 globally per UTC day. Failed requests count. No automatic paid fallback.
- Files accepted by the UI are PNG, JPEG, WebP, MP4 and WebM up to 12 MiB. Video playback depends on browser codec support. The UI limits recordings to 60 seconds. Only byte limits and signature checks are enforced server-side. Guest reports save text locally. Logged-in users may attach originals or save just the text.
- Media is stored in the buglens.evidence collection. Uploads and reads use 2 MiB parts under an authenticated session. An abandoned upload expires after 24 hours via a TTL index. Linked evidence remains until the issue is deleted. Per-account checks limit files to 24 MiB total and 40 items. A shared pre-upload check limits total evidence to 120 MiB. These checks are estimates under concurrent uploads. Monitor Atlas usage. The JSON export contains attachment metadata only.
- src/Capture.jsx and src/Evidence.jsx manage review, upload and retrieval. src/vision.js samples frames and detects error messages. media.js handles storage and quota checks. gemini.js validates the model response. ocr-assets.mjs copies OCR files during npm run build. The server should be restarted after code or environment changes.
- Run npm test for temporary MongoDB integration, pixel-analysis tests and simulated Gemini transport tests. To verify Gemini separately, sign in, open Analyze, use a sample, consent, generate and verify the source label and evidence.


## Phase 4 — semantic search and duplicate review

Open [Search](https://buglens-ai-sk.vercel.app/#app/Search). Guests can compare words and a small set of related terms on their device. To use cloud search, sign in, choose the project scope and enable Gemini embeddings. Keep sensitive content out of reports and queries. Search by symptom, or choose Duplicates to compare reports in each project. The issue editor and generated drafts also include a duplicate check. Linking preserves both histories and statuses. Use Duplicates to unlink. Removing the original clears the links.

- POST /api?resource=similar uses the authenticated workspace. Supported modes are search, draft and duplicates. Consent is required on each request. The browser does not send every keystroke to Gemini.
- vectors.js embeds at most 1,300 characters per issue using Gemini Embedding 2 and a sentence similarity prefix. Notes, attachments and assignee fields are excluded. The existing server-only GEMINI_API_KEY is reused. Issue embeddings are cached in buglens.issueVectors, with one content fingerprint per issue. Edits invalidate affected entries. Queries are embedded on demand.
- buglens_text_v1 is a 768-dimensional cosine Atlas Vector Search index with tenant and project filters. Search and draft checks use exact vector retrieval and validate current issue IDs and fingerprints. Results missing during index refresh are scored directly from the current embeddings. The UI reports the engine used. Full duplicate scans compute same-project pairwise cosine similarity in the server over the cached Gemini vectors. No second model or database is required.
- 78% similarity is the initial review threshold. This is a heuristic, not a confidence level. Broader semantic results are available separately. The search returns at most 12 hits and a draft at most 3. Duplicate review lists at most 25 pairs. Up to 200 issues per selected scope and 25 new embeddings per indexing pass are supported. Repeat a search to continue indexing. Application caps are 100 embedded texts per account and 500 overall per UTC day, including queries and failed attempts. Provider quotas can be lower. Keep billing disabled in Google AI Studio. Use on-device matching if quota is unavailable.
- npm test covers similarity, anonymous access controls, cache isolation and invalidation, duplicate relationships, application workflows and provider response validation. Local MongoDB without Atlas search uses direct cosine comparison for the cloud path.

### Reproduce the Phase 4 check

1. In a test project, file two reports about an unresponsive checkout button with different wording. File an unrelated report about profile photo cropping. Add the same checkout report to a second project.
2. Enable Gemini for the first project only. Search for "Cannot proceed to payment when pressing checkout". Verify that the two in-scope checkout results rank above the profile report. Review broader matches separately. The project filter must exclude the second project.
3. Run Duplicates, link the matching pair, reload and unlink. Edit one report to describe an unrelated event. Scan again and verify that the old pair no longer appears.
4. In an issue draft, describe the same broken checkout button and choose Check with Gemini. The current issue should never be returned as its own duplicate.

The production check used synthetic reports. Scores vary by text and model. Initial writes may use exact comparison until Atlas catches up. The search result displays the active engine.

## Phase 5

- **Team** creates separate shared workspaces. Sign in, create a team and share a single-use invite privately. Codes expire in 24 hours. A team can have 20 members. Only the owner can manage projects, remove other members or delete records. Removing someone revokes future workspace access. Existing downloads remain with recipients. Team assignments use member IDs.
- **Inbox** shows the last 100 issue and project changes. Read state is per browser and account. Visible team tabs listen for server-sent change events, with version polling when change streams are unavailable. Updates pause while editing or saving. On a version conflict, retain a copy of your edits, close the editor and retry with the current version.
- **GitHub** uses owner/repository from project settings. Public browsing works without credentials. A fine-grained GitHub token with repository Issues access enables private reads or approved writes. The browser sends the token directly to GitHub. Leave the GitHub page to clear it. Imported text is shared with the workspace. Pull and push are manual. A new publication includes the title and description only. Check GitHub before repeating a write if the connection fails.
- **Analytics** measures issues created and currently resolved in the chosen period, using local BugLens dates. Median resolution is the time from creation to latest closure for those resolved issues. Backlog, workload, priority and CSV cover the project across all dates. Deleted issues are excluded.
- Run npm test for isolated MongoDB collaboration and event tests, simulated GitHub writes, analytics and prior regression tests. No additional paid services or server tokens required. Active team streams consume hosting and database quotas.

## Phase 6 — Gemini triage

Open Triage from the sidebar or a saved issue. Select an issue, review the text and approve generation. The authenticated POST endpoint at /api?resource=triage&id=ISSUE_ID uses the current workspace version and values.consent. The server sends only the saved issue title and description to Gemini, excluding separate notes, attachments and account details. Remove sensitive information from the text. Guest mode includes a labeled sample.

A single structured Gemini response provides the summary, cause hypothesis, evidence, unknowns, recommended priority, rationale, investigation steps, conditional fixes and regression scenarios. Results are advisory. No code is executed or posted to GitHub. Apply priority separately after review. The report is stored with its issue and can be copied or downloaded as plain text. Export combines saved reports across the selected project. Editing the title, description or project invalidates that report. Updating status, priority or notes preserves it.

Uses the existing server-side GEMINI_API_KEY. The app limits generation to 10 attempts per signed-in account per UTC day. Provider limits are shared and can be lower. There is no automatic retry or alternate provider. Use a free-tier Gemini project to avoid charges. Reports are generated on demand, with no scheduled emails or background submissions.

Run npm test for transport, validation, MongoDB integration, permission and rendering coverage. The local tests use simulated Gemini responses.



## GitHub sign-in, repository library and bug finder

1. In Projects, choose **Import from GitHub**, or open **GitHub** in the sidebar. Search public repositories by username or organization without credentials. A signed-in user can also choose **Connect GitHub**. New users can choose **Continue with GitHub** at sign-up.
2. Use **Manage repository access** to install the GitHub App and grant selected or all repositories. Organizations may require approval. Refresh to load every page of accessible repositories plus your public repositories. Filter by name or visibility. For temporary access, a fine-grained read token goes directly from the browser to GitHub.
3. Choose a repository. Workspace owners can create a project or link an existing one. Linking stores the repository name in the workspace. Each member needs independent GitHub access to read private code.
4. Choose **Check for bugs**. The browser reads the default branch commit, checks and statuses, then parses eligible JavaScript, TypeScript, JSX, TSX and strict JSON in a worker. Select **Scan next** for each additional batch of 12 files. Source is never executed, saved in MongoDB or sent to Gemini by the scanner. Connected requests pass through the BugLens API. Direct public and token reads go to GitHub.
5. Inspect file and line links before choosing **Create issue**. This shares finding metadata, the commit link and suggested next step with the workspace. Publishing to GitHub remains a separate manual action.

This is a static check for common mistakes, including assignments in conditions, comparisons with NaN, unreachable statements and async callbacks in forEach. It can miss bugs or report false positives. Use Monitor for runtime errors. Generated paths, large files over 200 KB and unsupported formats are excluded. Results show skipped files and partial coverage. GitHub rate limits, truncated trees and unavailable checks can limit coverage. The connected API caps trees at 12,000 entries. Up to 100 checks and 100 statuses are requested per commit, with up to 30 findings per file.

### Enable the GitHub App

- [Register a GitHub App](https://github.com/settings/apps/new) with homepage https://buglens-ai-sk.vercel.app and callback https://buglens-ai-sk.vercel.app/api?resource=github&op=callback . Disable webhooks. Allow installation on other accounts for multi-user access.
- Set read-only repository permissions for Contents, Issues, Checks and Commit statuses, plus account permission for Email addresses. Metadata is included automatically. No private key or webhook secret is needed.
- Set server-only GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and GITHUB_APP_SLUG (the part after github.com/apps/) in Vercel Production, then redeploy. Never commit credentials. For a different domain or development, set GITHUB_CALLBACK_URL to its registered absolute API callback URL. Keep MONGODB_URI configured.
- OAuth uses a ten-minute single-use state, PKCE and a browser nonce. GitHub-only sign-up requires a verified primary email. Existing email users must sign in with their password before linking. The GitHub access token is encrypted in an HTTP-only cookie bound to the BugLens session for at most eight hours. Reconnect when it expires. Password accounts may unlink in BugLens. Revoke the provider grant in GitHub account settings to withdraw GitHub authorization.
