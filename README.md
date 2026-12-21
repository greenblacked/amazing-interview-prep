# Amazing Interview Prep

A two-hour mock interview studio for engineering management, coding, SQL, system design, low-level design, and AI coding. Choose Junior, Mid-level, or Senior. Each prompt includes space for an answer, an interviewer rubric and a 0 to 2 scorecard. The timer and notes live in the current browser profile. Clearing site data removes them.

The five technical formats follow the [Tech OA & Interview Questions collection](https://github.com/perixtar/Tech-OA-Interview-Questions). Scenarios and rubrics are written for this studio. New sessions start with four spoken questions and four follow-ups (40 minutes), then four practical cases (80 minutes). The five technical tracks draw their topics from the linked upstream collection. Engineering management questions are original. Engineering Management adds people, delivery, and organizational decisions.

## How a session prepares you

Practice runs as a loop of brief, attempt, score and debrief. Before you start, a prep sheet for your track and level shows what interviewers listen for, the shape of a good answer, common misses and the bar for the level, plus your recent results at that level. During the session:

- Every prompt, spoken and practical, has a model answer written for the chosen level, and the studio asks you to try first. Revealing it without notes is allowed but flagged in the debrief.
- A System, Light or Dark switch in the header sets the color theme. The choice is stored in this browser under `interview:theme`.
- Each prompt has a 0 to 2 scorecard (Missed, Partly, Clearly) against criteria for the track (a score can be cleared). Every prompt shows a suggested time and a bar for the time used, which changes when you pass it.
- The two-hour clock keeps running if you switch tabs or open the overview. Use Pause clock for a break and Resume clock to continue from the time left, even after a reload in browsers that can save sessions. Where saving is unavailable, the session lives only in that tab and does not survive a reload. Choose Untimed before you begin to practice with no deadline, and the clock counts the time you practice instead.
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

## First deployment

One Worker named `amazing-interview-prep` hosts production and two named Worker Previews, `dev` and `stage`. The production hostname is **interview.szolotov.com**. With the source on GitHub and the main, stage, and dev branches present, add **CLOUDFLARE_API_TOKEN** under repository Settings → Secrets and variables → Actions → Repository secrets. Use a Workers deployment token scoped to your Cloudflare account and the szolotov.com zone. It needs product-level Workers Admin to deploy the Worker and its previews, Workers Routes Write for domain binding, and Zone Read for account discovery. Optionally set CLOUDFLARE_ACCOUNT_ID if using a token without zone listing. The zone must be active and the three hostnames below must be available for Worker custom domains.

After credentials are added, the scheduled Deploy workflow on main attempts first deployment every two hours at minute 23 UTC. GitHub controls the actual start time. For immediate execution, run **Actions → Deploy → Run workflow** on main. Bootstrap deploys the selected main revision to production. Once Wrangler succeeds, CI creates the dev preview, followed by stage. Each preview must serve its expected Git SHA and homepage on its named workers.dev URL. The custom domains remain configured for browser access. Branch pushes defer deployment until bootstrap publishes v1.0.0. A successful bootstrap publishes the v1.0.0 GitHub release and tag. Subsequent scheduled checks exit after finding the initial release.

| Environment | Source | Hostname |
| --- | --- | --- |
| Development | dev | dev.interview.szolotov.com |
| Staging | stage | stage.interview.szolotov.com |
| Production | initial main bootstrap, then vMAJOR.MINOR.PATCH tags on the current stage-to-main merge commit | interview.szolotov.com |

## Changes and releases

Open feature PRs against dev. Promote dev to stage, then stage to main. PR validation runs session tests and a Wrangler dry run. After bootstrap, promotion PRs also verify that the source preview serves the exact PR head SHA and homepage. A newer PR revision cancels its older validation run. Use Actions → CI → Run workflow to recheck a branch manually. Tagged releases smoke-test the production workers.dev hostname. Deployment jobs rerun validation on the exact revision before using credentials. GitHub branch protection is an external repository setting. Set the CI validate check as required if branch rules are available for the repository.

The Strip PR attribution workflow removes tool footers and every Co-authored-by line from pull request bodies, and fails a PR into dev, stage or main whose commits carry a Co-authored-by trailer (make "No co-author trailers in commits" a required check in branch rules to block the merge); run it by hand with a PR number to clean one that is already open or merged.

After promoting stage to main, run **Actions → Cut release → Run workflow** on main. Leave version empty to release the next minor version after the highest vX.Y.Z tag, or enter an exact vX.Y.Z greater than every existing tag. The workflow runs the same checks as the tagged deploy: main must be the merge commit of a stage-to-main pull request with the same tree. It then creates the annotated tag on main and starts Deploy on that tag, and its run summary links the Deploy run. The tagged deploy verifies the live Worker before publishing the GitHub release. To remove branches that main already contains, list them in delete_branches, separated by spaces. A branch is deleted only when it has no commits missing from main and no open pull request uses it. main, stage and dev are never deleted. Untick release_tag to clean up branches without releasing, and tick dry_run to see the plan without changing anything. Do not run cleanup while someone is pushing to the listed branches.

An unmerged stale branch is removed by running **Actions → Prune one branch → Run workflow** on main with the branch name and its expected tip SHA. Leave dry_run ticked first to see the plan, then untick it to delete. The workflow refuses main, stage, dev, protected branches, branches with an open pull request and any branch whose tip differs from the given SHA.

To restore service, use the production Worker's Deployments page in Cloudflare to roll back to the previous healthy version. Verify its revision and homepage, then revert the faulty change through dev, stage, and main and cut a new patch release with Cut release, entering the next patch version (vX.Y.Z+1) as version. The bootstrap scheduler idles after v1.0.0 is recorded.

```sh
curl -fsS https://interview.szolotov.com/revision.txt
curl -fsS https://interview.szolotov.com/ | head
```

If activation fails, inspect the failed job for the environment and revision. A zone lookup error means the token cannot see the active zone. A domain binding error may indicate a conflicting DNS record. A smoke failure means the expected revision or homepage did not reach the public hostname within the retry window. Check DNS and certificate status before rerunning Deploy.
