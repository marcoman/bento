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

**File → Save** writes the current diagram into your workspace library. **File → Library…** lists **Mine**, **Shared**, and **Templates**. Template cards are named `Template: …`. Click a card to preview, then **Open**. Opening a template starts a new unsaved diagram. **File → Share** copies a saved diagram, and its icon, into the shared library. A non-empty canvas asks before a load replaces it. **File → Open…** still loads an external `.bento.json` file. Upload a company logo once; it stays in your `icons/` folder for the next diagram.

> After a `git pull`, run `npm install` again if dependencies changed (missing-module errors are usually that).

### Local login and data directory

bento uses **local username/password** accounts (IdP later). Roles are **Admin** and **User**.

| Variable | Purpose |
|----------|---------|
| `BENTO_ADMIN_PASSWORD` | On server start, if set: create or reset admin user `marco` with this password (bootstrap + forgotten-password recovery). |
| `BENTO_DATA_DIR` | Server data root (default `.bento`). Holds `users.json`, `sessions.json`, `users/<id>/` (library, icons, ui.json, settings.json, recents.json), and `shared/`. |

Recovery when you forget the admin password:

```bash
export BENTO_ADMIN_PASSWORD='new-temporary-password'
# restart npm run dev / preview
# sign in as marco, then unset BENTO_ADMIN_PASSWORD
```

Open **Settings…** from the account menu. Each user can save a light/dark preference (the canvas does not change yet), the chat language model, and whether chat writes transcripts. Admins also get a **Users** tab: add, delete, change role, reset password, and see each account’s successful login count.

### Chat: environment variables (preferred)

bento’s cloud providers are configured only by env vars in the shell that runs `npm run dev`.

| Provider | Variables | Models in Settings |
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

You can put stable exports in `~/.zshrc`. Pick a model in **Settings…**, then open the **Chat** tab and describe the pipeline. Changes auto-apply with **Undo change**.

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
3. Restart or start `npm run dev`; local models appear in the Settings model list alongside any cloud providers whose env vars are set.

### Other Commands

- `npm run build` — Type-check and build the production bundle into `dist/`
- `npm run preview` — Preview the production build locally
- `npm start` — Serve the production build and the same APIs as `npm run dev`
- `npm test` — Run the Vitest test suite (pipeline importers & fixtures)

### Ubuntu system service

Two owners. Your user owns the git checkout and runs the build. The system user `bento` owns `/opt/bento` and runs the service. Autotrade is different: that process still runs as `marco`, and `/opt/autotrade` is owned by `marco`.

```text
/opt/bento/                 # owned by bento:bento
  bin/bento                 # start script
  node/                     # Node 22 copied at deploy time
  app/                      # built UI, server, production node_modules
  data/                     # users, sessions, per-user workspaces, shared/
  logs/                     # llm-perf.jsonl and llm-transcripts.jsonl
  bento.env                 # port, paths, admin bootstrap, API keys. Mode 600.
```

The unit is `/etc/systemd/system/bento.service`. It starts on boot with no login. macOS launchd is the same layout later, with a different service file.

Build as yourself. Deploy with `sudo`. `deploy.sh` refuses to run as a normal user, because it writes `/opt/bento` and restarts a system service.

```bash
./scripts/build.sh
sudo BENTO_NODE="$(command -v node)" ./scripts/install-service.sh    # once
sudo BENTO_NODE="$(command -v node)" ./scripts/deploy.sh
```

`sudo` does not load nvm. `BENTO_NODE` passes the Node 22 binary from your shell. Deploy copies that Node tree into `/opt/bento/node`, because `bento` cannot execute a binary under your home directory.

Do not run `./scripts/build.sh` with `sudo`. That leaves `node_modules` and `dist` owned by root, and the next build as yourself fails with `EACCES`. If that already happened:

```bash
sudo chown -R "$USER:$USER" node_modules dist
```

Open `http://<host>:8788/`. Sign in as `marco`. The first install writes the password into `/opt/bento/bento.env`. That file is mode 600 and owned by `bento`, so read it with `sudo`. After the first healthy start, deploy removes `BENTO_ADMIN_PASSWORD` so a restart does not reset it. To recover a forgotten password, put that line back with `sudoedit`, restart, then remove it again.

Put `ANTHROPIC_API_KEY` or the Bedrock keys in `bento.env` and run `sudo systemctl restart bento`. The browser never sees them.

## Stack

- **Node + TypeScript** (single language across the app, interactive canvas, drag-to-reorder, and SVG export in the browser).

## Versioning

**About** shows the `package.json` version, then the short git SHA baked in at `npm run dev` / `npm run build`. A dirty tree adds `-dirty` to the SHA. The last 10 commit subjects are embedded the same way for a scrollable changelog.

1. Use `npm version <patch|minor|major>` so `package.json` `version` is the source of truth.
2. Prefer conventional commit prefixes (`feat:`, `fix:`, `doc:` / `docs:`) so the About history stays readable.

## Reference assets

`reference/feature-management/` contains the target visual style (`index.html` and its icon PNGs: `bot.png`, `chart.png`, `flag.png`, `flask.png`, `osmo.png`, `people.png`). Future reference families (e.g., `reference/agent-management/`) will live alongside it as siblings. See `DESIGN.md` for the design tokens, layout principles, and initial data model.

`reference/<project>/{github,gitlab,jenkins}/` holds unmodified pipeline files from Apache, Jenkins, and GitLab projects, plus the GitLab Auto DevOps template and the DevOps Engineering Style Guide example. Each project's `SOURCE` file pins the commit. `npm test` parses them. Two of them are expected refusals: the Jenkins core Jenkinsfile is scripted, and GitLab Runner's CI file is includes with no local jobs. `reference/debarpan-ci-cd/` and `reference/naveed-cicd-pipeline/` are pointers only. Those repos publish no license, so the workflow files were not copied.

## Roadmap / TODOs

See [TODO.md](TODO.md).
