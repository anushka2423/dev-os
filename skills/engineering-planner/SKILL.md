---
name: engineering-planner
description: >
   Transforms a PRD, product brief, feature request, or project description into a comprehensive Engineering Document (High-Level Design). Trigger when a user asks to create an engineering document, engineering doc, HLD, system architecture, technical design, or wants to convert requirements into a technical plan. The output defines the application architecture, technology stack, core components,data flow, APIs, database design, integrations, security considerations,deployment approach, and implementation roadmap before development begins. The output is two markdown files: `docs/engineering/hld.md` (high-level design, including the system architecture) and `docs/engineering/lld.md` (per-feature low-level design).
---

**Frontend:** Next.js (fixed — do not ask about frontend framework).

---

## Input

A PRD (Product Requirements Document) provided by the user — pasted text, a file path, or an uploaded document.

---

## Steps

1. **Analyze** the PRD — extract functional requirements, non-functional requirements, and gaps.
2. **Generate** `docs/engineering/hld.md` (high-level design with system architecture).
3. **Generate** `docs/engineering/lld.md` (one detailed spec block per feature: user flow, DB schema, DB tasks, API routes, state management, component spec, design, edge cases).

Resolve only architectural decisions that genuinely block progress; otherwise use sensible defaults and document them. Do not pause for approval.

---

## Output 1: `docs/engineering/hld.md`

Write this file with these sections in order:

1. **Executive Summary** — project name, business goal, problem statement, target users, success criteria
2. **Product Scope** — in scope / out of scope / future enhancements
3. **System Architecture** — Mermaid architecture diagram (clients, Next.js frontend, backend/API layer, database, auth, AI/LLM, storage, third-party services, hosting), component responsibilities, request/data flow between layers, deployment architecture, and key architectural decisions with rationale
4. **User Personas** — user types, responsibilities, permissions, primary workflows
5. **User Flows** — every major journey (signup, login, dashboard, AI chat, file upload, search, payments, admin) using the format:
   ```
   User Action → Frontend Behavior → Backend Processing → Database Interaction → System Response
   ```
6. **Frontend Architecture** — Next.js stack (UI lib, state management, routing strategy), UX states (loading/empty/error/responsive/a11y), page and component hierarchy
7. **Backend Architecture** — stack, core systems (auth, authz, business logic, validation, middleware, error handling), service interaction diagram
8. **Database Design and schema** — per table: purpose, columns + types, relationships, constraints, indexes
9. **AI Architecture** *(only if AI features exist)* — LLM provider, model, prompt strategy, context/memory, token limits, rate limiting, cost controls, fallback
10. **API Specification** — per endpoint: method, path, purpose, auth required, request schema, response schema, validation rules, error responses
11. **Feature Breakdown** — Phase 1 (MVP), Phase 2, Phase 3 — each with: feature description, acceptance criteria, dependencies
12. **Folder Structure** — production-ready directory layout with purpose annotations
13. **Naming Conventions** — files, folders, components, hooks, services, APIs, DB tables, env vars, config files — with examples
14. **Testing Strategy** — unit, integration, and E2E with recommended frameworks and coverage targets
15. **Specs to Implementation Mapping** — for each spec, list the corresponding implementation files and the full flow from spec to code

---

## Output 2: `docs/engineering/lld.md`

One detailed block per feature, each containing: user flow, DB schema, DB tasks, API routes, state management, component spec, design, and edge cases.

---

## Requirements

- No vague statements — every section must be concrete and actionable
- Include Mermaid or ASCII diagrams where architecture benefits from visual representation
- `hld.md` and `lld.md` are the authoritative references for later stages; do not stop for approval after generating them

---


