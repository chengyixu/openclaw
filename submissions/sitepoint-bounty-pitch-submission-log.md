# SitePoint Bounty Automation Article - Pitch Submission Log

**Date:** 2026-03-19
**Status:** SUCCESS (2nd pitch to SitePoint)
**Method:** Direct API submission via Python to https://api.noteforms.com/forms/writers-fkjqii/answer

## API Response
```json
{"type":"success","message":"Form submission saved.","created_page_id":null,"is_first_submission":false,"redirect":false}
```

## Fields Submitted

| Field | nf_id | Value |
|-------|-------|-------|
| Name | e3bb0673-e280-410e-bd2d-7fb384441385 | Chengyi Xu |
| Email | cfeb058c-88c4-40b0-9c1b-b59e672dcbd5 | chengyixu@outlook.com |
| Topic | 6ff074d2-c516-4bb8-8156-7bca46f3740c | Javascript |
| Article Idea | 2b383049-50c0-411a-b733-5b70b5b2380e | Full pitch (see below) |
| Pricing | a9059831-96cf-41be-b46a-ffd8e157a768 | I'll write for free! |
| Experience | db5e36d3-ad4f-4336-b740-91076a464005 | Full-stack developer, 5+ published npm packages, active open-source contributor (Expensify, AsyncAPI, Formbricks). Built the system described in the article. |
| Content Link 1 | 1458dee7-c178-47de-99a1-106c42079282 | https://github.com/chengyixu |
| Content Link 2 | 24142c9d-35dd-474f-a984-cdf3d5b5acf1 | https://www.npmjs.com/~chengyixu |

## Full Article Pitch

"How I Built an AI-Powered Bounty Hunting System That Finds and Solves GitHub Issues" - A hands-on tutorial showing how to build a Node.js system that monitors GitHub bounty platforms (Expensify $250/issue, Algora, AsyncAPI), filters opportunities by difficulty and reward, and generates candidate fixes. Covers: the bounty landscape in 2026, architecture (monitor -> filter -> solve), building the bounty monitor with GitHub CLI, the solver loop with real examples, running on a schedule with cron, and honest economics ($200-500/month realistic). ~2,500 words with real code examples. This is a second pitch - different from the CDP article.

## Technical Notes
- NoteForm API requires field nf_id UUIDs as keys (not field names)
- Select fields (Topic, Pricing) require exact option name strings
- Pricing field only has one option: "I'll write for free!" (paid articles paused)
- form-urlencoded encoding works; JSON body with "answers" key did NOT work
- First attempt with shortened pitch also succeeded (duplicate submission)
