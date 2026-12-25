# SlidePilot — Tech Slide Studio for Anna

> Turn RFCs, specs, and code into stage-ready technical slide decks on the [Anna](https://staging.anna.partners) platform.

## Overview

**SlidePilot** is an AI-native Anna App (`schema: 4` static SPA) built specifically for engineers, architects, and technical product managers. Unlike general-purpose slide generators, SlidePilot treats slides as structured engineering data:

- **Local Multi-Format Document Import (0 CU)**: Drag-and-drop or upload `.pdf`, `.docx`, `.pptx`, `.md`, `.txt`, `.html`, or source code files directly in the browser (powered by lazy-loaded `pdfjs-dist` without external workers/CDNs and `jszip`), with smart head+tail truncation to keep CU usage tight.
- **Two-Stage Controllable AI Workflow**: Generate & edit a structured outline first, then stream typed Slide JSON with transparent CU usage telemetry.
- **8 Layouts + Manual Studio Mode**: 7 engineering-first structured layouts (Cover, Bullets, Mermaid Architecture/Sequence Diagrams, Syntax-Highlighted Code & Diff, KPI Metrics, Trade-off Comparison, Timeline) **plus** an interactive `freeform` canvas (drag, resize, layer ordering, local image upload, blank deck creation, and double-click inline text editing on stage).
- **Zero-Backend Anna Host API Architecture**: Runs directly on Anna's `llm.*`, `storage.*` (APS), `files.*`, `share.*`, and optional on-demand `image.*` — zero external servers or API keys required.
- **Multi-Format Output**: Fullscreen Presenter Mode (with speaker notes & pacing timer), editable native `.pptx` export (`pptxgenjs` + 2x rasterized Mermaid diagrams), and one-click public share links (`anna.share.publish`).

## Documentation

| Document | Purpose |
| --- | --- |
| [docs/PRD.md](./docs/PRD.md) | Product goals, JD alignment, target users, feature matrix (P0/P1/P2), and stage acceptance criteria |
| [docs/SPEC.md](./docs/SPEC.md) | System architecture, Slide JSON & Zod schema, Prompt Workflow, Host API contracts, PPTX/Share pipelines, and test plan |
| [docs/DESIGN.md](./docs/DESIGN.md) | Visual design system, 5 theme palettes, 7 slide layout wireframes (`1280×720`), CSP constraints, and Claude frontend handoff brief |
| [AGENTS.md](./AGENTS.md) | Multi-agent collaboration rules, 250 CU cost guardrails, Git conventions, and Phase 0–5 acceptance gates |

## Quick Start (Zero CU Cost)

```bash
# 1. Install dependencies
npm install

# 2. Run unit & bundle tests (0 CU)
npm test

# 3. Build static SPA into ./bundle and run local Anna harness with mock LLM (0 CU)
npm run build
npm run anna:dev:mock
```

> See [AGENTS.md](./AGENTS.md) for staging login, real-LLM smoke test limits, and release checklist.
