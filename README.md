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

- **[nvm](https://github.com/nvm-sh/nvm)** (Node Version Manager) — same idea as Python’s `venv` / `pyenv`: pin a runtime per project instead of one global Node.
- **Node.js 22+** and **npm**. This repo pins `22` in `.nvmrc`. After `cd bento`, run `nvm use` (or `nvm install` the first time).
- Check with `node -v` — you want `v22.x`.

Chat is optional. Pick zero or more of: Ollama (local), Anthropic (cloud), Bedrock (cloud). All cloud keys stay in the **shell environment**; the browser never sees them. The Vite dev server reads `process.env` when it starts, so export vars **before** `npm run dev`, or restart after changing them.

### Install & Run

```bash
git clone <repo-url>
cd bento
nvm install    # first time: installs the version in .nvmrc
nvm use        # every session in this directory
npm install    # like pip install -r requirements.txt
export BENTO_ADMIN_PASSWORD='choose-a-strong-password'   # first boot / recovery
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`). Sign in as **`marco`** with that password. After the first successful boot, unset `BENTO_ADMIN_PASSWORD` so a leftover export does not keep resetting the admin password on every restart.

> After a `git pull`, run `npm install` again if dependencies changed (missing-module errors are usually that).

### Local login and data directory

bento uses **local username/password** accounts (IdP later). Roles are **Admin** and **User**.

| Variable | Purpose |
|----------|---------|
| `BENTO_ADMIN_PASSWORD` | On server start, if set: create or reset admin user `marco` with this password (bootstrap + forgotten-password recovery). |
| `BENTO_DATA_DIR` | Server data root (default `.bento`). Holds `users.json`, `sessions.json`, and `ui.json`. |

Recovery when you forget the admin password:

```bash
export BENTO_ADMIN_PASSWORD='new-temporary-password'
# restart npm run dev / preview
# sign in as marco, then unset BENTO_ADMIN_PASSWORD
```

Admins manage other users from the inspector **Users** tab (add, delete, change role, reset password).

### Chat: environment variables (preferred)

bento’s cloud providers are configured only by env vars in the shell that runs `npm run dev`.

| Provider | Variables | Models in the picker |
|----------|-----------|----------------------|
| Anthropic | `ANTHROPIC_API_KEY` | Claude Haiku 5.5, Sonnet 5, Sonnet 5.5 |
| Bedrock | `AWS_ACCESS_KEY_ID` (or `AWS_ACCESS_KEY`), `AWS_SECRET_ACCESS_KEY`, optional `AWS_SESSION_TOKEN`, optional `AWS_REGION` (default `us-east-1`) | Qwen3 32B, Qwen3 Coder 30B |

Example (Anthropic):

```bash
export ANTHROPIC_API_KEY=sk-ant-...
npm run dev
```

Example (Bedrock with long-lived keys — the usual model):

```bash
export AWS_ACCESS_KEY_ID=...
export AWS_SECRET_ACCESS_KEY=...
# optional: export AWS_REGION=us-east-1
npm run dev
```

You can put stable exports in `~/.zshrc`. Open the **Chat** tab, pick a model, and describe the pipeline. Changes auto-apply with **Undo change**.

### Chat: Bedrock via SSO (fills the same env vars)

Some hosts do not use long-lived access keys. On those machines, AWS SSO is only a way to **populate the same Bedrock env vars** before you start the app. Prefer that mental model over teaching the app about profiles.

1. Keep `AWS_PROFILE` in `~/.zshrc` if you like (constant for your account).
2. Source the helper in the same shell you will use for Vite:

```bash
source scripts/aws-bedrock-env.zsh --login   # browser SSO once / after expiry
source scripts/aws-bedrock-env.zsh           # refresh temps into the shell
npm run dev
```

That runs `aws configure export-credentials --format env` under the hood and sets `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, and `AWS_SESSION_TOKEN`. Temps expire; re-source (and `--login` if SSO expired) when Bedrock calls fail.

Optional aliases (path adjusted to your clone):

```bash
alias bedrock-env='source ~/code/bento/scripts/aws-bedrock-env.zsh'
alias bedrock-login='source ~/code/bento/scripts/aws-bedrock-env.zsh --login'
```

### Chat: Ollama (local, optional)

1. Install and start [Ollama](https://ollama.com/): `ollama serve`
2. Pull a chat model: `ollama pull qwen2.5:7b`
3. Restart or start `npm run dev`; local models appear in the Chat picker alongside any cloud providers whose env vars are set.

### Other Commands

- `npm run build` — Type-check and build the production bundle into `dist/`
- `npm run preview` — Preview the production build locally
- `npm test` — Run the Vitest test suite (pipeline importers & fixtures)

## Stack

- **Node + TypeScript** (single language across the app, interactive canvas, drag-to-reorder, and SVG export in the browser).

## Versioning

The **About** drawer tab shows the product version as a **short git SHA** baked in at `npm run dev` / `npm run build` (plus `-dirty` if the working tree had uncommitted changes). The last 10 commit subjects are embedded the same way for a scrollable changelog.

When you are ready for major/minor/patch releases:

1. Use `npm version <patch|minor|major>` so `package.json` `version` is the source of truth.
2. Show that semver string as the primary Version in About; keep the git SHA as build metadata beside it.
3. Prefer conventional commit prefixes (`feat:`, `fix:`, `doc:` / `docs:`) so the About history stays readable.

Until that migration, do not treat `package.json` `version` as the user-facing release number.

## Reference assets

`reference/feature-management/` contains the target visual style (`index.html` and its icon PNGs: `bot.png`, `chart.png`, `flag.png`, `flask.png`, `osmo.png`, `people.png`). Future reference families (e.g., `reference/agent-management/`) will live alongside it as siblings. See `DESIGN.md` for the design tokens, layout principles, and initial data model.

`reference/<project>/{github,gitlab,jenkins}/` holds unmodified pipeline files from Apache, Jenkins, and GitLab projects, plus the GitLab Auto DevOps template and the DevOps Engineering Style Guide example. Each project's `SOURCE` file pins the commit. `npm test` parses them. Two of them are expected refusals: the Jenkins core Jenkinsfile is scripted, and GitLab Runner's CI file is includes with no local jobs. `reference/debarpan-ci-cd/` and `reference/naveed-cicd-pipeline/` are pointers only. Those repos publish no license, so the workflow files were not copied.

## Roadmap / TODOs

See [TODO.md](TODO.md).
