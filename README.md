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

Browser tests: `tests/browser` runs in CI against the static files in Chromium and WebKit, with pinned Playwright browsers, and screenshots are attached to each run. To run them locally (optional):

```sh
python -m pip install --require-hashes --only-binary :all: -r .github/requirements/browser.txt
python -m playwright install chromium webkit
BROWSERS='chromium webkit' python -m pytest -p no:cacheprovider tests/browser
```

## Deployment

One Worker named `amazing-interview-prep` hosts production and two named Worker Previews, `dev` and `stage`. The production hostname is **interview.szolotov.com**. The zone must be active and the three hostnames below must be available for Worker custom domains.

Add **CLOUDFLARE_API_TOKEN** as a secret in each GitHub environment (`dev`, `stage` and `production`) under Settings → Environments, and optionally the variable `CLOUDFLARE_ACCOUNT_ID` (without it the account comes from the zone lookup). Use a Workers deployment token scoped to your Cloudflare account and the szolotov.com zone. It needs product-level Workers Admin to deploy the Worker and its previews, Workers Routes Write for domain binding, and Zone Read for account discovery. A repository-level `CLOUDFLARE_API_TOKEN` secret still works while the environments get their own, and an environment secret takes precedence over it. A deploy fails with a clear message when neither exists.

Pushes to `dev` and `stage` deploy those previews, and a `vMAJOR.MINOR.PATCH` tag deploys production. There is no scheduled or main-branch deployment: the first release already exists. Each preview must serve its expected Git SHA and homepage on its named workers.dev URL, and the custom domains remain configured for browser access.

| Environment | Source | Hostname |
| --- | --- | --- |
| Development | dev | dev.interview.szolotov.com |
| Staging | stage | stage.interview.szolotov.com |
| Production | vMAJOR.MINOR.PATCH tags on the current stage-to-main merge commit | interview.szolotov.com |

## Changes and releases

Open feature PRs against dev. Promote dev to stage, then stage to main. CI runs four checks. `validate` runs the session tests and a Wrangler dry run, then repeats the dry run after an install without package install scripts, the mode the deploy job uses. `promotion` passes at once for a PR into dev. For a PR into stage or main it waits for the source branch's Deploy run to succeed, which can take about 20 minutes, then verifies that the preview serves the exact PR head SHA, the homepage, the Content-Security-Policy header and the JavaScript and CSS content types. `lint` runs actionlint and shellcheck. `browser` runs the browser tests in Chromium and WebKit and uploads their screenshots for seven days. A newer PR revision cancels its older run, and branch pushes are never cancelled. Use Actions → CI → Run workflow to recheck a branch manually. Deployment first reruns validation on the exact revision in a job without credentials, and only then starts the job that holds them. GitHub branch protection is an external repository setting. Set the CI `validate`, `promotion` and `lint` checks as required if branch rules are available for the repository.

Tagged production deploys record the active Worker version first, verify the workers.dev hostname with bounded retries, and roll back to the recorded version automatically if the deploy or that check fails. The custom domain check only warns. A failed, cancelled or rolled-back tagged deploy opens or updates a "Production deploy failed" issue that links the run.

The Strip PR attribution workflow removes tool footers and every Co-authored-by line from pull request bodies, and fails a PR into dev, stage or main whose commits carry a Co-authored-by trailer (make "No co-author trailers in commits" a required check in branch rules to block the merge); run it by hand with a PR number to clean one that is already open or merged.

After promoting stage to main, run **Actions → Cut release → Run workflow** on main. Leave version empty to release the next minor version after the highest vX.Y.Z tag, or enter an exact vX.Y.Z greater than every existing tag. The workflow runs the same checks as the tagged deploy: main must be the merge commit of a stage-to-main pull request with the same tree. It then creates the annotated tag on main and starts Deploy on that tag, and its run summary links the Deploy run. The tagged deploy verifies the live Worker before publishing the GitHub release. To remove branches that main already contains, list them in delete_branches, separated by spaces. A branch is deleted only when it has no commits missing from main and no open pull request uses it. main, stage and dev are never deleted. Untick release_tag to clean up branches without releasing, and tick dry_run to see the plan without changing anything. Do not run cleanup while someone is pushing to the listed branches.

An unmerged stale branch is removed by running **Actions → Prune one branch → Run workflow** on main with the branch name and its expected tip SHA. Leave dry_run ticked first to see the plan, then untick it to delete. The workflow refuses main, stage, dev, protected branches, branches with an open pull request and any branch whose tip differs from the given SHA.

Rollback is automatic when a tagged deploy fails its check. To ship a fix, revert the faulty change through dev, stage and main and cut a patch release with Cut release, entering the next patch version (vX.Y.Z+1) as version. A cancelled run can only attempt the rollback on a best-effort basis, so after one, check which revision is live with the `revision.txt` command below. If it is not the revision you expect, roll back to the previous healthy version on the production Worker's Deployments page in Cloudflare, or re-run the Deploy run that the issue links.

```sh
curl -fsS https://interview.szolotov.com/revision.txt
curl -fsS https://interview.szolotov.com/ | head
```

If activation fails, inspect the failed job for the environment and revision. A zone lookup error means the token cannot see the active zone. A domain binding error may indicate a conflicting DNS record. A smoke failure means the expected revision or homepage did not reach the public hostname within the retry window. Check DNS and certificate status before rerunning Deploy.
