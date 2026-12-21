# Study AI

Learn by teaching. You explain a topic to an AI student who only knows what it has been taught. It asks questions and says when it is confused. When you finish, a separate AI evaluator writes a report on what came across, what was missed and what to clarify next.

Built for secondary schools in the London Borough of Camden (UK curriculum, GCSE and A level). The full brief is in [`docs/BRIEF.md`](docs/BRIEF.md). **Phase 1 is built**; later phases are designed for but not built.

## Using the app

The app runs in Lovable, so there is nothing to install to use it.

1. Open the app and choose **Start teaching**.
2. Create an account with your email and a password (you will get an email with a link to confirm your address), or use **Continue with Google**.
3. Enter a topic, subject and year group, then start explaining.
4. Choose **Finish session** to get your report.

No AI key is needed: the app uses Lovable's built-in AI access, and the key stays on the server.

## Running it on your own computer (optional)

You need [Bun](https://bun.sh) (or Node.js 20+ with npm).

1. **Install:** `bun install`
2. **`.env`:** the file is already in the project with the app's public database address and public key. Nothing in it is secret. To call the AI from your own computer you also need `LOVABLE_API_KEY` in your environment; inside Lovable this is provided for you.
3. **Database:** it lives in Lovable Cloud and is already set up. Its structure is recorded in `drizzle/migrations/`. Ask Lovable to change it rather than editing those files.
4. **Run:** `bun run dev`, then open http://localhost:8080
5. **Tests:** `bun run test`

## How it is put together

| Folder | What is in it |
| --- | --- |
| `src/routes/` | The screens: welcome (`index`), sign-in (`auth`), and under `_authenticated/` the home, teaching, reports list and report pages. `api/teach.ts` streams the student's reply. |
| `src/lib/ai/prompts/` | One file per AI role: `student.ts`, `evaluator.ts`, `summariser.ts`. |
| `src/lib/ai/` | `schemas.ts` (zod checks on every AI reply), `parse.ts`, `client.server.ts` (the only place the AI is called). |
| `src/lib/study/` | `config.ts` (settings), `turn.server.ts` (one teaching turn), `report.server.ts` (finish and report), `store.server.ts` (database), `sessions.functions.ts` (what the screens call). |
| `src/test/` | Tests, with the AI mocked. |

**Data:** `profiles`, `student_personas`, `sessions` (with token usage), `messages`, `reports`, `concepts`, `beliefs`, `concept_links`. Everyone sees only their own rows.

**Settings** are in `src/lib/study/config.ts`: the two models, the turn limit (40), the `max_tokens` for each call and when older turns are summarised.

## Changes from the brief, and why

- **TanStack Start instead of Next.js**, and **Lovable Cloud's Postgres database instead of Prisma with SQLite.** Web apps in Lovable are built on TanStack Start, and Lovable Cloud gives a hosted database and sign-in with nothing to install. Agreed with the owner.
- **Lovable's built-in AI access instead of the Anthropic SDK and `ANTHROPIC_API_KEY`.** It calls the same Anthropic models (`claude-haiku-5-5` for the student, `claude-sonnet-5-5` for the evaluator), with no key to manage. Agreed with the owner. The models are set in `config.ts` rather than `.env`, so each request is type-checked against its model.
- **Sign-in was added in Phase 1** (email and password, plus Google, with a display name), so each person sees only their own sessions. Agreed with the owner. New email accounts must confirm their address first.

## Defaults chosen (tell me if you want any changed)

- The student remembers beliefs between sessions when the **topic and subject match** (ignoring capitals and extra spaces), per person.
- If the student's reply or the report comes back in the wrong shape, the app **tries once more**, then shows a clear message. What you typed is already saved, and a **Try again** button asks for the reply without sending your message twice.
- Finishing a session is final. To carry on, start a new session on the same topic.
- Year groups offered: Year 7 to Year 13.
- Fonts: Atkinson Hyperlegible (designed for readability) and Fraunces for headings, served as app assets, with no third-party font service.
- The developer panel is a fold-out at the side of the teaching screen.
- Phase 1 has no document uploads, so the evaluator works from the transcript and the student's earlier beliefs. The evaluator prompt already has a slot for reference notes (Phase 2).

## Privacy and safeguarding

- The AI key is server-side only. There are no analytics.
- Message text is never written to server logs.
- Messages go to the AI service to get replies, and nowhere else.
- Every signed-in page carries a plain note on what is stored.
- The AI student stays on school topics, never asks for personal details, and steps out of the role-play to suggest a trusted adult or the safeguarding lead if harm or distress is mentioned.

## Checks carried out

21 tests pass (AI JSON parsing, save/restore, malformed replies, report generation, beliefs, deletion, older-turn summarising and route matching), with the AI SDK mocked. The running app was also tried with live AI as a temporary test user: teach, refresh and restore, finish and report, reports list, delete, sign-out, forms and 200% zoom. Google sign-in and delivery of the confirmation and password-reset emails need a real account and inbox; those have not been checked end to end.
