# Contributing to Amazing Interview Prep

## Report a problem

Search existing issues first. For a session bug, include the track, level, browser, steps to reproduce, and what you expected to happen. For a question correction, include the question title and a counterexample that shows why the prompt or rubric needs to change. Use fictional answers in screenshots and examples.

## Contribute an interview question

The question bank lives in `public/bank.mjs`. For discussion rounds, write an opening question, a follow-up that challenges the answer, and criteria an interviewer can observe. For practical cases, provide enough constraints for a candidate to attempt the exercise in 20 minutes. Use original wording and cite any public inspiration in the PR. Keep confidential interview material out of submissions. Prep sheets and scoring criteria live in `public/prep.mjs`, and the tests in `test/prep.test.mjs` check that every track and level is covered. Level-specific openings and model answers live in `public/content/<track>.mjs`, keyed by the slug of the bank row title (or the practice-case id) and by `oral-<slug>` for discussion rounds. Every entry needs all three levels, and `test/content.test.mjs` checks the shape and coverage.

## Submit and verify a change

Branch from `dev` and open your pull request against `dev`. Use Node.js 24 and run:

```sh
npm ci
npm run check
npm run dev
```

For UI changes, try a session in a narrow viewport, navigate with the keyboard, write a sample note, resume it after a reload, check the light and dark color schemes, score a prompt, and copy the debrief. Also pause and resume the clock and reload, start an untimed session, view, print and delete a past attempt, and replace an unfinished session. Watch the 30, 10, 5 and 1 minute warnings and the time-up screen (or rely on the browser tests), download your notes, check the Leave session hint while the clock is running, paused and untimed, and check forced colors. CI also runs lint, browser and security checks; their names (`validate`, `promotion`, `lint`, `browser`, `gitleaks`, `zizmor`, `codeql` and `dependency-review`, plus "No co-author trailers in commits") are required on dev, stage and main. In the PR, describe the change and what you verified. Maintainers promote reviewed changes through staging. Deployment details are in the [README](README.md#changes-and-releases).
