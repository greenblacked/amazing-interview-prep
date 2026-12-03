# Amazing Interview Prep

A two-hour mock interview studio for engineering management, coding, SQL, system design, low-level design, and AI coding. Choose Junior, Mid-level, or Senior. Each prompt includes space for an answer and an interviewer rubric. The timer and notes live in the current browser profile. Clearing site data removes them.

The five technical formats follow the [Tech OA & Interview Questions collection](https://github.com/perixtar/Tech-OA-Interview-Questions). Scenarios and rubrics are written for this studio. New sessions start with four spoken questions and four follow-ups (40 minutes), then four practical cases (80 minutes). The five technical tracks draw their topics from the linked upstream collection. Engineering management questions are original. Engineering Management adds people, delivery, and organizational decisions.

## Run locally

Use Node 24 and npm.

```sh
npm ci
npm run check
npm run dev
```

Open the local URL printed by Wrangler. Only the static files under `public/` are served. The app has no runtime package dependencies, backend, analytics, or AI API billing.

## Environments and hostnames

One Worker, `amazing-interview-prep`, hosts production and two named Worker Previews, `dev` and `stage`.

| Environment | Deploys from | Checked hostname |
| --- | --- | --- |
| Development | push to dev | dev-amazing-interview-prep.zolotov.workers.dev |
| Staging | push to stage | stage-amazing-interview-prep.zolotov.workers.dev |
| Production | vMAJOR.MINOR.PATCH tag on the current stage-to-main merge commit | amazing-interview-prep.zolotov.workers.dev and interview.szolotov.com |

Only production has a custom domain in `wrangler.json`. With previews enabled on it, the previews may also answer at dev.interview.szolotov.com and stage.interview.szolotov.com, but CI does not check those hosts or their certificates.

## Deployment credentials

Each GitHub environment (dev, stage, production) holds the secret `CLOUDFLARE_API_TOKEN` and the variable `CLOUDFLARE_ACCOUNT_ID`. There is no repository-level Cloudflare secret. Set them for every environment, for example for production:

```sh
gh secret set CLOUDFLARE_API_TOKEN --env production
gh variable set CLOUDFLARE_ACCOUNT_ID --env production --body <account id>
```

The account ID is the 32-character hexadecimal ID shown in the Cloudflare dashboard. Use a Workers deployment token scoped to your Cloudflare account and the szolotov.com zone. It needs product-level Workers Admin to deploy the Worker and its previews, Workers Routes Write for domain binding, and Zone Read for account discovery.

The environment deployment rules allow dev only from the branch dev, stage only from the branch stage, and production only from `v*` tags. A deploy without the secret fails with an error that names the environment.

Give every environment its own token, never one shared token. Be aware of what the split does and does not bound. The dev and stage previews are versions of the same Worker as production, and Workers permissions apply to the whole Cloudflare account. A deploy from dev or stage runs the code of that branch with that environment's token, so anything merged to dev can in principle deploy or roll back the production Worker and skip the release tag and the release check. The environment rules only decide which token a branch can read. To remove that path, serve the previews from a separate Worker, ideally in a separate Cloudflare account, so the dev and stage tokens cannot touch the production script. Until then, treat write access to dev as production access. The dependency install and the tests run in a job without credentials, and the deploy job installs with `--ignore-scripts`, but that does not close the gap.

## Repository settings

The settings live in `.github/settings/` and are applied by `scripts/repo-settings.sh`:

- The ruleset "Protected branches" covers dev, stage, and main. It requires a pull request, allows merge commits only, requires resolved review threads, requires the checks validate, promotion, lint, browser, gitleaks, zizmor, codeql, and dependency-review, blocks force-pushes and deletion, and has no bypass.
- The ruleset "Release tags" blocks updates and deletion of `v*` tags. Creation stays open because the Release workflow creates tags with the workflow token, which cannot be a bypass actor. A tag is deployed with the workflow files at the tagged commit, so the real bound on a stray tag is write access to the repository, not the release check. Adding a required reviewer to the production environment makes every production deploy wait for one approval; `scripts/repo-settings.sh --apply` keeps the reviewers, wait timer and self-review setting of an environment as they are and manages only its deployment rules.
- The environments dev, stage, and production carry the deployment rules above.
- Code scanning default setup is off. The Security workflow runs CodeQL instead.

Run the script with a gh login that has admin rights on the repository. `--check` reports drift and missing environment secrets or variables, `--apply` writes the environments, rulesets, and code scanning setup and then runs the check. It never writes secrets or variables. Exit code 0 means in sync, 1 means drift or a missing secret or variable, 2 means a usage error.

```sh
scripts/repo-settings.sh --check
scripts/repo-settings.sh --apply
```

## Changes and releases

Open feature PRs against dev. Promote dev to stage, then stage to main. PR validation runs session tests, the browser tests, and a Wrangler dry run. Promotion PRs wait for the Deploy run of the source branch, then verify that the source preview serves the exact PR head SHA and homepage. A newer PR revision cancels its older validation run. Use Actions → CI → Run workflow to recheck a branch manually. Deployment jobs rerun validation on the exact revision before using credentials.

After merging stage to main, release the tested commit from main:

```sh
gh workflow run release.yml --ref main -f version=v1.0.1
```

The Release workflow checks that main is the promoted stage revision, creates the annotated tag, and starts Deploy on it. Pushing a tag by hand still deploys. Deploy can be re-run on the latest release tag, the one on the current main head, with Actions → Deploy → Run workflow. An older tag is refused by the release check; to return to an older version use the manual rollback below. The first-deployment bootstrap and its two-hourly schedule were removed after v1.0.0.

## Verification and rollback

Every production deploy records the active version first. It then checks `revision.txt`, the page title, the content types of `/app.mjs` and `/styles.css`, and the CSP header on the workers.dev hostname. The custom domain check only warns. Each production verification waits at most about 10 minutes, and all production releases share one deploy lane, so two tags never deploy at once. On failure the deploy rolls back to the recorded version, verifies the old revision again, fails the run, and opens or updates the issue "Production deploy failed". A cancelled run tries to restore the recorded version too, but only on a best-effort basis, because the runner gives the script a few seconds at most. The same issue is opened after a cancellation, so treat it as a prompt to check the active version by hand with the commands below.

To roll back by hand, list the versions and roll back with local credentials, or use the Deployments page of the Worker in Cloudflare:

```sh
npx wrangler deployments list
npx wrangler rollback <version-id> --message 'reason'
```

Then keep checking the public hostnames, revert the faulty change through dev, stage, and main, and release a patch version.

```sh
curl -fsS https://amazing-interview-prep.zolotov.workers.dev/revision.txt
curl -fsS https://interview.szolotov.com/revision.txt
curl -fsS https://interview.szolotov.com/ | head
```

## Troubleshooting

- A "Missing deploy credentials" error means the environment has no `CLOUDFLARE_API_TOKEN` secret. Set it with `gh secret set` as shown above, and set `CLOUDFLARE_ACCOUNT_ID` as a variable.
- A zone lookup error means the token cannot see the active zone.
- A domain binding error may indicate a conflicting DNS record on the custom domain.
- A smoke failure means the expected revision, page, or headers did not reach the hostname within the retry window. Check DNS and certificate status before re-running Deploy.
- A production failure opens or updates the issue "Production deploy failed" and rolls back to the previous version. Read the failed job for the version that was restored. A cancellation opens the same issue, and the rollback then is best effort: check the active version by hand with `npx wrangler deployments list`, and roll back if it is not the one you expect.
- `scripts/repo-settings.sh --check` lists settings that drifted from `.github/settings/`.
