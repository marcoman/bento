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

## Stack

- **Node + TypeScript** (single language across the app, interactive canvas, drag-to-reorder, and SVG export in the browser).

## Reference assets

`reference/feature-management/` contains the target visual style (`index.html` and its icon PNGs: `bot.png`, `chart.png`, `flag.png`, `flask.png`, `osmo.png`, `people.png`). Future reference families (e.g., `reference/agent-management/`) will live alongside it as siblings. See `DESIGN.md` for the design tokens, layout principles, and initial data model.

## Roadmap / TODOs

- TODO: Add something to absorb a GitHub Actions pipeline
- TODO: Add a Jenkinsfile import
- TODO: Add a GitLab import
- TODO: Export to a shared drive (Google Drive, OneDrive, etc.)
- TODO: Add support to identify context, and render a context view
- TODO: Evaluate Fork stage type (2+ parallel branches) if needed beyond parallel stage tasks
