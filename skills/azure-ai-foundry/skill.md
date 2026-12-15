---
name: azure-ai-foundry
description: >
  Replaces any existing AI provider (OpenAI, Anthropic, etc.) in a Next.js app with an Azure AI
  Foundry agent, using the same direct agent-endpoint connection proven in the Week 4 lab (plain
  HTTP call, api-key header, agent endpoint + /responses). Handles credential collection, client
  setup, chat route replacement, and frontend migration from streaming to fetch-based chat.
  Trigger when the user says "switch to Azure", "use Azure AI Foundry", "integrate Azure agent",
  or "replace OpenAI with Azure".
---

## Purpose

Replace the existing AI provider with an Azure AI Foundry agent. Collect credentials, audit the codebase, and make all required changes across the backend client, API route, and frontend chat components.

The connection works exactly as it did in Week 4 (Lab 4.2.2): one plain HTTP `POST` to the **agent endpoint** with the `api-key` header. No SDK, no Entra / `az login` / Bearer tokens, no model deployment URL.

---

## Step 0 — Collect credentials before writing any code

Use `AskUserQuestion` to get all three values. Do not write a single file until you have them.

### AZURE_API_KEY
Direct the user to: Azure AI Foundry portal (ai.azure.com) → open their project → **Home** page → the **API key** box in the middle of the page → click the copy icon.

### AZURE_PROJECT_ENDPOINT
Direct the user to: Azure AI Foundry portal → open their project → **Home** page → copy the **Project endpoint**. It follows this pattern:

```
https://<resource>.services.ai.azure.com/api/projects/<project>
```

Warn the user: this must be the project endpoint on `services.ai.azure.com`, not an `openai.azure.com` URL and not a URL ending in `/openai/v1`. Paste it exactly as copied. If they paste something with `/agents/...` or `/responses` on the end, strip it back to the project endpoint.

### AZURE_AGENT_NAME
Direct the user to: Azure AI Foundry portal → open their project → **Agents** (left sidebar) → copy the exact name of their agent. It must match exactly (case and hyphens).

**Do not ask the user for the full agent endpoint. Build it yourself** from the two values above, in `lib/azure.ts`:

```
{AZURE_PROJECT_ENDPOINT}/agents/{AZURE_AGENT_NAME}/endpoint/protocols/openai
```

(Remove any trailing `/` from the project endpoint first, and URL-encode the agent name.)

---

## Step 1 — Audit the existing codebase

Read and identify before changing anything:
- Which file is the chat API route and what AI client it currently uses
- Whether the frontend uses the Vercel AI SDK streaming hook (`useChat` from `ai/react`)
- What AI-related environment variables currently exist in `.env.local`

---

## Step 2 — Add credentials to `.env.local`

Append all three values (`AZURE_API_KEY`, `AZURE_PROJECT_ENDPOINT`, `AZURE_AGENT_NAME`) to the project's `.env.local`. None of the values go anywhere else — not in `.env`, not in client components, not in any file committed to source control. Confirm `.env.local` is in `.gitignore`. If the project has a `.env.example`, add all three variable names there with empty values.

---

## Step 3 — Create the Azure connection file

Create `lib/azure.ts` exporting a single helper (for example `callFoundryAgent(text: string)`) that makes the Week 4 call with plain `fetch`. **Do not use the `openai` package or `@ai-sdk/openai`** — the connection is one HTTP request.

The call, exactly:

- **URL:** build the agent endpoint first: `agentEndpoint = ${AZURE_PROJECT_ENDPOINT}/agents/${AZURE_AGENT_NAME}/endpoint/protocols/openai`, then call `${agentEndpoint}/responses?api-version=2025-05-15-preview`
  - The agent endpoint already routes to the agent. The only thing appended to it is `/responses`, once.
- **Method:** `POST`
- **Headers:** `Content-Type: application/json` and `api-key: <AZURE_API_KEY>`. The `api-key` header is the only auth. No `Authorization: Bearer`, no Entra token, no `az login`.
- **Body:** `{"input":[{"role":"user","content":"<combined text>"}]}`
  - Send **no** `model`, **no** `instructions` / `system`, and **no** `agent_reference`. The endpoint already routes to the agent, which has its own model and system prompt configured in Foundry. Any of these fields cause a rejection.
- **API version:** use `2025-05-15-preview` as a query parameter. Other versions fail with "API version not supported". If this exact value is ever rejected, look up the current supported version in the Azure AI Foundry REST API reference before changing it; never guess.

Reading the answer:
- Walk `output[]` for items of type `"message"`, then their `content[]` items of type `"output_text"`, and read `text`. Use the top-level `output_text` if it is present.
- The agent's own instructions define its answer format. If it returns JSON like `{"response","citation":[],"reasoning"}` (also inside ``` fences), parse it. Plain text becomes `response` with empty `citation` and `reasoning`.

Throw an error that includes the HTTP status and the response body text when `!res.ok`, so the route can surface it.

---

## Step 4 — Rewrite the chat API route

Replace the existing route entirely. Key rules:

- Set `export const runtime = 'nodejs'` and `export const maxDuration = 60` at the top of the route file. Azure agent calls can take 20–30 seconds. Without the Node.js runtime declaration the route runs on the Edge runtime which has a shorter timeout and will cut the request off.
- Call the agent through the `lib/azure.ts` helper from Step 3. The key stays server-side, which also avoids browser CORS problems. Do not move the call into a client component.
- **The agent only knows the contract if its text is sent with every question.** Build one combined message and send it as the single `input` user message:

  ```
  CONTRACT TEXT:
  <full contract text, with "[Page N]" markers if available>

  KEY TERMS:
  <extracted key terms, if any>

  QUESTION: <the user's question>
  ```

  If there is no contract text, send the question alone.
