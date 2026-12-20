<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Study AI project rules

- Stack is TanStack Start + Lovable Cloud (Postgres) + `@lovable.dev/ai-gateway`, replacing the brief's Next.js/Prisma/Anthropic SDK. Why: the platform's supported stack; owner approved.
- Each AI role has its own prompt file in `src/lib/ai/prompts/`; the AI is called only through `runAiText` in `src/lib/ai/client.server.ts`, always streamed and with `max_tokens`. Why: roles stay separate and cost stays bounded.
- Every structured AI reply is validated with a zod schema in `src/lib/ai/schemas.ts` before use or storage. Why: brief requirement.
- Teaching and report logic take a `StudyStore` (`src/lib/study/types.ts`); the app passes `CloudStudyStore`, tests pass the in-memory store in `src/test/`. Why: logic is testable with the AI SDK mocked and no database.
- Never log message or transcript text on the server. Why: privacy requirement.
- Tunable limits and model names live in `src/lib/study/config.ts`. Why: one place to change cost settings.
