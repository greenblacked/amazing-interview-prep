# Amazing Interview Prep

A two-hour mock interview studio for engineering management, coding, SQL, system design, low-level design, and AI coding. Choose Junior, Mid-level, or Senior. Each prompt includes space for an answer, an interviewer rubric and a 0 to 2 scorecard. The timer and notes live in the current browser profile. Clearing site data removes them.

The five technical formats follow the [Tech OA & Interview Questions collection](https://github.com/perixtar/Tech-OA-Interview-Questions). Scenarios and rubrics are written for this studio. New sessions start with four spoken questions and four follow-ups (40 minutes), then four practical cases (80 minutes). The five technical tracks draw their topics from the linked upstream collection. Engineering management questions are original. Engineering Management adds people, delivery, and organizational decisions.

## How a session prepares you

Practice runs as a loop of brief, attempt, score and debrief. Before you start, a prep sheet for your track and level shows what interviewers listen for, the shape of a good answer, common misses and the bar for the level, plus your recent results at that level. During the session:

- Every prompt, spoken and practical, has a model answer written for the chosen level, and the studio asks you to try first. Revealing it without notes is allowed but flagged in the debrief.
- A System, Light or Dark switch in the header sets the color theme. The choice is stored in this browser under `interview:theme`.
- Each prompt has a 0 to 2 scorecard (Missed, Partly, Clearly) against criteria for the track (a score can be cleared), and the time used is shown against its allowance.
- The session clock keeps running across tabs and when you leave the session, and the Leave session button shows what happens to the clock.
- Pause clock freezes a timed session for a break. Untimed, chosen before you begin, counts your practice time up with no deadline.
- Warnings appear at 30, 10, 5 and 1 minutes left. When time is up, your notes become read-only and you open the debrief from there.
- A pace check shows whether you are behind the plan, and a bar beside each prompt shows its suggested time.
- The studio remembers the last track and level you chose, under the key `interview:last`.
- Where the browser cannot save, the save label says so, closing the tab asks first, and the session lives only in that tab and does not survive a reload. Download notes saves a Markdown file, or selects the text to copy where downloads are blocked. Without the Web Locks API, a tab that sees another tab change its session returns to the studio instead of editing it.
- The finish view gives a debrief with a work-on-next list, your notes for each prompt, and copy-as-Markdown and print options.
- Past attempts: a summary of the latest 30 finished sessions for each track and level is stored in this browser under the key `interview:history`. The full notes, scores and self-review of the latest 10 are kept under `interview:attempt:<id>`, one key per attempt. From the prep sheet you can open the list: View, copy and print are available for the latest 10, older attempts keep only their summary, and any attempt can be deleted. Deleting an attempt also removes it from your recent results.
- Starting a new session asks first when it would replace an unfinished one, and offers to resume it instead.
- Clearing site data removes everything the studio stores, including your notes.

## Run locally

Use Node 24 and npm.

```sh
npm ci
npm run check
npm run dev
```

Open the local URL printed by Wrangler. Only the static files under `public/` are served. The app has no runtime package dependencies, backend, analytics, or AI API billing.

Browser tests: `tests/browser` runs in CI against the static files in Chromium, Firefox and WebKit, with pinned Playwright browsers, and screenshots are attached to each run. To run them locally (optional):

```sh
python -m pip install --require-hashes --only-binary :all: -r .github/requirements/browser.txt
python -m playwright install chromium firefox webkit
BROWSERS='chromium firefox webkit' python -m pytest -p no:cacheprovider tests/browser
```

## Deployment

One Worker named `amazing-interview-prep` hosts production and two named Worker Previews, `dev` and `stage`. The production hostname is **interview.szolotov.com**. The zone must be active and the three hostnames below must be available for Worker custom domains.

Add **CLOUDFLARE_API_TOKEN** as a secret in each GitHub environment (`dev`, `stage` and `production`) under Settings → Environments, and optionally the variable `CLOUDFLARE_ACCOUNT_ID` (without it the account comes from the zone lookup). Use a Workers deployment token scoped to your Cloudflare account and the szolotov.com zone. It needs product-level Workers Admin to deploy the Worker and its previews, Workers Routes Write for domain binding, and Zone Read for account discovery. A repository-level `CLOUDFLARE_API_TOKEN` secret still works while the environments get their own, and an environment secret takes precedence over it. A deploy fails with a clear message when neither exists. The Repository settings workflow can remove the repository secret, and only once all three environments hold their own.

Pushes to `dev` and `stage` deploy those previews, and a `vMAJOR.MINOR.PATCH` tag deploys production. There is no scheduled or main-branch deployment: the first release already exists. Each preview must serve its expected Git SHA and homepage on its named workers.dev URL, and the custom domains remain configured for browser access.

| Environment | Source | Hostname |
| --- | --- | --- |
| Development | dev | dev.interview.szolotov.com |
| Staging | stage | stage.interview.szolotov.com |
| Production | vMAJOR.MINOR.PATCH tags on the current stage-to-main merge commit | interview.szolotov.com |

## Changes and releases

Open feature PRs against dev. Promote dev to stage, then stage to main. CI runs four checks. `validate` runs the session tests and a Wrangler dry run, then repeats the dry run after an install without package install scripts, the mode the deploy job uses. `promotion` passes at once for a PR into dev. For a PR into stage or main it waits for the source branch's Deploy run to succeed, which can take about 20 minutes, then verifies that the preview serves the exact PR head SHA, the homepage, the Content-Security-Policy header and the JavaScript and CSS content types. `lint` runs actionlint and shellcheck. `browser` runs the browser tests in Chromium, Firefox and WebKit and uploads their screenshots for seven days. A newer PR revision cancels its older run, and branch pushes are never cancelled. Use Actions → CI → Run workflow to recheck a branch manually. Deployment first reruns validation on the exact revision in a job without credentials, and only then starts the job that holds them. The Security workflow adds `gitleaks` (secrets in history and the working tree), `zizmor` (workflow audit) and `codeql` (code scanning, an advanced setup pinned by commit). Dependabot keeps actions, npm and the Python requirements current on dev. Every pull request into dev, stage and main must show these eight checks green before it can merge: `validate`, `promotion`, `lint`, `browser`, `gitleaks`, `zizmor`, `codeql` and "No co-author trailers in commits". They are required by the rulesets described under Repository settings, with merge commits only and every review thread resolved.

Tagged production deploys record the active Worker version first, verify the workers.dev hostname with bounded retries, and roll back to the recorded version automatically if the deploy or that check fails. The custom domain check only warns. A failed, cancelled or rolled-back tagged deploy opens or updates a "Production deploy failed" issue that links the run.

The Strip PR attribution workflow removes tool footers and every Co-authored-by line from pull request bodies, and fails a PR into dev, stage or main whose commits carry a Co-authored-by trailer ("No co-author trailers in commits" is a required check); run it by hand with a PR number to clean one that is already open or merged.

After promoting stage to main, run **Actions → Cut release → Run workflow** on main. Leave version empty to release the next minor version after the highest vX.Y.Z tag, or enter an exact vX.Y.Z greater than every existing tag. The workflow runs the same checks as the tagged deploy: main must be the merge commit of a stage-to-main pull request with the same tree. It then creates the annotated tag on main and starts Deploy on that tag, and its run summary links the Deploy run. The tagged deploy verifies the live Worker before publishing the GitHub release. To remove branches that main already contains, list them in delete_branches, separated by spaces. A branch is deleted only when it has no commits missing from main and no open pull request uses it. main, stage and dev are never deleted. Untick release_tag to clean up branches without releasing, and tick dry_run to see the plan without changing anything. Do not run cleanup while someone is pushing to the listed branches.

An unmerged stale branch is removed by running **Actions → Prune one branch → Run workflow** on main with the branch name and its expected tip SHA. Leave dry_run ticked first to see the plan, then untick it to delete. The workflow refuses main, stage, dev, protected branches, branches with an open pull request and any branch whose tip differs from the given SHA.

Rollback is automatic when a tagged deploy fails its check. To ship a fix, revert the faulty change through dev, stage and main and cut a patch release with Cut release, entering the next patch version (vX.Y.Z+1) as version. A cancelled run can only attempt the rollback on a best-effort basis, so after one, check which revision is live with the `revision.txt` command below. If it is not the revision you expect, roll back to the previous healthy version on the production Worker's Deployments page in Cloudflare, or re-run the Deploy run that the issue links.

```sh
curl -fsS https://interview.szolotov.com/revision.txt
curl -fsS https://interview.szolotov.com/ | head
```

If activation fails, inspect the failed job for the environment and revision. A zone lookup error means the token cannot see the active zone. A domain binding error may indicate a conflicting DNS record. A smoke failure means the expected revision or homepage did not reach the public hostname within the retry window. Check DNS and certificate status before rerunning Deploy.

## Repository settings

`.github/settings` keeps the settings that are not in the code, as files that a maintainer reviews like any change.

| File | What it holds |
| --- | --- |
| `ruleset-branches.json` | The ruleset for dev, stage and main. It has no bypass actors, so nobody, an administrator included, can delete these branches, force-push to them or merge into them without a pull request. Merge commits only, every review thread resolved, zero required approvals, and the eight required checks listed under Changes and releases. |
| `ruleset-release-tags.json` | Tags `v*` can never be moved or deleted. Creating them stays allowed, because Cut release tags through the API. A failed release is fixed with a new patch tag, never by moving a tag. |
| `environments.json` | The `dev` (branch `dev`), `stage` (branch `stage`), `production` (tags `v*`) and `repo-settings` (branch `main`, required reviewer) environments, and the secrets each must hold. |
| `code-scanning.json` | CodeQL default setup off, so the advanced `codeql` job can upload its results, and the dependency graph state, which is only reported (an action needed line, never drift, so check and apply exit clean while it is off) and never changed by the script. |

The Repository settings workflow (Actions, run on main) checks or applies these files. It is a manual dispatch that refuses to run from any other branch, and its job waits in the `repo-settings` environment for the required reviewer. Check is the default and a dry run: it prints what differs and writes nothing. Apply first prints the planned changes with a diff for each ruleset, then writes them, replacing each ruleset as a whole, then checks again. The rulesets never block Cut release, Prune one branch, Strip PR attribution or deploys: deletion is restricted only on dev, stage and main, which both branch-deleting workflows already refuse by name, tag creation is not restricted, and a pull request merges from the web once all eight checks are green.

### Token and secrets

These are the only manual steps. The owner adds them in the repository settings, under Environments, when the maintainers ask for them:

| Where | Name | Kind | What it needs |
| --- | --- | --- | --- |
| Environment `repo-settings` (create it) | `REPO_SETTINGS_TOKEN` | secret | A fine-grained personal access token of a repository administrator, limited to this repository, with an expiry. Permissions: Metadata read; Administration read and write; Actions read (GET environments and their deployment branch policies); Environments read; Contents read (the read-only dependency graph probe); Secrets read and write (only to remove the repository Cloudflare secret). |
| Environments `dev`, `stage` and `production` | `CLOUDFLARE_API_TOKEN` | secret | The Cloudflare token described under Deployment. |
| Environments `dev`, `stage` and `production` | `CLOUDFLARE_ACCOUNT_ID` | variable, optional | The account ID; without it the account comes from the zone lookup. |

Administration write is broad, so keep the token out of files and logs and let it expire. What GitHub's published permission data confirms: Administration write covers the PUT, POST and DELETE calls for rulesets, environments and their deployment branch policies, and the code scanning default setup; Actions read covers the GETs of environments and their deployment branch policies; GET rulesets needs only Metadata; Environments read covers listing environment secrets and variables; deleting a repository secret needs Secrets write (listing needs Secrets read); `dependency-graph/sbom` needs Contents read. Only the meaning of its 404 while the graph is off stays unconfirmed. The script only reads the dependency graph state and never turns it on.

### First apply and removing the repository secret

1. Add `REPO_SETTINGS_TOKEN` to the `repo-settings` environment. The first run creates the other environment rules.
2. Open a pull request into dev and wait until the eight checks have reported on it. A required check that has never run blocks every merge.
3. Run the workflow on main in check mode and read the differences, then run it in apply mode, then run check again and confirm that a new pull request shows all eight required checks.
4. Add `CLOUDFLARE_API_TOKEN` to `dev`, `stage` and `production`, deploy once to confirm they work, then run apply with remove_repository_secrets ticked. The script lists the environment secrets first and refuses to delete the repository secret, before changing anything, unless all three hold their own.

Apply writes the branch ruleset only after it has read the code scanning default setup back and found it equal to `default_setup_state`. Otherwise it exits with an error and leaves the branch ruleset untouched, so a required `codeql` check can never be locked in while its prerequisite is unmet. The dependency graph is only reported as an action needed line: the script never changes it, it is not drift, it does not fail check or apply, and it does not gate the ruleset. The release tag ruleset and the environments are applied before that gate.

Dependency review is not yet a required check. It is added in a follow-up once the repository dependency graph is on (today GET dependency-graph/sbom returns 404).

Rollback: the rulesets can be switched to disabled under Settings → Rules, or by running a pull request that sets `"enforcement": "disabled"` in the ruleset file and applying it. The repository secret, once removed, is restored by adding it again under Settings → Secrets and variables → Actions.
