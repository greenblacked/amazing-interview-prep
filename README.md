# Amazing Interview Prep

A two-hour mock interview studio for engineering management, coding, SQL, system design, low-level design, and AI coding. Choose Junior, Mid-level, or Senior. Each prompt includes space for an answer, an interviewer rubric and a 0 to 2 scorecard. The timer and notes live in the current browser profile. Clearing site data removes them.

The five technical formats follow the [Tech OA & Interview Questions collection](https://github.com/perixtar/Tech-OA-Interview-Questions). Scenarios and rubrics are written for this studio. New sessions start with four spoken questions and four follow-ups (40 minutes), then four practical cases (80 minutes). The five technical tracks draw their topics from the linked upstream collection. Engineering management questions are original. Engineering Management adds people, delivery, and organizational decisions.

## How a session prepares you

Practice runs as a loop of brief, attempt, score and debrief. Before you start, a prep sheet for your track and level shows what interviewers listen for, the shape of a good answer, common misses and the bar for the level, plus your recent results at that level. During the session:

- Every prompt, spoken and practical, has a model answer written for the chosen level, and the studio asks you to try first. Revealing it without notes is allowed but flagged in the debrief.
- A System, Light or Dark switch in the header sets the color theme. The choice is stored in this browser under `interview:theme`.
- Each prompt has a 0 to 2 scorecard (Missed, Partly, Clearly) against criteria for the track (a score can be cleared). Every prompt shows a suggested time and a bar for the time used, which changes when you pass it.
- The two-hour clock keeps running when you switch tabs or leave the session. Leave session shows whether the clock keeps running, is paused or untimed. Use Pause clock for a break and Resume clock to continue from the time left, even after a reload in browsers that can save sessions. Choose Untimed before you begin to practice with no deadline, and the clock counts the time you practice instead.
- The studio warns at 30, 10, 5 and 1 minutes left, and the tab title shows the time left. When time runs out the notes become read-only and View debrief opens the debrief.
- The studio remembers the last track and level you chose, under the key `interview:last`.
- Where the browser cannot save, the save label says so, closing the tab asks first, and the session lives only in that tab and does not survive a reload. Download notes saves a Markdown file, or selects the text to copy where downloads are blocked. Saving works without the Web Locks API, but a second tab only guards edits where that API exists.
- A pace check on the clock tells you when you are behind the plan, and a line under it names the question the plan expects you to be on.
- The finish view gives a debrief with a work-on-next list, your notes for each prompt, and copy-as-Markdown and print options.
- Past attempts: a summary of the latest 30 finished sessions for each track and level is stored in this browser under the key `interview:history`. The full notes, scores and self-review of the latest 10 are kept under `interview:attempt:<id>`, one key per attempt. From the prep sheet you can open the list: View, copy and print are available for the latest 10, older attempts keep only their summary, and any attempt can be deleted. Deleting an attempt also removes it from your recent results.
- Clearing site data removes everything the studio stores, including your notes.

## Run locally

Use Node 24 and npm.

```sh
npm ci
npm run check
npm run dev
```

Open the local URL printed by Wrangler. Only the static files under `public/` are served. The app has no runtime package dependencies, backend, analytics, or AI API billing.

Browser tests: `tests/browser` runs in CI against the static files with pinned Playwright browsers, and screenshots are attached to each run. To run them locally (optional):

```sh
python -m pip install --require-hashes -r .github/requirements/browser.txt
python -m playwright install chromium webkit
python -m pytest tests/browser
```

## Deployment

One Worker named `amazing-interview-prep` hosts production and two named Worker Previews, `dev` and `stage`. The production hostname is **interview.szolotov.com**. The zone must be active and the three hostnames below must be available for Worker custom domains.

Credentials live per GitHub environment (`dev`, `stage` and `production`): the secret `CLOUDFLARE_API_TOKEN` in each, and the optional variable `CLOUDFLARE_ACCOUNT_ID` (without it the account comes from the zone). Create the token from Cloudflare's Edit Cloudflare Workers template, limited to your account and the szolotov.com zone. It needs Workers Scripts Edit, Zone Read, DNS Edit and Workers Routes Edit. Give it an expiry.

A repository-level `CLOUDFLARE_API_TOKEN` still works while the move is under way. The Repository settings workflow removes it once every environment has its own.

The `dev` environment only accepts the `dev` branch, `stage` only the `stage` branch, and `production` only `v*` tags. Residual risk: a dev or stage deploy runs that branch's code with a token that can also deploy production, so write access to `dev` is production access.

The bootstrap and its schedule are gone now that v1.0.0 exists. Each preview must serve its expected Git SHA and homepage on its named workers.dev URL, and the custom domains stay configured for browser access.

| Environment | Source | Hostname |
| --- | --- | --- |
| Development | dev | dev.interview.szolotov.com |
| Staging | stage | stage.interview.szolotov.com |
| Production | vMAJOR.MINOR.PATCH tags on the current stage-to-main merge commit | interview.szolotov.com |

## Changes and releases

Open feature PRs against dev. Promote dev to stage, then stage to main. CI runs four checks, `validate`, `promotion`, `lint` and `browser`, plus Security (`gitleaks`, `zizmor`, `codeql` and `dependency-review`), weekly scans and Dependabot. Validation runs session tests and a Wrangler dry run. Promotion PRs wait for the source branch's Deploy, then verify that the preview serves the exact PR head SHA, the homepage, the CSP and the asset types. A newer PR revision cancels its older run; branch pushes are never cancelled. Use Actions → CI → Run workflow to recheck a branch manually. Deployment jobs rerun validation on the exact revision before using credentials.

Tagged production deploys record the active version first, verify the workers.dev hostname, and roll back automatically on failure. A cancelled or failed production deploy opens a "Production deploy failed" issue. The custom domain check only warns.

The Strip PR attribution workflow removes tool footers and every Co-authored-by line from pull request bodies, and fails a PR into dev, stage or main whose commits carry a Co-authored-by trailer ("No co-author trailers in commits" is a required check); run it by hand with a PR number to clean one that is already open or merged.

After promoting stage to main, run **Actions → Cut release → Run workflow** on main. Leave version empty to release the next minor version after the highest vX.Y.Z tag, or enter an exact vX.Y.Z greater than every existing tag. The workflow runs the same checks as the tagged deploy: main must be the merge commit of a stage-to-main pull request with the same tree. It then creates the annotated tag on main and starts Deploy on that tag, and its run summary links the Deploy run. The tagged deploy verifies the live Worker before publishing the GitHub release. To remove branches that main already contains, list them in delete_branches, separated by spaces. A branch is deleted only when it has no commits missing from main and no open pull request uses it. main, stage and dev are never deleted. Untick release_tag to clean up branches without releasing, and tick dry_run to see the plan without changing anything. Do not run cleanup while someone is pushing to the listed branches.

An unmerged stale branch is removed by running **Actions → Prune one branch → Run workflow** on main with the branch name and its expected tip SHA. Leave dry_run ticked first to see the plan, then untick it to delete. The workflow refuses main, stage, dev, protected branches, branches with an open pull request and any branch whose tip differs from the given SHA.

Rollback is automatic when a tagged deploy fails. To ship a fix, revert the faulty change through dev, stage and main and cut a patch release with Cut release, entering the next patch version (vX.Y.Z+1) as version. If a run was cancelled mid-deploy, the issue links it, so re-run that Deploy run. First check which revision is live with the `revision.txt` command below: if it is not the revision you expect, the cancelled run did not finish and the re-run is needed.

```sh
curl -fsS https://interview.szolotov.com/revision.txt
curl -fsS https://interview.szolotov.com/ | head
```

If activation fails, inspect the failed job for the environment and revision. A zone lookup error means the token cannot see the active zone. A domain binding error may indicate a conflicting DNS record. A smoke failure means the expected revision or homepage did not reach the public hostname within the retry window. Check DNS and certificate status before rerunning Deploy.

## Repository settings

`.github/settings` holds the branch ruleset (dev, stage and main need a pull request, merge commits only, resolved threads and the required checks `validate`, `promotion`, `lint`, `browser`, `gitleaks`, `zizmor`, `codeql`, `dependency-review` and "No co-author trailers in commits", with no deletion or force-push), the release-tag ruleset, the environment rules and the code scanning setup.

The Repository settings workflow (Actions, run on main) checks or applies them with a fine-grained token stored as `REPO_SETTINGS_TOKEN` in the `repo-settings` environment. Scope the token to this repository only, with Administration, Environments and Secrets read and write, Variables and Metadata read, and an expiry.

The rulesets never block Cut release, Prune one branch, Strip PR attribution or deploys.
