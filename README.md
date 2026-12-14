# bento

An opinionated interactive diagram assembler for mapping software delivery workflows and overlaying where LaunchDarkly fits in.

## What it does

`bento` guides a user to build a clean, consistent workflow diagram in the style of `reference/feature-management/index.html` — not a freeform whiteboard, and not a generic flowchart tool.

- **Stages:** Add one or more stages with a name and short description.
- **Tasks:** Add one or more tasks (activities) within each stage.
- **LaunchDarkly overlay:** Map public LaunchDarkly capabilities onto the stages and tasks so the reader sees which control LaunchDarkly owns at each step.
- **Template library:** Start from pre-built templates for whole diagrams (e.g., CI/CD pipeline), individual stages, and tasks.
- **Reorder:** Adjust stage and task order directly on the canvas.
- **Export:** Produce a diagram matching the reference visual system (SVG / HTML / PNG).

## Getting Started

### Prerequisites

- **Node.js 20+** and **npm** (`node -v` to check)
- *(Optional)* **[Ollama](https://ollama.com/)** if you want to use the **Chat** tab with a local LLM

### Install & Run

```bash
git clone <repo-url>
cd bento
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

> **Note:** After a `git pull`, run `npm install` again if dependencies changed.

### Using the Chat Tab (Optional, Local LLM via Ollama)

1. Start Ollama locally:
   ```bash
   ollama serve
   ```
2. Pull a chat-capable model (for example `qwen2.5:7b` or `llama3.1:8b`):
   ```bash
   ollama pull qwen2.5:7b
   ```
3. Open the **Chat** tab in the right-hand inspector panel, pick your model, and describe your pipeline or follow-up edits. Every change auto-applies with a 1-click **Undo change** button.

### Other Commands

- `npm run build` — Type-check and build the production bundle into `dist/`
- `npm run preview` — Preview the production build locally
- `npm test` — Run the Vitest test suite (pipeline importers & fixtures)

## Stack

- **Node + TypeScript** (single language across the app, interactive canvas, drag-to-reorder, and SVG export in the browser).

## Reference assets

`reference/feature-management/` contains the target visual style (`index.html` and its icon PNGs: `bot.png`, `chart.png`, `flag.png`, `flask.png`, `osmo.png`, `people.png`). Future reference families (e.g., `reference/agent-management/`) will live alongside it as siblings. See `DESIGN.md` for the design tokens, layout principles, and initial data model.

`reference/<project>/{github,gitlab,jenkins}/` holds unmodified pipeline files from Apache, Jenkins, and GitLab projects, pinned in each project's `SOURCE` file. `npm test` parses them. Two of them are expected refusals: the Jenkins core Jenkinsfile is scripted, and GitLab Runner's CI file is includes with no local jobs.

## Roadmap / TODOs

- Import a GitHub Actions workflow, a GitLab CI file, or a declarative Jenkinsfile by uploading the file or choosing a local checkout. Capabilities are left blank.
- TODO: Export to a shared drive (Google Drive, OneDrive, etc.)
- TODO: Add support to identify context, and render a context view
- TODO: Evaluate Fork stage type (2+ parallel branches) if needed beyond parallel stage tasks
- TODO: Export to PDF
- TODO: Enhanced file load with a project browser. Organize files into projects per customer, with each customer's icons and assets stored in that customer's folder.
- TODO: Suggest LaunchDarkly capabilities for an existing pipeline. Customers may arrive with a standard CI/CD model and no LaunchDarkly awareness, so bento should propose where capabilities fit.
- TODO: Evaluate fine-grained LaunchDarkly governance concepts (teams, roles, API tokens, and flag lifecycle policies) — deferred until we decide whether they belong on pipeline diagrams.