- Return plain JSON with the assistant's reply (and `citation` / `reasoning` when the agent returns them) and the persisted message IDs. Do not return a stream.
- Wrap all database writes (session creation, message saving) in try/catch. If the chat tables do not exist in the schema, the request should still succeed and return the AI response — null IDs are acceptable.
- Surface the real Azure error in the response JSON when the call fails, in the form: "Couldn't reach the Foundry agent. Foundry returned HTTP <status>." plus the body text. Never silently return a generic fallback, and never save a message when the call failed.
- Do not declare variables to hold the Azure error outside the catch block. Declare and use the error only inside the catch scope to keep TypeScript strict mode happy.
- Never log or return the API key.

---

## Step 5 — Migrate the frontend

The route now returns JSON instead of a stream, so `useChat` from `ai/react` will not work. Replace it with local React state and a plain `fetch` call to the app's own chat route.

Manage messages as local state in the component. On submit, optimistically append the user message, call the API, then append the assistant response when it arrives. Show a loading indicator while waiting. On error, show the friendly message with the HTTP status and a **Retry** button that resends the same question.

When syncing loading state to a Zustand store, always select individual action functions using a selector function rather than subscribing to the full store object. Subscribing to the full store object creates an unstable reference that changes on every render, causing an infinite re-render loop.

---

## Step 6 — Clean up old AI dependencies

Remove any imports, routes, hooks, and npm packages that belonged to the previous provider. The Azure connection uses plain `fetch`, so no AI SDK package needs to stay for it.

---

## Step 7 — Test before reporting back to the user

Do not tell the user the integration is done until every check below passes. Fix any failure before moving on.

**TypeScript check** — Run `npx tsc --noEmit`. Zero errors required.

**No streaming remnants** — Search the entire codebase for `useChat`, `ai/react`, `streamText`, and `toDataStreamResponse`. None of these should appear in any chat-related component or route. If any are found, remove them.

**No unused error variables** — Confirm that no variable is declared outside a try/catch block solely to hold an Azure error.

**Environment variables present** — Confirm `AZURE_API_KEY`, `AZURE_PROJECT_ENDPOINT` and `AZURE_AGENT_NAME` exist and are non-empty in `.env.local`, and that the key appears in no tracked file (check `.gitignore` and `git grep` for the key).

**Request shape check** — Confirm the code sends no `model`, `instructions`, `system`, or `agent_reference`, uses only the `api-key` header, and builds the URL as `{AZURE_PROJECT_ENDPOINT}/agents/{AZURE_AGENT_NAME}/endpoint/protocols/openai/responses?api-version=2025-05-15-preview`.

**Live API test** — With the dev server running, send a real POST request to the chat endpoint with a contract and a test message such as "what is the name of this contract?". Check the response contains actual text from the agent that uses the contract — not the fallback string, not an error field, and not "I can't see the contract" (that means the contract text was not sent). If you cannot make an authenticated request directly, instruct the user to open the chat panel in the browser, send one message, and report the response back before you declare success.

**Zustand selector check** — Confirm that every `useEffect` in chat components that references a store action uses an individual selector, not the full store object.

Only after all checks pass, proceed to the Completion step.

---

## Known errors and how to fix them

**401 Unauthorized / 403 Forbidden** — The key is wrong, expired, or from a different Foundry project than the agent. Copy `AZURE_API_KEY` again from the **Home** page of the project that holds the agent. Also confirm it is sent as the `api-key` header (not Bearer).

**404 Not Found** — The agent name in the endpoint is wrong. Check that `AZURE_AGENT_NAME` matches the agent name in **Agents** exactly, and that `AZURE_PROJECT_ENDPOINT` is the project endpoint of the project that holds the agent.

**"Missed model deployment" / DeploymentNotFound / "Missing required parameter: model"** — `AZURE_PROJECT_ENDPOINT` is a model URL (`openai.azure.com`, or `.../openai/v1`) instead of the project endpoint. Copy the project endpoint from the project's **Home** page.

**405 Method Not Allowed** — `/responses` was appended twice. Append it only once.

**"Not allowed when agent is specified"** — The request includes `instructions`, `model`, `system`, or `agent_reference`. Remove all of them and put context into the `input` message only.

**"API version not supported"** — The `api-version` query parameter is wrong or stale. Use `2025-05-15-preview`; if that is rejected, look up the current supported version in the Azure AI Foundry REST API reference. Do not guess.

**Agent says it can't see the contract** — The contract text was not included in the message. Send `CONTRACT TEXT: ... QUESTION: ...` with every question.

**Route times out or fails on Edge runtime** — The agent can take 20–30 seconds. Ensure the route file declares `export const runtime = 'nodejs'` and `export const maxDuration = 60`.

**Browser blocks the request (CORS)** — Only happens if the call is made from client code. Keep the call in the server route. Do not add a separate backend or switch to a model endpoint.

**Infinite React re-render** — The full Zustand store object is in a `useEffect` dependency array. Replace it with individual selectors for each action needed.

**null message IDs in response** — The chat sessions or chat messages tables do not exist in the database schema. This is not fatal — handle it gracefully and return null IDs without failing the request.

---

## Completion

When done, confirm: `lib/azure.ts` exists and makes the plain-`fetch` agent call, the chat route is rewritten and TypeScript is clean, the frontend has no remaining `useChat` or `ai/react` imports, all three env vars are in `.env.local` (and git-ignored), and the dev server has been restarted.

Then tell the user:
> "Azure AI Foundry agent is wired up. Restart the dev server, open the chat panel, and send a message to verify the agent responds. If you get an error, the HTTP status and message will appear in the response — share it and I'll fix it."
