# TODOs

## Done

- [x] Import a GitHub Actions workflow, a GitLab CI file, or a declarative Jenkinsfile by uploading the file or choosing a local checkout. Capabilities are left blank.

## Open

- [ ] Remember the file name after the first save, and write the next save to that same file.
- [x] Confirm a clear, a template reload, or a load that would drop unsaved work. Keep the prompt short so the common path stays fast.
- [ ] Find more open-source or public pipeline examples to import, or to add under `reference/`.
- [ ] Export to a shared drive (Google Drive, OneDrive, etc.)
- [ ] Add support to identify context, and render a context view
- [ ] Evaluate Fork stage type (2+ parallel branches) if needed beyond parallel stage tasks
- [ ] Export to PDF
- [ ] Suggest LaunchDarkly capabilities for an existing pipeline. Customers may arrive with a standard CI/CD model and no LaunchDarkly awareness, so bento should propose where capabilities fit.
- [ ] Evaluate fine-grained LaunchDarkly governance concepts (teams, roles, API tokens, and flag lifecycle policies) — deferred until we decide whether they belong on pipeline diagrams.
- [ ] Evaluate what it means to run in a cloud environment with respect to Ollama (not likely) and AWS Bedrock + Anthropic keys. Increased usage is the real driver for running 24/7.
- [x] Evaluate what we require to run as a local service on Linux (`systemctl` / user service). See `scripts/install-service.sh`, `scripts/deploy.sh`, and README.
- [ ] Consider running as a local service on macOS (`launchd` / `launchctl`), analogous to Linux systemd.
- [ ] Add an MCP integration from the application into Glean so bento can pull account/POV context directly and eliminate today’s cut-and-paste workflow.
- [x] Linux package/deploy scripts for the systemd service layout (`scripts/build.sh`, `scripts/deploy.sh`, `scripts/install-service.sh`). macOS `launchd` packaging still open (see below).
- [x] Migrate About versioning from git SHA to npm semver (`npm version`); show `package.json` version as primary and keep SHA as build metadata. See README “Versioning”.

## Won't do

- [x] ~~Enhanced file load with a project browser (per-customer folders).~~ Superseded by per-user Library + icons under `BENTO_DATA_DIR/users/<id>/`.

## Product direction

North star: a cloud-hosted multi-user service. Near-term work should head that way—local user services and containers are stepping stones, not a different product. Prefer a configurable data directory, port, and env secrets over hard-coded host paths in app code.

### Multi-user and login

- [x] **Multi-user phase 1 (independent work).** Same bento instance serves two or more people. Each user has their own identity, diagrams, and prefs. Primary mode is independent work—not live co-editing.
  - **Ownership:** diagrams a user creates are available to that user only. Sharing options come later (separate discussion)—not part of phase 1.
  - **Preferences:** each user has preferences specific to them (UI, chat model, etc.) via `settings.json`.
  - User home: `BENTO_DATA_DIR/users/<userId>/` (library, icons, ui.json, settings.json, recents.json).
  - Recents are per-user library pointers (not browser localStorage diagram blobs).
  - Solo use is expected for now; teammate traffic can wait.
- [x] **Login (local) as the phase-1 gate.** Session/login so the shared app can tell users apart before any IdP.
  - Local username/password with Admin/User roles; bootstrap/recover admin `marco` via `BENTO_ADMIN_PASSWORD`.
  - HTTP-only cookie sessions under `BENTO_DATA_DIR` (`users.json` / `sessions.json`).
  - Admin Users UI: add / delete / change role / reset password.
  - [ ] Paginate the Settings **Users** list when there are more than N users. N=7.
  - Still open: invite codes; IdP (Google/Okta) remains aspirational below.
  - Do not block phase 1 on Google/Okta.
- [ ] **Authentication (aspirational).** After local login works, add Google and/or Okta (or similar) as the production IdP path.
- [ ] **Multi-user phase 2 (shared diagram).** Later: two people on one diagram with separate views (selection, drawer, zoom). Depends on phase 1 identity and server-backed storage. Defer protocol/conflict design until phase 1 is real.

### Chrome (menus, then toolbar)

- [x] **Menu system pass 1 (traditional menus).** Replace the ad-hoc topbar Load / Clear / Save / Export cluster with a normal menu bar.
  - File: Open, Recents, From Template, Import, Save JSON, Export SVG/HTML, Clear Canvas.
  - View: Zoom In / Zoom Out / Fit to Width / Fit to Screen; Show/Hide inspector panel (also edge chevron on the drawer).
  - Help: **About** modal (removed from the inspector drawer).
  - User menu (username): Settings placeholder (personal prefs / about me—later); Log out.
  - View overlay toggles (pillars + Key people / Citations / Feedback Loops) live under **View** as checkable items (toolbar cluster later).
  - Validate this with real use before adding an icon toolbar.
- [x] **Zoom keyboard shortcuts.** Ctrl/Cmd + / − / 0 / 1 → zoom in / out / fit width / fit screen (skipped while typing in inputs).
- [x] **Icon toolbar pass 2.** Compact toolbar of frequent actions (icons + a few dropdowns)—not a second home for stage/task editing (drawer keeps that).
  - View overlay cluster: pillars + Key people / Citations / Feedback Loops as icon toggles under the menu bar (initials FM/AM/RA/KP; View menu stays in sync).
  - File/zoom/panel chrome stay in the menu bar for now (no duplicate icon row).
  - Do not migrate Diagram / Stage & Tasks / Library / Chat forms into the toolbar. Drawer stays the editor.

### Workspace and storage

- [x] **Server-backed workspace (phase 1).** Treat the server as system of record for Save / Library / Recents.
  - Configurable root (`BENTO_DATA_DIR`, default `.bento`).
  - Per-user diagram library + Recents pointers + settings under `users/<id>/`.
  - File → Open… remains an external import bridge; SVG/HTML export unchanged.
  - Still open: remember-filename polish after first save.

### Deploy ladder (local → container → cloud)

- [ ] **Local user service.** Linux systemd path is in place (`scripts/install-service.sh` / `deploy.sh`). macOS `launchd` / `launchctl` still to do.
- [ ] **Containerize the same runtime.** Image + volume for the data dir + health/port; no macOS-only assumptions in the app.
- [ ] **Cloud-deployed instance (long-term).** Cluster or cloud VM/service; build-and-deploy artifacts evolve from the Linux service scripts. Related: cloud LLM keys evaluation under **Open**.
- [ ] **Path check.** New features should not fight this ladder (e.g. do not require a browser-only filesystem for core save/load once server storage exists).
- [ ] **macOS launchd packaging.** Mirror the Linux install/deploy scripts for a user or system LaunchAgent/Daemon.
