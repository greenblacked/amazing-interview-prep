// Level-specific openings and model answers for Engineering management.
export default {
  complete: true,
  practical: {
    "the-release-nobody-owns": {
      opening: {
        Junior: "Your team’s mobile app update ships on Friday. The backend team assumes your team can roll it back, and your team assumes the backend team can. You have authority over your own team’s release steps only. Open the conversation with the backend lead to settle who rolls back what.",
        "Mid-level": "A mobile launch has a fixed marketing date. Two teams each believe the other owns rollback. Plan the conversation and the launch decision.",
        Senior: "A mobile launch spans three product teams and a platform team, with a fixed marketing date eleven days away and a paid campaign that reaches two million users on day one. Two teams each believe the other owns rollback, and app-store review can take 24 hours. Decide who owns the launch call and what you tell the executive sponsor.",
      },
      answer: {
        Junior: [
          "Situation: I lead a four-person app team, our update ships Friday, and the backend lead and I each assumed the other could roll back. I can only decide for my own team, so I asked for fifteen minutes and opened with a question: “Who flips the feature flag if crash reports spike, and who ships a store rollback?” I also asked what evidence they would want before they flip anything.",
          "Decision and action: we agreed my team owns the client flag and the store rollback, and the backend lead owns the server-side switch. I wrote that into the launch checklist and offered a ten-minute rehearsal on Wednesday, since I can schedule my own team’s time. Outcome: in staging the flag took six minutes to flip, slower than either of us assumed. Reflection: I would ask earlier, and I would ask my manager to confirm the cross-team part I cannot decide.",
        ],
        "Mid-level": [
          "Situation: a fixed marketing date, and two teams each pointing at the other for rollback. Decision: I treated this as a two-week plan, not a launch-day argument. In the first meeting I named one owner for the go or no-go call, my engineering lead, and one rollback owner per surface: the app team for the client flag and store rollback, the platform team for the server switch. I asked each owner what signal would make them roll back.",
          "Action: we picked a crash-free-session floor and an error-rate threshold, wrote both on the launch page, and rehearsed a rollback in staging in week one and again with production flags in week two. Outcome: the rehearsal exposed a missing runbook step, which we fixed before the date. Reflection: I would hold the first rehearsal even earlier because it found the problem fastest, and I would review the thresholds with product after launch.",
        ],
        Senior: [
          "Situation: three product teams, one platform team, a campaign reaching two million users on day one, and a store review that can take 24 hours, so a bad client build cannot be pulled quickly. Decision: I asked the sponsor to name one launch commander with authority to delay or roll back without a meeting, and I split ownership by layer: server flags roll back in minutes, while client fixes need a hotfix build already submitted for review.",
          "Escalation thresholds: roll back if the crash-free rate drops below 99.5 percent, the error rate stays above one percent for ten minutes, or checkout failures exceed 0.5 percent. Any threshold goes to the launch commander, and a dispute reaches me and then the sponsor within thirty minutes. The campaign’s deep link and entry point sit behind the server-side flag, so campaign traffic reaches only the exposed cohort: 1, 10 and 50 percent of the two million users over three days. We rehearse twice. At thirty days I review rollback time, incidents and flag cleanup. Reflection: ownership should be fixed before the date is announced.",
        ],
      },
    },
    "feedback-after-an-outage": {
      opening: {
        Junior: "A teammate on your team of four skipped the canary check during last week’s incident and has since asked others to deploy for them. You have no authority over their performance review. Open a private one-to-one conversation with them.",
        "Mid-level": "A capable engineer skipped a rollout step during an incident. They now avoid deployments. Open a private feedback conversation.",
        Senior: "An on-call engineer on one of your three teams skipped a canary check during a forty-minute incident. Since then two of their teammates have also started avoiding Friday deploys, and the incident review named no one. Open the private conversation, and decide what changes at team level.",
      },
      answer: {
        Junior: [
          "Situation: a teammate skipped the canary check and now hands deploys to others. I have no say over their review, so I asked for a private ten minutes and began with what I saw, not what I assumed: “In the incident you pushed without the canary, and since then you have asked others to deploy. I’d like to understand what happened.” Then I stopped talking and asked what made that step hard.",
          "They said the canary dashboard took four minutes to load while the pager was going off. Decision: I did not judge intent. I offered to pair on their next deploy and agreed to raise the slow dashboard with my lead, which is the part within my authority. Outcome: they deployed with me that Thursday. Reflection: I should have asked sooner, and I will check in again after their next two deploys.",
        ],
        "Mid-level": [
          "Situation: a capable engineer skipped a rollout step during an incident and now avoids deploying. Decision: this is a private conversation about behavior and its cause, not a verdict on the person. I opened with the facts: “During the incident the canary step was skipped, and since then you have not deployed. I’m not here to assign blame. What made that step hard at the time?” I listened for process causes before I talked about expectations.",
          "Action: over two weeks I paired them with a senior engineer on one low-risk rollout and then a normal one, and I fixed the cause we found, a canary check that was too slow under pressure, with a one-command version. Outcome: they led the second rollout alone in week two. I also said plainly that the step is required and why. Reflection: I would write the expectation and the support plan together and review both at the end of the two weeks.",
        ],
        Senior: [
          "Situation: one skipped canary check in a forty-minute incident, and now two more engineers avoid Friday deploys, so the effect has spread across three teams. Decision: I held the private conversation first and separated what happened from what it meant. The step was skipped, and I asked what in the system made it easy to skip. I did not ask for an apology, because the aim was to restore their confidence in the process.",
          "Action: the cause was a checklist that lived in a wiki, so I asked the platform team to enforce the canary in the pipeline within thirty days, and I told all three leads that anyone may call a pause during an incident. Escalation: a second skipped step within a quarter triggers a tooling review with the director. Thirty-day review: deploys per engineer per week back to prior levels and nobody avoiding rotations. Reflection: I should have read the incident review for system causes sooner.",
        ],
      },
    },
    "the-interrupt-queue": {
      opening: {
        Junior: "Your team of five answers support questions as they arrive, and each engineer loses about one afternoon a week. Your product partner wants the sprint scope unchanged. Propose one small change you can make within your own team.",
        "Mid-level": "Support interrupts consume two days per engineer each week. Product wants the same roadmap. Negotiate an operating change.",
        Senior: "Support interrupts consume two days per engineer each week across four teams of six, about 48 engineer-days a week, while product expects the same roadmap. Support leadership reports a growing backlog. Negotiate an operating change with both organizations, including what you will stop doing.",
      },
      answer: {
        Junior: [
          "Situation: five of us answer support questions as they arrive, and each of us loses about one afternoon a week. I cannot change the roadmap, but I can change how my team takes interruptions. Decision: I proposed that one engineer per day takes all support while the rest work uninterrupted, rotating daily, and I took the first rotation myself to show the cost.",
          "Action: I counted tickets for one week, which showed twenty-two requests and about eighteen engineer-hours. I told the product partner: “I’m not asking you to cut scope. I’m asking to see whether the rotation protects the sprint.” Outcome: after two weeks the rest of the team lost almost no focus time. Reflection: I should have counted before proposing, and I need to check that urgent customer issues are still answered within the hour.",
        ],
        "Mid-level": [
          "Situation: support interrupts cost each engineer two days a week, while product expects the same roadmap, so something has to give. Decision: I proposed a two-week experiment. First I measured the loss: two days out of five is 40 percent of capacity, so a roadmap sized for full capacity was already overcommitted. I asked product to reduce the next sprint by the measured amount rather than pretend the work would fit.",
          "Action: I created a daily rotating triage owner, a short intake form that separates urgent from routine, and a one-hour response target for urgent issues. Outcome signals: interrupt time per engineer below one day, urgent customer work still answered within the hour, and sprint completion. If any slips, I reopen the plan with product at the end of week two. Reflection: I would then ask support to remove the top three recurring ticket causes.",
        ],
        Senior: [
          "Situation: 48 engineer-days a week go to support across four teams, which is nearly ten full-time engineers, while the roadmap is sized as if none do. Decision: I took that number to product and support leadership together and proposed a dedicated rotation, two engineers per week drawn from the four teams who take every interrupt, with the roadmap reduced to the capacity we actually have.",
          "Escalation: if urgent tickets wait more than two hours or the backlog grows for two consecutive weeks, I escalate to both directors. We stop two low-value roadmap items to pay for the rotation, and support tags the top five recurring causes so engineering can remove them. Thirty-day review: interrupt time should fall from two days to under one per engineer, with ticket age and roadmap delivery both reported. Reflection: I should have raised the number a quarter earlier.",
        ],
      },
    },
    "promotion-evidence": {
      opening: {
        Junior: "A teammate asks you, their lead of three months, whether they are ready for promotion after finishing a migration. Two peers told you the design decisions were hard to follow. Prepare the first conversation.",
        "Mid-level": "An engineer wants promotion after leading a migration. Peers report that key decisions were hard to follow. Prepare the review conversation.",
        Senior: "An engineer on one of your four teams expects promotion after leading a six-month migration that cut infrastructure cost by about 30 percent. Peers on two other teams say key decisions were hard to follow, and the promotion committee meets in three weeks. Prepare the review conversation.",
      },
      answer: {
        Junior: [
          "Situation: a teammate asked whether they are ready for promotion after finishing the migration. I do not decide promotions alone, so I said so honestly. I opened with what I admired: “You finished the migration on schedule and the cutover went cleanly.” Then I shared the peer feedback as specific observations: two people said they could not follow why we chose the staged approach.",
          "Decision and action: I told them the promotion criteria include explaining decisions clearly, and that this is the gap. I agreed a next step within my authority: they write a one-page decision record for the next design, and I review it with them. Outcome: they drafted it within a week. Reflection: I will ask my manager how the committee reads written evidence, and I will not promise a date.",
        ],
        "Mid-level": [
          "Situation: the engineer led the migration well, but peers say the key decisions were hard to follow. Decision: I would not turn the review into a yes or no. I prepared three things from the level criteria: evidence of the technical scope delivered, evidence of communication, and the gap between them. In the conversation I gave examples, such as the rollout choice nobody could trace in the design document, and asked how they saw it.",
          "Action: over two weeks the engineer writes decision records for the two remaining migration choices, presents them at a team review, and asks two peers whether they can follow the reasoning. Outcome: I look for peers who can restate each decision without help. Reflection: I would write the next-level expectations down and agree the evidence we will both check, so the promotion answer rests on observable behavior and not on my impression.",
        ],
        Senior: [
          "Situation: a six-month migration that cut infrastructure cost by about 30 percent is strong evidence of scope, but peers on two other teams could not follow key decisions, and the committee meets in three weeks. Decision: I will not put the engineer forward on scope alone or hold them back on one theme. I gather evidence of the decision-making influence the level requires, including which teams relied on those decisions and whether they needed explanations.",
          "Action: I present the cost result first, then the peer evidence, and agree a three-week plan: decision records for the open design choices, a walkthrough for the two affected teams, and a short peer check. If the committee needs more time, I ask to move the date, not lower the standard. Thirty-day review: peer clarity, use of the decision records, and the timing decision. Reflection: I should calibrate against others at this level before promising anything.",
        ],
      },
    },
    "an-inherited-pager": {
      opening: {
        Junior: "Your team of four is asked to take over on-call for a small service. It has no runbook and three alerts that fired most nights last week. Decide what you will ask for before you say yes.",
        "Mid-level": "A departing team hands over a service with no runbook and three noisy alerts. Decide when your team can accept on-call ownership.",
        Senior: "Three teams are asked to absorb on-call for a payments service from a departing team. It has no runbook, alerts that page about 40 times a week, and a 99.9 percent availability commitment. Decide when ownership transfers and what you do if the conditions are not met.",
      },
      answer: {
        Junior: [
          "Situation: we were asked to take over a pager with no runbook and noisy alerts. I cannot refuse the work alone, but I can set conditions for my team. Decision: I asked the outgoing team for a written list of the three alerts and what to do for each, and I told my manager we would accept ownership once a runbook exists and the alerts are quiet enough to sleep through.",
          "Action: we shadowed the old on-call for one week, and I wrote down every page and its fix. I also asked for one named person on their side to stay reachable for two weeks. Outcome: two of the three alerts were safe to silence, and the third got a runbook entry. Reflection: I should have asked for the shadow week before the handover date was set.",
        ],
        "Mid-level": [
          "Situation: a departing team hands us a service with no runbook and three noisy alerts. Decision: we accept ownership when four conditions hold, not on a date. A runbook covers the top alerts, each alert is either actionable or removed, our team has shadowed the pager for two rotations, and a named owner on the departing team stays reachable during the transition.",
          "Action: over two weeks we classified each alert as page, ticket or delete, wrote runbook steps from real incidents, and ran one practice incident. Outcome signals: pages per week trending down, and any engineer able to resolve a test alert alone. If the conditions are unmet at the end of week two, I tell the departing team’s manager and set a new date instead of accepting the pager anyway. Reflection: I would record which alerts caused the most pages.",
        ],
        Senior: [
          "Situation: a payments service with no runbook, alerts that page about 40 times a week, which is almost six pages a day, and a 99.9 percent commitment that allows roughly 43 minutes of downtime a month. Decision: ownership transfers when exit criteria are met, not when the departing team leaves. The criteria are a runbook for the top alerts, fewer than ten pages a week, two shadowed rotations across the three teams, and one named owner.",
          "Escalation: if the criteria are unmet two weeks before the departure date, I escalate to both directors with the cost of the gap and ask the departing team to stay on as secondary on-call for thirty days. Action: the rotation is shared across all three teams. Thirty-day review: pages per week, time to acknowledge, any breach of the 43-minute budget, and whether engineers call the rotation sustainable. Reflection: the handover plan should have existed before the team was announced as departing.",
        ],
      },
    },
    "a-divided-design-review": {
      opening: {
        Junior: "Two engineers on your team disagree about whether to use one shared deployment script or keep two separate ones. The argument has delayed a release by two days. Help them reach a decision you are allowed to make.",
        "Mid-level": "Two senior engineers disagree on whether to standardize deployments. The discussion has stalled delivery for a week. Facilitate a decision.",
        Senior: "Two senior engineers from different teams disagree on standardizing deployments across six services. The argument has stalled delivery for a week, and each has support from their own team. Facilitate a decision, including who decides and when it is revisited.",
      },
      answer: {
        Junior: [
          "Situation: two teammates disagreed about one shared deploy script and the release slipped two days. I am their lead, so owning the call is my job. Decision: I met each of them separately for ten minutes and asked the same question: “What would you need to see to be comfortable with the other approach?” Then I put both answers on one page.",
          "Action: I set a time box of one day. Each engineer listed their constraints, and we found they both agreed the release should not wait. I made the call for this release: use the shared script for the one service we were shipping, and review it afterwards. Outcome: the release shipped the next day. Reflection: I should have stepped in after one day, not two, and I will tell my manager about the broader question.",
        ],
        "Mid-level": [
          "Situation: two senior engineers disagree on deployment standards and delivery stalled for a week. Decision: I treated it as a decision with no owner. I asked each of them to write one page covering constraints, evidence, and what would change their mind. I named myself as decider and set a date three days out, so the disagreement had an end.",
          "Action: at the review we compared the pages against shared criteria: release time, rollback speed and maintenance cost. We chose to standardize two services as a two-week trial, with an exit check on deploy time and rollback time. Outcome: both engineers committed because their concerns were written into the trial criteria. Reflection: I would put the revisit criteria in the decision record so the argument does not restart without new evidence.",
        ],
        Senior: [
          "Situation: six services, two senior engineers, each backed by a team, and a week of lost delivery. Decision: I named the decider before we debated the merits, myself with the platform director informed, and set the decision date five working days out. I asked each side to state its constraints and the evidence it would accept, such as deploy time, rollback time and incident counts.",
          "Action: we ran a trial on two services for three weeks. Escalation: if the sides still disagree at the decision date, I decide and record the dissent. Thirty-day review: compare deploy duration, rollback time and incidents against the baseline. I would revisit the decision if a team shows an incident the standard made worse, or if maintenance cost exceeds the time saved. Reflection: decision rights for cross-team standards should have been agreed earlier.",
        ],
      },
    },
    "hiring-with-a-gap": {
      opening: {
        Junior: "Your team of five can hire one engineer. Incidents take too long to resolve, and nobody is ready to lead technically. Draft a one-page brief that names the main need.",
        "Mid-level": "You can hire once. The team needs better incident response and also needs a future technical lead. Write the hiring brief and scorecard.",
        Senior: "Across three teams you have budget for one senior hire. Median incident resolution time is 95 minutes, and the one engineer who could become a technical lead wants to stay on the individual path. Write the hiring brief and scorecard, and say what you will do about the gap you do not fill.",
      },
      answer: {
        Junior: [
          "Situation: one hire and two needs. Within my authority I can draft the brief and ask my manager to approve it. Decision: I picked incident response, because last month’s three incidents each ran over two hours, and a technical lead can be grown from the current team over time. I wrote incident response as the main need and lead potential as a bonus.",
          "Action: the scorecard has four items: debugging a live failure, calm communication under pressure, safe production habits and learning speed. Each is scored one to four from evidence in the interview, not impression. I asked a teammate to join the interview so we compare scores. Outcome: my manager approved the brief. Reflection: I would check afterwards whether the hire shortened incidents.",
        ],
        "Mid-level": [
          "Situation: one hire, and a team that needs better incident response and a future technical lead. Decision: I chose incident response as the primary gap, because it costs customers now, and made technical-lead potential a secondary signal to test in the interview. The brief states the outcome we want, median resolution time under 45 minutes, and the scorecard weights debugging and incident communication at 60 percent.",
          "Action: I calibrated the interviewers before the first loop: each writes evidence first, then scores, and we compare. For the lead gap, I will give the strongest current engineer a stretch assignment over the next two weeks and watch how it goes. Outcome signal: resolution times in the new hire’s first quarter. Reflection: I would check whether the scorecard predicted performance and adjust it for the next hire.",
        ],
        Senior: [
          "Situation: one senior hire across three teams, a median incident resolution time of 95 minutes, and no willing lead. Decision: I hire for incident response. The 95-minute median is the measured cost, while the lead need can be covered by a rotating technical-lead role with a stretch plan. The brief states the outcome: median resolution under 50 minutes within two quarters, and a mentoring role for on-call engineers.",
          "The scorecard covers a live debugging scenario, incident command, system judgment and coaching, each scored with written evidence before the debrief and calibrated across four interviewers. Escalation: if no candidate meets the bar in eight weeks, I bring the director the choice between lowering the bar and hiring a contractor. Thirty days after the hire starts, I review shadowing, the first on-call shift, and the plan for the gap I did not fill. Reflection: I would compare the new hire’s first-quarter incident times with the scorecard and adjust it before the next hire.",
        ],
      },
    },
    "a-missed-commitment": {
      opening: {
        Junior: "A library upgrade from another team arrived three days late, and your small feature is behind its promised date. Product asks you for a new date today. Prepare what you will say.",
        "Mid-level": "A dependency arrived late and a promised launch slipped. Product asks for a new date today. Prepare your response.",
        Senior: "A dependency from another organization arrived 12 days late, and a launch promised to a customer and to sales has slipped. Product wants a new date today, and three teams share the remaining work. Prepare your response and your plan if the new date is also at risk.",
      },
      answer: {
        Junior: [
          "Situation: the upgrade arrived three days late, so my feature is late. I do not know the new date for certain, and I will say so. Decision: I told product: “The work needs four more days of effort. The end date depends on whether the upgrade has more problems, which I will check by tomorrow noon.” I would rather give a range than a date I may miss.",
          "Action: I listed what is done, what remains and what depends on the other team, and sent it in a short message. I asked the other team for a named contact. Outcome: the check showed one small problem, and we gave a date two days later with a clear caveat. Reflection: next time I will ask dependency owners for a delivery date early and warn product about the risk before the date is missed.",
        ],
        "Mid-level": [
          "Situation: a dependency arrived five days late and the launch date slipped. Decision: I gave product facts, uncertainty and options, in that order. Facts: the remaining work is about eight engineer-days. Uncertainty: integration testing has not run yet. Options: ship in two weeks with full scope, ship in ten days with one feature deferred, or hold the date with a limited rollout.",
          "I gave my confidence honestly: about 80 percent for the two-week date and lower for the ten-day option. Action: I asked product to choose by the end of the day and booked a checkpoint at day five to compare progress with the plan. Outcome: they chose the two-week option. Reflection: I would have raised the dependency risk when the date was committed, and I will track dependency delivery as a milestone.",
        ],
        Senior: [
          "Situation: a dependency 12 days late, a customer commitment, and three teams sharing the remaining work. Decision: I told product I would give a date with a confidence level by tomorrow, after the three leads confirm their remaining estimates, and that I would not guess today. I then offered options: a full-scope date, an earlier reduced-scope date, or the original date with a limited rollout to the customer who was promised it.",
          "Escalation: if the new date moves again by more than three working days, I escalate to the directors of the dependency owner and the product group, with the cost of delay. I set a weekly confidence check and a rule that scope, not date, moves after the first checkpoint. Thirty-day review: how often committed dates were met and whether dependency milestones were tracked. Reflection: customer commitments should include a buffer for external dependencies.",
        ],
      },
    },
    "invisible-work": {
      opening: {
        Junior: "One engineer on your team of five answers most questions from the two newest hires, and their own feature work has slowed. Talk with them about how to share the load.",
        "Mid-level": "One engineer quietly handles nearly every onboarding question. Their feature output has fallen. How do you assess and redistribute the work?",
        Senior: "Across two teams of eight, one engineer answers about 60 percent of onboarding questions from nine new hires, and their feature output has halved over a quarter. Assess whether the work is valuable, and redistribute it without discouraging them.",
      },
      answer: {
        Junior: [
          "Situation: one engineer answers most onboarding questions and their features are slipping. I asked before assuming anything: “I noticed you help the new hires a lot. How is that going for you, and what would you want to change?” They said they liked it but felt guilty about their own tasks, and nobody had asked them to do it.",
          "Decision: I treated the mentoring as real work. Within my authority I split it: I took Monday and Wednesday questions, and I asked two others to take Tuesday and Thursday, leaving the engineer with Friday. Outcome: after two weeks their feature work resumed. Reflection: I should have noticed earlier, and I will say in the next one-to-one that I value the mentoring.",
        ],
        "Mid-level": [
          "Situation: one engineer carries most onboarding questions quietly and their feature output has fallen. Decision: I first measured the work: I asked them to log questions for one week, and it was about fifteen a day. I asked what they wanted, because they might value the mentoring role. They did, but not at the cost of their own goals.",
          "Action: over two weeks I built shared ownership: an onboarding buddy for each new hire, a short written guide for the top ten questions, and a rotation for the help channel. I adjusted their feature goals to reflect the mentoring they would keep. Outcome signals: their feature output recovers, and new hires’ questions reach more than one person. Reflection: I would recognize mentoring in performance reviews.",
        ],
        Senior: [
          "Situation: one engineer handles about 60 percent of the questions from nine new hires, and their feature output has halved over a quarter. Decision: I treat this as valuable work that is badly distributed. I confirmed the numbers with them, asked whether they want a mentoring role, and told them directly that the output drop is not a performance concern if we agree the work is theirs.",
          "Action: within thirty days I move to a named onboarding-lead role that rotates each quarter across both teams, buddy pairs for each new hire, and a documented first-week path. I recognize the work in their review. Escalation: if one person’s share stays above 30 percent, I raise it with the other lead. Review at thirty days: share of questions by person, new-hire time to first merge, and the engineer’s feature output. Reflection: I should have tracked the load from the first hire.",
        ],
      },
    },
    "a-migration-with-no-sponsor": {
      opening: {
        Junior: "Your team wants to move one internal tool to a new deployment platform. The product team that depends on it sees only the cost of the change. Ask the product owner for one small commitment.",
        "Mid-level": "A platform migration promises simpler operations but product teams see only adoption cost. Secure a testable first commitment.",
        Senior: "A platform migration across five product teams would remove about 20 engineer-days a month of operations toil, but each team sees only an adoption cost of roughly 10 engineer-days. No sponsor sits above the teams. Secure a first commitment, a budget for migration effort and an exit criterion for a pilot.",
      },
      answer: {
        Junior: [
          "Situation: I want to move our small tool to the new platform, and the product owner sees only the cost. My authority covers my own team’s time. Decision: I asked for something small and specific: “Can we move one low-risk service, and if it takes more than three days I stop?” I framed the benefit in their terms, which is fewer late-night alerts.",
          "Action: I wrote down the expected cost, three days, and the benefit, no more manual deploys. The owner agreed. Outcome: the move took two days and removed one weekly manual step. Reflection: I should have asked the owner what worried them before presenting the plan, and I will share the result with my manager before I ask for more.",
        ],
        "Mid-level": [
          "Situation: the migration helps operations, but product teams see only adoption cost. Decision: I would not argue the long-term benefit again. I asked one product team for a testable first commitment: migrate their lowest-risk service in two weeks, with my team doing most of the work. I described the benefit in their terms, faster deploys and fewer pages, using numbers from their own service.",
          "Action: we wrote the pilot exit criterion down: deploy time must fall by at least 30 percent with no new pages in the first two weeks, otherwise we stop and review. Outcome: the product team funds the pilot because it is bounded. Reflection: I would ask for a second team only after the pilot results are in, and I would share the numbers openly, including anything that went worse than expected.",
        ],
        Senior: [
          "Situation: five teams would save about 20 engineer-days a month in total but each pays roughly 10 engineer-days to adopt, so the group pays about 50 engineer-days and recovers it in two and a half months, which no single team sees. Decision: without a sponsor I do not mandate. I fund the first two migrations from the platform team’s own capacity and offer migration pairs, so adoption cost for pilot teams is close to zero.",
          "Action: I ask two product teams to commit to a pilot with an exit criterion: deploy time down 30 percent and no increase in incidents over four weeks. If it misses, we stop and publish why. Escalation: if no team volunteers within two weeks, I take the payback figure to the directors to find a sponsor. Thirty-day review: adoption cost against estimate, incidents and team sentiment. Reflection: I should have secured the sponsor first.",
        ],
      },
    },
    "the-quiet-retrospective": {
      opening: {
        Junior: "In your team of six, the same two people do most of the talking in retrospectives. Three others told you privately that release pressure is a problem. Plan the next retrospective.",
        "Mid-level": "The same two voices dominate retros. Three engineers privately mention release pressure. Design the next retro and its follow-up.",
        Senior: "Across three teams of seven, two or three people dominate retrospectives, and about a third of engineers privately report release pressure. Design a retro format for all three teams and its follow-up, including how you protect confidentiality.",
      },
      answer: {
        Junior: [
          "Situation: two people dominate our retros and three others told me privately about release pressure. I promised to keep what they said private, so I did not name them. Decision: I changed the format: five minutes of silent writing on sticky notes, then we read the notes aloud grouped by theme, so nobody has to speak first.",
          "Action: release pressure appeared on seven of the fifteen notes, so we discussed it as a team and chose one action, no Friday releases for a month, which I can decide within my team. Outcome: more people spoke, and the action was completed. Reflection: I should check in privately with the three engineers afterwards to ask whether the change helped.",
        ],
        "Mid-level": [
          "Situation: two voices dominate and three engineers privately report release pressure. Decision: I changed the retro design for the next two weeks. The retro starts with anonymous written input, then we group the themes and vote, with two votes per person. I treated the private comments as information to protect, not to attribute.",
          "Action: release pressure scored highest, so we chose one measurable improvement: a release-readiness checklist and no release started after 3 pm, reviewed at the next retro. Outcome signals: more than half of attendees contribute, the improvement ships, and anonymous input says the pressure has dropped. Reflection: I would ask the quieter engineers whether the new format works for them, and adjust it.",
        ],
        Senior: [
          "Situation: three teams of seven, dominant voices, and about a third of engineers, roughly seven people, privately reporting release pressure. Decision: I use one format across the teams: anonymous written input a day before, a facilitator who is not the team lead, and themes presented without attribution. I tell each group exactly what I will and will not share, so the confidentiality is clear.",
          "Action: the cross-team theme is release pressure, so I ask the three leads to commit to one measurable improvement each within two weeks, and I own the shared one, a single readiness checklist. Escalation: if the pressure signal persists after two cycles, I raise it with the director as a delivery-cadence question. Thirty-day review: anonymous pulse score, spread of participation, and closed actions. Reflection: I would also coach the dominant voices privately.",
        ],
      },
    },
    "budget-reduction": {
      opening: {
        Junior: "Your team’s cloud bill must fall 15 percent next quarter, and the service must stay available. You can change only your own team’s resources. Decide where to look first.",
        "Mid-level": "Your infrastructure budget drops 15 percent while the availability target stays fixed. Decide where the team investigates first.",
        Senior: "The infrastructure budget for four teams drops 15 percent, from 400 thousand dollars to 340 thousand a month, while the 99.95 percent availability target stays fixed. Decide where the teams investigate first, what you will not touch, and when you roll back a saving.",
      },
      answer: {
        Junior: [
          "Situation: we need 15 percent less spend and the service must stay up. I own only my team’s resources. Decision: I started with measurement, not cuts. I listed our resources by cost and found three items that made up 70 percent of the bill: two databases and a batch cluster. I asked for the usage of each before changing anything.",
          "Action: the batch cluster was running all night, so I proposed scheduling it only when jobs run, a change my team can make. I tested it in staging first and kept the old setting ready to restore. Outcome: the bill dropped about nine percent. Reflection: I need to look at the databases next, and I will ask my manager before changing anything that affects production capacity.",
        ],
        "Mid-level": [
          "Situation: a 15 percent cut with a fixed availability target. Decision: I investigate by workload, not across the board. In week one the team tags every resource by service and tier, and I protect the critical request path. In week two we look at non-critical spend first: idle environments, oversized instances and old storage.",
          "Action: each change has a rollback and a limit. If the error rate rises beyond the availability budget or latency worsens by more than 10 percent, we revert within the hour. Outcome signals: cost per service, availability and customer impact. Evidence that would change my approach: if the top three items cannot yield 15 percent without touching the critical path, I take the trade-off back to product. Reflection: I would keep cost visible on the team’s dashboard.",
        ],
        Senior: [
          "Situation: four teams must cut 60 thousand dollars a month, from 400 thousand to 340 thousand, while 99.95 percent availability leaves only about 21 minutes of downtime a month. Decision: I assign each team to investigate its own non-critical spend first, such as idle environments and oversized instances, and I protect the critical path and on-call capacity. I will not touch redundancy on the payment path.",
          "Action: a shared cost dashboard by service, a weekly review, and a rule that every saving has a named owner and a rollback. Escalation: any change that uses more than five minutes of the monthly error budget is reverted and reviewed. If the first thirty days show less than 8 percent, I take the options to the director, including reducing scope. Thirty-day review: savings against target, error-budget burn and customer impact. Reflection: cost visibility should have existed before the cut.",
        ],
      },
    },
  },
  oral: {
    "oral-feedback": {
      opening: {
        Junior: "Tell me about one time you gave a teammate difficult feedback. What did you actually say?",
        "Mid-level": "Tell me about difficult feedback you delivered. What did you actually say?",
        Senior: "Tell me about difficult feedback you delivered to a senior engineer or a lead on another team, where the stakes reached beyond your own group. What did you actually say, and what did you decide not to say?",
      },
      answer: {
        Junior: [
          "Situation: a teammate on my team of four kept merging changes without tests, and two of them caused bugs in one week. I was their newer lead, and speaking up was my decision. I said: “In the last two merges there were no tests, and one caused a bug on Tuesday. I’d like us to add tests. What is getting in the way?”",
          "They said the test setup took too long, so I offered to pair for an hour. Outcome: the next three merges had tests and none caused bugs. What would change my mind: if the missing tests came from pressure I had created, I would change the plan and not blame the person.",
        ],
        "Mid-level": [
          "Situation: a strong engineer on my team dismissed reviewers’ comments in two consecutive design reviews, and two peers told me they had stopped commenting. Decision: the conversation was mine to have, in private. I said: “In the last two reviews you replied ‘already considered’ and moved on, and two reviewers stopped commenting. I want your design to get the best review. What was going on for you?”",
          "They felt rushed by a deadline. We agreed they would answer each comment with a reason or a change, and I would look at the next two reviews. Outcome: comments per design rose from three to seven. What would change my mind: if the pattern continued after that support, I would treat it as a performance matter and escalate.",
        ],
        Senior: [
          "Situation: a staff engineer on another team repeatedly changed agreed API contracts after my teams had built against them, which blocked releases three times in a month. Decision: the conversation was mine, and I held it privately before going to their manager. I said: “Three times the contract changed after we built against it, costing us about two weeks in total. I want to understand your constraints and agree how changes get proposed.” I chose not to speculate about motives.",
          "Outcome: we agreed a change-proposal process with a five-day notice window, and breaking changes fell from three in a month to none in the next quarter. What would change my mind: if the process were ignored, I would take the pattern, with dates and costs, to their manager and to mine.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the next Tuesday they merged a change with tests and mentioned that the pairing hour helped. I followed up in our one-to-one two weeks later by looking at the last five merges together. Four had tests, so I thanked them for the specific change and asked about the fifth, which turned out to be a documentation-only change.",
        ],
        "Mid-level": [
          "Two plausible follow-ups were a quick check after the next two reviews, or a standing weekly slot. I chose the quick check, because a standing slot would signal a bigger problem than the one I saw. They began replying with reasons, I checked two reviews, and then I told them what I had noticed. If comments had not recovered, I would have moved to a weekly slot with a written expectation.",
        ],
        Senior: [
          "The assumption that mattered most was that they had not understood the cost of late changes, not that they did not care. The evidence was that they agreed quickly to the notice window and flagged their next change themselves. I followed up at thirty days by checking the change log for unannounced breaks. If one appeared, I would conclude the assumption was wrong and escalate to their manager.",
        ],
      },
    },
    "oral-delivery-trade-offs": {
      opening: {
        Junior: "Tell me about a time you had to tell someone your team would miss a date. Who did you tell first?",
        "Mid-level": "Describe a commitment you renegotiated. Who needed to know first?",
        Senior: "Describe a commitment you renegotiated that touched several teams or a customer, such as a launch date tied to a contract. Who needed to know first, and in what order did you tell people?",
      },
      answer: {
        Junior: [
          "Situation: my team of four was building a reporting page promised for the end of the month, and a bug in a shared library cost us five days. I could decide what to tell people, not what to cut. I told my manager first, the same day, then the product owner, with a short message: “We will miss the 30th by about five days. Here is what is done and what remains.”",
          "I offered two options, a smaller first release on the 30th or the full page on the 5th. The owner chose the smaller release. Outcome: we shipped the core on time and the rest five days later. Reflection: I should have said something when the bug appeared, not two days later. I would change the order if the owner might hear it from someone else first.",
        ],
        "Mid-level": [
          "Situation: a payments integration promised for quarter end slipped because the partner’s sandbox was unstable. Decision: the date was mine to renegotiate with product, and my manager needed to know first so they would not be surprised. Action: I wrote three options with dates and risks, met my manager for ten minutes, then product, then the team, so the team heard it from me.",
          "Outcome: product chose to launch to ten percent of customers on the original date and to the rest two weeks later, which kept the marketing commitment. On day one the error rate was 0.3 percent. I would change the order if a customer contract named the date, because then legal would need to know at the same time as my manager.",
        ],
        Senior: [
          "Situation: a launch tied to a contract worth about 2 million dollars a year slipped by three weeks across three teams. Decision: I owned the renegotiation. I told the executive sponsor first, within the hour, then the account owner, so the customer heard from a person they trust, then the three team leads. I came with options and a confidence level for each.",
          "Action: I offered a staged launch, 25 percent of customer traffic on the original date and full volume three weeks later, with a service credit as a fallback. Outcome: the customer accepted the staged plan and the contract renewed. What would change my mind: a penalty clause with a hard date, which would bring legal in first and change the order.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: I rejected dropping the tests to hold the 30th. The evidence was our last release, where skipped tests cost two days of fixes afterwards. I would have spent later what I saved now. I showed the owner that number, and they agreed the smaller release was safer.",
        ],
        "Mid-level": [
          "The two plausible options were launching everything on the date with a known sandbox risk, or staging it. I rejected the full launch because in the sandbox 2 percent of test payments failed and the partner could not say why. A 2 percent failure rate across all customers would have created far more support work than a two-week stage. I chose the staged launch because it gave us real data at low exposure.",
        ],
        Senior: [
          "The assumption that mattered most was that the customer valued a working service over the original date. I rejected an all-at-once launch because load tests showed the integration holding only 60 percent of expected peak traffic. Evidence that would change my decision is the customer’s own traffic forecast: if their peak were lower than we assumed, the full launch becomes safe, and I would ask them for it.",
        ],
      },
    },
    "oral-delegation": {
      opening: {
        Junior: "Tell me about a small decision you handed to another engineer on your team. What was it?",
        "Mid-level": "Tell me about a decision you handed to another engineer.",
        Senior: "Tell me about a decision you handed to an engineer or a team lead that carried real risk, such as a production design choice affecting several teams. How did you set the boundaries?",
      },
      answer: {
        Junior: [
          "Situation: I asked a newer engineer to choose the logging format for a small internal service. Decision: it was low risk and reversible, so it was theirs. I said: “You own this. Pick a format, tell me why in two lines, and I’ll only step in if it affects the other services.”",
          "Action: I did not check in unless they asked, though I reviewed the change at the pull request. Outcome: they picked structured logs and found a field-name clash I would have missed. What would change my mind: if the choice had been hard to reverse, I would have reviewed their plan before they wrote code.",
        ],
        "Mid-level": [
          "Situation: I handed the choice of a retry strategy for our payment client to a mid-level engineer while I was away for a week. Decision: they owned it, and I set the boundary in writing: any timeout above thirty seconds, or any change that touches refunds, needs me. Action: we agreed a twenty-minute check-in on day two so I would not be guessing.",
          "Outcome: they chose exponential backoff with a cap and added a test for duplicate charges. I stayed out of the design discussions and stepped in once, on a Friday, when they proposed raising the timeout to forty-five seconds, which crossed the boundary. What would change my mind: repeated boundary crossings would show the boundary was unclear, so I would rewrite it.",
        ],
        Senior: [
          "Situation: I delegated the choice of a shared event schema across three teams to a senior engineer, with two weeks for design. Decision: they owned the schema, and I owned the escalation threshold: any change that would break more than one consumer team, or delay a launch by more than a week, comes to me. Action: I wrote the boundary in a one-page charter and reviewed progress at days five and ten.",
          "Outcome: they delivered a versioned schema in twelve days and negotiated the migration windows themselves. What would change my mind: if consumers reported late surprises, I would conclude the boundary missed a cost and add a consumer review step.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: I stayed out when they asked in chat whether snake_case or camelCase was better, and I answered with a question, “What do the other services use?” I stepped in only once, at the pull request, to ask them to document the format. I stayed out of the choice and in on the shared impact, which is the line I had set.",
        ],
        "Mid-level": [
          "Two plausible moves when the engineer proposed forty-five seconds were to let them learn from the outcome, or to step in. I stepped in, because the change crossed the written boundary and touched refunds, where a mistake costs real money. For the backoff cap I stayed out, since a wrong cap was cheap and reversible. I judge by cost and by how easily the choice can be undone.",
        ],
        Senior: [
          "The assumption that mattered most was that the senior engineer would raise a boundary breach themselves. I stayed out of schema details and stepped in at day ten, because one consumer team’s migration window clashed with a launch. If they surprised me twice, I would assume the boundary was too vague and add a standing check at day five.",
        ],
      },
    },
    "oral-incident-leadership": {
      opening: {
        Junior: "Describe a decision you made during an incident on your own team. What did you choose, and why?",
        "Mid-level": "Describe a difficult decision you made during an incident.",
        Senior: "Describe a difficult decision you made as incident commander in an incident that affected several teams and customers, with a deadline under an hour.",
      },
      answer: {
        Junior: [
          "Situation: our service began returning errors for about one request in five on a Tuesday afternoon, and I was the lead on call. Decision: roll back the release from two hours earlier, which was my call as lead. I said in the incident channel: “I’m rolling back the 2 pm release now. Please post anything that contradicts this.”",
          "Action: the rollback took eight minutes. Outcome: the error rate dropped to under half a percent. The cause turned out to be a config change in that release. What would change my mind: a database alert would have pointed away from the release, so I would have checked it before rolling back.",
        ],
        "Mid-level": [
          "Situation: a queue backlog grew at peak and customers saw delayed order confirmations. Decision: I paused a nightly batch job that shared the database, trading a delayed report for faster confirmations, since I owned both. I told the on-call engineers and the support lead what I was doing and why before I did it.",
          "Outcome: the backlog cleared in twenty minutes and the report went out two hours late, which I explained to its owner. In the review I wrote down what I knew and when. What would change my mind: if the queue broker itself had caused the delay, pausing the batch would not have helped, and I would have scaled the broker instead.",
        ],
        Senior: [
          "Situation: a regional failover left two services with stale data, a major customer reported wrong balances, and a reconciliation deadline was 40 minutes away. As incident commander I decided to freeze writes on one service for ten minutes, accepting visible errors for about three percent of users, so we could reconcile safely. I announced the decision, the reason and the end time in the incident channel.",
          "Outcome: reconciliation finished in nine minutes with no balance errors, and the error window closed on time. The review found the freeze was right, since stale writes would have taken days to correct. What would change my mind: a replication lag under five seconds at the start would have meant the data was current, and I would have skipped the freeze.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the database connection alert. If it had been red at 2 pm, I would not have rolled back, because the release would not have been the cause. I did not check it, because it was not on the dashboard I was watching. After the incident I added that alert to the incident dashboard, so the next lead sees it in the first minute.",
        ],
        "Mid-level": [
          "The two plausible calls were pausing the batch or scaling the broker. Knowing that broker CPU was at 90 percent would have pushed me toward scaling it, because pausing the batch would not have relieved the broker. I chose to pause because the database metrics were the most visible signal and the pause was cheap to reverse. In the review I noted which signal I had not looked at.",
        ],
        Senior: [
          "The assumption that mattered most was that replication lag was high, which I took from the first customer report. The evidence that would have changed my call was the lag metric itself: under five seconds means the data was current and the freeze unnecessary. I did not have it for six minutes because the dashboard was lagging. Afterwards I made lag a first-minute check in our incident template.",
        ],
      },
    },
    "oral-developing-people": {
      opening: {
        Junior: "How have you helped a teammate learn a new area of the code? Give one example.",
        "Mid-level": "How did you help someone take on unfamiliar responsibility?",
        Senior: "How did you prepare an engineer to take on a responsibility that spanned several teams, such as owning a cross-team release process, and how did you know they were ready?",
      },
      answer: {
        Junior: [
          "Situation: a teammate with eight months of experience needed to learn our billing module, which they had never touched. Decision: I could offer my time, not set their goals, so I asked what they wanted to be able to do alone. They said fix a billing bug without help. Action: we paired on one small bug, then they took the next while I only reviewed the pull request.",
          "Outcome: by the fourth bug they needed one question a week. What would change my mind: if they stopped asking questions and the bugs came back, I would suspect they were stuck and not independent, so I would check in.",
        ],
        "Mid-level": [
          "Situation: an engineer who had only built features was asked to lead our on-call rotation. Decision: I chose a staged handover so the responsibility grew each week. In week one they shadowed me, in week two they ran the rotation with me as backup, and in week three they ran it with me out of the channel.",
          "Action: I gave them a short guide and one rule: escalate anything that lasts over thirty minutes. Outcome: they resolved two incidents alone and improved the handover note. What would change my mind: if they escalated after five minutes every time, I would treat that as low confidence rather than low skill, and coach it.",
        ],
        Senior: [
          "Situation: I prepared a staff engineer to own the cross-team release process for six services, a role I had held. Decision: I handed it over in three stages across a quarter and made success explicit: fewer than one release incident a month and every team’s lead agreeing the calendar. Action: I introduced them to the six leads and sat quietly in the first two release meetings.",
          "Outcome: by month three they ran the meeting alone and cut the release cycle from nine days to six. I knew they were ready because the leads brought issues to them first, not to me. What would change my mind: if the leads kept coming to me, I would hold the handover until that pattern changed.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: on the third bug I did not answer the question they sent, I asked what they had tried. They replied with the answer themselves in the same message. I stopped reviewing the patch line by line and checked only the test. By the fourth bug I counted only questions they could not answer from the code or the docs.",
        ],
        "Mid-level": [
          "Two plausible signals were how often I was asked for help, or the quality of their decisions when I was not there. I chose decisions without me, because fewer questions can mean a person is stuck silently. I read the incident notes from the nights I was not in the channel. They were clear, so I counted that as independent progress.",
        ],
        Senior: [
          "The assumption that mattered most was that where the leads sent their issues reflected the engineer’s standing and not habit. The evidence was the final month, when the issues went to them. If the leads had still come to me, I would have concluded that the handover was invisible or that the engineer lacked authority, and I would have asked the leads directly.",
        ],
      },
    },
    "oral-conflict": {
      opening: {
        Junior: "Tell me about a disagreement between two people on your team about how to build something. What did you do?",
        "Mid-level": "Tell me about two teams that disagreed on an implementation.",
        Senior: "Tell me about two teams that disagreed on an implementation with a launch three weeks away, where neither team reported to you. How did the decision get made?",
      },
      answer: {
        Junior: [
          "Situation: two teammates disagreed on whether to cache results in memory or in a database, and the choice held up a pull request. Decision: within the team the call was mine. I asked each of them what would make them accept the other approach, then chose the database cache because it survived restarts, which both had listed as a concern.",
          "Outcome: the pull request merged the next day. I told the other engineer plainly that their approach was good and that I decided on the restart criterion. What would change my mind: if their memory approach had been measurably faster in a test, I would have reopened the decision.",
        ],
        "Mid-level": [
          "Situation: two teams disagreed about whether the notification service should push events or be polled, and delivery was stalling. Decision: as the manager of one of them, I asked our director to name a decider and a date, since neither team could overrule the other. Action: both teams wrote half a page on load, failure behavior and cost.",
          "Outcome: the director chose push, with polling as a fallback, and recorded the reason. My team had proposed polling, and we lost. What would change my mind: if push could not meet the latency target in a one-week test, I would ask to reopen the decision with the data.",
        ],
        Senior: [
          "Situation: two teams disagreed for two weeks on whether to share one authentication library or maintain separate ones, with a customer release three weeks away. Decision: neither team reported to me, so I asked both directors to agree a decider and a deadline, and I offered to host the decision meeting. Action: I asked each team for cost estimates in engineer-days and for the risks of each approach.",
          "Outcome: the shared library won, estimated at 15 engineer-days against 40 for two copies, with a two-week migration window. The decision record named what would reopen it: a security issue unique to one team. What would change my mind: if the shared library could not meet one team’s latency target in testing, the decision would be revisited.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: I asked the engineer whose approach lost to write the test that checks restart behavior, since they understood the memory approach best. I said it was because they would catch edge cases I might miss. They wrote it that afternoon. A week later they noticed a stale-entry bug in the database cache and fixed it, which told me they had accepted the decision.",
        ],
        "Mid-level": [
          "Two plausible approaches were asking my team to simply comply, or giving them a role in the result. I chose the second. I asked my team to define the fallback polling test and the trial that would reopen the decision, so their concern had a place in the plan. Compliance alone would have left the argument to restart in every review.",
        ],
        Senior: [
          "The assumption that mattered most was that the losing team’s objection was about risk to their launch, not about preference. I asked their lead what they needed to commit, and they asked for two engineers from the winning team during the migration week, which I arranged. Evidence of commitment is the migration finishing on the date. If it slipped without a new reason, I would treat the commitment as incomplete.",
        ],
      },
    },
    "oral-hiring": {
      opening: {
        Junior: "Your team of four is considering a new role. What would you check before asking to open it?",
        "Mid-level": "Which evidence would you collect before opening a new role?",
        Senior: "Across three teams you are asked to justify two new senior roles at 250 thousand dollars a year each. Which evidence would you collect before opening them?",
      },
      answer: {
        Junior: [
          "Situation: my team of four had a growing backlog of data-pipeline work, and I wondered whether we needed a fifth person. Decision: opening a role is my manager’s call, but I can bring evidence. I counted: sixty percent of our unplanned work last quarter was pipeline fixes, and no one on the team felt able to own them.",
          "I also checked whether a current engineer could learn the area in a month. Outcome: I took the numbers and the option of learning to my manager, who asked for a plan for each. What would change my mind: if the backlog fell after one engineer trained up, I would drop the request.",
        ],
        "Mid-level": [
          "Situation: before asking for a role, I wanted evidence of a capability gap, not just a busy team. I collected three things: where incidents or delays traced to a missing skill, a quarter of work sorted by type, and whether the gap was permanent or a peak. For one team the missing skill was database performance, which caused four of seven incidents.",
          "Decision: I presented the numbers with two options, hire or train, and the cost of each in months and dollars. Outcome: we hired, but first sent one engineer on a short course, which closed half the gap. What would change my mind: if incidents had fallen after the training, I would have deferred the hire.",
        ],
        Senior: [
          "Situation: two senior roles at 250 thousand dollars a year each is half a million dollars a year, so I require evidence per role. For each I collect the measured gap, such as incident hours or delayed launches traced to the missing capability, the work that will not happen without it, and whether the skill already exists in the three teams. In one case it was about 300 incident hours a quarter traced to one area.",
          "I also compare timing: a hire takes about four months to become productive, while an internal move can take two. Decision: I bring the director a one-page case per role with a number and a review date at six months. What would change my mind: if a current engineer could close at least half the gap within a quarter, I would fund development and open one role only.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: if one teammate finished a pipeline course and in two months fixed three of the five recurring failures alone, I would withdraw the request. If after two months they still needed help on every failure, I would keep it. I would also ask the teammate what they want, since development only works when the person wants the direction.",
        ],
        "Mid-level": [
          "Two plausible answers were to hire now or to train first. I chose to train first for half the gap, because it was cheaper and quicker to check: a one-month course against four months before a hire is productive. I would switch to hiring if the engineer, after the course, still could not resolve the performance incidents alone, since those incidents would continue.",
        ],
        Senior: [
          "The assumption that matters most is that the skill is learnable inside a quarter by someone already trusted with the systems. The evidence that would change my decision is a trial: one internal engineer takes the next two incidents in that area with a mentor. If they resolve both in less than the median time, I develop internally. If not, I open the role and tell the director why.",
        ],
      },
    },
    "oral-prioritization": {
      opening: {
        Junior: "Tell me about a task your team started and then stopped. How did you decide to stop?",
        "Mid-level": "Describe an initiative you stopped before it was complete.",
        Senior: "Describe an initiative involving several teams that you stopped before completion, with real investment already made. How did you decide, and who did you have to convince?",
      },
      answer: {
        Junior: [
          "Situation: my team spent two weeks on a small internal dashboard, and then a company-wide tool covered most of its features. Decision: stopping was within my authority, since the work was inside my team’s plan. I compared what we still needed to build, about eight days, with what we would gain, which was little. I stopped it and told the team in our next meeting.",
          "Action: I kept the one report we needed and moved it into the new tool. Outcome: the team went back to the roadmap with about ten days saved. What would change my mind: if the company tool had been scheduled to retire, I would have kept going.",
        ],
        "Mid-level": [
          "Situation: a six-week effort to rebuild our search indexing was three weeks in when a customer incident took priority and the benefit estimate fell by half. Decision: I stopped it and did not merely pause it. I wrote down the opportunity cost: three engineers for another three weeks, nine engineer-weeks, against a benefit that no longer justified it.",
          "Action: I told the sponsor first, then the team, and I archived the work with notes so it could restart. Outcome: the team shipped the customer fix in two weeks. What would change my mind: if search latency doubled again, the original benefit estimate would return and I would restart the work.",
        ],
        Senior: [
          "Situation: a migration across four teams was 60 percent done after five months, and a platform change meant the target would be retired within a year. Decision: stop it, since finishing would cost another 80 engineer-days for a system with twelve months of life. I took the numbers to the three other leads and our director and asked each to challenge the estimate.",
          "Action: I kept the part with lasting value, the data cleanup, and ended the rest on a set date, with a written summary of what we learned. Outcome: about 80 engineer-days went back to the roadmap. What would change my mind: if the retirement date slipped beyond two years, finishing would pay off, and I would reopen the case.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: I told the engineer who built most of the dashboard before the meeting, so they heard it first and not in front of the team. I said: “Your work showed us what we need, and that report is going into the new tool because of your design.” I also credited the design in the team update. They took the report migration and finished it in two days.",
        ],
        "Mid-level": [
          "Two plausible ways were to announce the stop and move on, or to explain it and credit the work. I chose to explain, because the engineers would otherwise think their three weeks counted for nothing. I told them the benefit had halved, showed them the estimate, and named the part of their work, the index format, that would be reused in the customer fix.",
        ],
        Senior: [
          "The assumption that mattered most was that the engineers would accept an economic reason if they saw the numbers. I showed them the 80 engineer-days remaining and the retirement date, thanked them for the data cleanup that survived, and said who would sponsor their next project. If they had disputed the retirement date, I would have asked the platform team to confirm it in writing before holding to the decision.",
        ],
      },
    },
    "oral-career-growth": {
      opening: {
        Junior: "How would you give a teammate a bigger task that is just beyond what they have done before?",
        "Mid-level": "How have you scoped a stretch assignment for an engineer?",
        Senior: "How have you scoped a stretch assignment for an engineer that crosses team boundaries, where a failure would be visible to other teams and to leaders?",
      },
      answer: {
        Junior: [
          "Situation: a teammate who had only done small fixes wanted to own a feature. Decision: I picked a feature that took about a week, had a clear end and touched one service, so it was a stretch but not a risk to the release. I said: “This is yours. We’ll check in on Tuesday and Thursday, and I’ll review the design before you code.”",
          "Action: I wrote down the goal and the two things I would step in for: a design that changes the database, and a delay of more than two days. Outcome: they finished in six days with one design review and no emergencies. What would change my mind: if they were stuck for two days without telling me, I would shrink the scope.",
        ],
        "Mid-level": [
          "Situation: an engineer wanted to lead a service migration, which they had never done. Decision: I scoped it as a four-week project with a clear owner, the engineer, and defined support: weekly design reviews with a senior engineer and a rule that any production cutover needs my sign-off. I made the goal specific: migrate the two lowest-traffic endpoints, not the whole service.",
          "Action: we agreed what success looked like: no customer-visible errors and a written runbook. Outcome: they finished the two endpoints in three weeks, with one rollback rehearsal. What would change my mind: if they needed rescuing twice in the first two weeks, I would reduce the scope and add pairing.",
        ],
        Senior: [
          "Situation: I scoped a stretch assignment for a senior engineer to lead an authentication change across three teams, a project visible to the director. Decision: I defined the scope in a one-page charter: the outcome, six weeks, three named partner leads, and review points at weeks two and four. I kept the first milestone small, one low-risk service, so a visible failure would be cheap.",
          "Action: I told the partner leads the engineer had decision rights on design and that I would back them. Outcome: the first milestone shipped at week three, and two of the three teams adopted by week six. What would change my mind: if the milestone had slipped by more than a week, I would pair them with a staff engineer and reduce the scope to two teams.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: on Thursday they showed me a design document that I only had to correct in one place, the migration order. They also told me about a risk, a slow query, before I asked. Those two things showed me the scope fit: they could handle the design and flag a problem. If they had needed me for every step, I would have shortened the next scope.",
        ],
        "Mid-level": [
          "Two plausible measures were finishing on time, or how many times they needed rescuing. I chose the second, because a project can finish on time when someone else does the hard parts. The evidence I used was that they ran the weekly design review themselves, found a rollback issue without my help, and wrote the runbook alone.",
        ],
        Senior: [
          "The assumption that mattered most was that the partner leads would trust the engineer’s decisions. The evidence was how many design questions the leads sent to me instead of to the engineer. By week four it was about one in ten. If the leads kept routing around the engineer, I would conclude the scope or the authority was wrong, and change one of them.",
        ],
      },
    },
    "oral-team-health": {
      opening: {
        Junior: "How would you notice that a teammate on your team of five is getting worn out?",
        "Mid-level": "How would you detect burnout before someone resigns?",
        Senior: "How would you detect burnout across three teams, 24 engineers in total, before people resign, when your direct visibility into most of them is limited?",
      },
      answer: {
        Junior: [
          "Situation: I lead five people and see them daily, so I rely on observation more than surveys. I watch for changes: very late working hours, going quiet in meetings, skipped time off, more irritation than usual. Decision: noticing is my job, and I talk to the person directly. I would say: “You’ve seemed stretched for two weeks. How are you doing, and what would help?”",
          "Action: I check whether workload is the cause by looking at their on-call hours and open tasks. Outcome: I found one engineer had covered three of four weekend pages and I shifted the rotation. What would change my mind: if they said they were fine but the signals stayed, I would ask again in a week and tell my manager.",
        ],
        "Mid-level": [
          "Situation: burnout usually shows in work patterns before anyone says anything. I track on-call load per person, late-night commits, time off taken and review turnaround. Decision: I raise these in one-to-ones as questions, never as a score, so the person owns the explanation. I also ask each person: what is draining you right now?",
          "Action: when I saw one engineer with six weekend pages in a month, I rebalanced the rotation within a week. Outcome: their page count fell to one the following month. What would change my mind: if the workload data looked fine but they stayed withdrawn, I would suspect something outside work and offer support instead of changing their tasks.",
        ],
        Senior: [
          "Situation: with 24 engineers across three leads, I rely on the leads, on data and on skip-level conversations. Decision: I set three signals: more than two weekend pages per person per month, no time off in 90 days, and sick leave or attrition above the company average. Action: I review them monthly with the leads and meet four engineers a month in skip-levels, chosen at random.",
          "Outcome: one team showed a spike in weekend pages, and we rebalanced within two weeks. I also reduced another team’s sprint load by 15 percent. What would change my mind: if the signals stayed green but two people resigned citing exhaustion, I would conclude the signals miss something and ask the leavers what they would have flagged.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: I would drop the survey and ask each person one question in a one-to-one: “What would you change about this week?” I write nothing down in front of them. After two weeks I mention one thing I changed because of an answer, without naming who said it. Trust grows when people see that a comment led to action.",
        ],
        "Mid-level": [
          "Two plausible changes were making the survey anonymous and aggregated, or replacing it with conversations. I chose conversations plus work data, because on a team of seven an anonymous survey is easy to decode. I would use the on-call and time-off numbers and a short monthly question in one-to-ones. If the team trusted an external anonymous tool, I would reconsider.",
        ],
        Senior: [
          "The assumption that matters most is that the distrust comes from fear of identification and not from past inaction on results. I would ask the leads what happened to the last survey’s results. If nothing happened, the fix is to act visibly on one result. If people fear identification, I change the channel, for example an external tool that reports only groups of ten or more. I would test both with a three-question pulse.",
        ],
      },
    },
    "oral-onboarding": {
      opening: {
        Junior: "How would you help a new engineer on your team become useful in their first month?",
        "Mid-level": "Describe how you shortened time to independent ownership.",
        Senior: "Describe how you shortened time to independent ownership across several teams, where nine new hires joined in one quarter and onboarding was uneven.",
      },
      answer: {
        Junior: [
          "Situation: a new engineer joined my team of four. I cannot change company onboarding, but I control the team’s first month. Decision: I wrote a four-week plan: week one set-up and reading, week two a small fix, week three a feature piece with a buddy, week four the review rotation. I told them what I expected by the end: ship one change alone.",
          "Action: I assigned a buddy and held a fifteen-minute check-in every Friday. Outcome: they merged their first change alone on day nineteen. What would change my mind: if they were still asking the same type of question at week three, I would change the plan.",
        ],
        "Mid-level": [
          "Situation: new hires on my team took about ten weeks to own a service. Decision: I rebuilt the first month around one measure: a first change shipped without help. Action: I wrote a one-page map of the service, a list of five starter tasks sorted by difficulty, and a buddy rule: answer within an hour, but ask the new person to propose an answer first.",
          "Outcome: time to first independent change fell from ten weeks to six, which I checked on the next three hires. What would change my mind: if new hires shipped alone but caused more incidents, I would add a review step before independent ownership.",
        ],
        Senior: [
          "Situation: nine new engineers joined across three teams in one quarter, and time to first independent release varied from five to fourteen weeks. Decision: I set one target, median time to independent ownership under seven weeks, and standardized the first month across the teams: the same starter tasks, a named buddy and a week-four ownership check. Action: I asked each lead to report on it every two weeks.",
          "Outcome: the median fell to six and a half weeks, and the spread narrowed to between five and nine. What would change my mind: if the faster time caused more production incidents from new hires, I would add a stronger review gate and accept a slower median.",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: in week two the new engineer fixed a small bug and could explain what each line of the change did. That showed familiarity. Readiness showed in week four, when they found a failing test and decided without me to revert it and fix it properly. I looked for decisions they made on their own, not for how well they knew the code.",
        ],
        "Mid-level": [
          "Two plausible signals were knowing the service, or making a safe decision without me. I chose the second, because familiarity shows in answers and readiness shows in actions. The test I used was a small incident in the second month: did they check the dashboard, decide and tell the team? If they only described the code, they were familiar but not ready.",
        ],
        Senior: [
          "The assumption that mattered most was that a safe first independent release predicts later ownership. The signal I used was whether the new engineer handled an unplanned problem, such as a failed deployment, without escalating it. Evidence that would change my decision: if hires who passed the check still needed rescue in their first on-call week, I would add on-call shadowing before ownership.",
        ],
      },
    },
    "oral-strategy": {
      opening: {
        Junior: "Tell me about a time your team chose not to take on a technically good idea. Why?",
        "Mid-level": "When have you declined a technically sound investment?",
        Senior: "When have you declined a technically sound investment, such as an infrastructure migration, because a security or compliance deadline needed the same engineers? State the benefit, the competing priority and the evidence that would let you proceed.",
      },
      answer: {
        Junior: [
          "Situation: a teammate proposed replacing our build script with a newer tool, which would have made builds faster. It was a good idea technically, but we were two weeks from a customer deadline. Decision: it was within my authority as lead, so I declined it for now. I said: “It’s a good idea, and I want it after the 20th. Can you write down the saving you expect?”",
          "Outcome: we shipped on time, and the teammate wrote a one-page estimate of a twenty-minute saving per day. We made the change in the next sprint. What would change my mind: if the old script had been breaking builds daily, the cost of waiting would have been higher, and I would have done it first.",
        ],
        "Mid-level": [
          "Situation: my team could move four internal services to a new deployment platform, which would cut weekly maintenance by about six engineer-hours. At the same time we owed a customer a data-retention fix due in three weeks. Decision: I deferred the migration, since the fix was a contractual commitment and the saving was small by comparison, and I wrote down what it would take to proceed.",
          "Action: I asked one engineer to run a one-service pilot after the fix. Outcome: the fix shipped a week early, and the pilot showed that rollback took nine minutes, which we could accept. What would reopen it: maintenance above one engineer-day a week for a month, or a pilot that failed a rollback test.",
        ],
        Senior: [
          "“Our platform team proposed moving several internal services to a shared Kubernetes cluster. The design would reduce maintenance, but the same two engineers owned a time-sensitive access-control remediation. I compared the expected on-call savings with the migration effort, the remediation deadline, and the risk of splitting the team’s attention.”",
          "“I deferred the migration, agreed to fund a small pilot after remediation, and wrote down the evidence we’d need to proceed. The remediation closed on time. The pilot then gave us actual upgrade and rollback timings before we committed the other teams.”",
        ],
      },
      followUpAnswer: {
        Junior: [
          "Concrete example: the build script was failing about once a week, costing roughly forty minutes each time. If that had risen to daily failures, the cost of waiting would be over three hours a week, more than the risk of the change, so I would have reopened the decision immediately. I told the teammate those numbers, so they knew the decision was about timing, not about the idea.",
        ],
        "Mid-level": [
          "Two plausible triggers are time-based, revisit after the fix ships, and evidence-based, revisit if maintenance exceeds a threshold. I chose both, but I weigh the evidence-based trigger more, since a date alone does not tell me whether the investment became more valuable. The specific threshold was one engineer-day a week of maintenance for a month, plus a successful rollback in the pilot.",
        ],
        Senior: [
          "“I’d revisit it if the current clusters consumed more than one engineer-day a week of recurring maintenance for a month, or if an upcoming support deadline put them at risk. Before committing, I’d ask the pilot owner to demonstrate a successful rollback and confirm that the migration would fit the team’s capacity.”",
        ],
      },
    },
  },
};
