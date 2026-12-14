# TODOs

## Done

- [x] Import a GitHub Actions workflow, a GitLab CI file, or a declarative Jenkinsfile by uploading the file or choosing a local checkout. Capabilities are left blank.

## Open

- [ ] Remember the file name after the first save, and write the next save to that same file.
- [ ] Confirm a clear, a template reload, or a load that would drop unsaved work. Keep the prompt short so the common path stays fast.
- [ ] Find more open-source or public pipeline examples to import, or to add under `reference/`.
- [ ] Export to a shared drive (Google Drive, OneDrive, etc.)
- [ ] Add support to identify context, and render a context view
- [ ] Evaluate Fork stage type (2+ parallel branches) if needed beyond parallel stage tasks
- [ ] Export to PDF
- [ ] Enhanced file load with a project browser. Organize files into projects per customer, with each customer's icons and assets stored in that customer's folder.
- [ ] Suggest LaunchDarkly capabilities for an existing pipeline. Customers may arrive with a standard CI/CD model and no LaunchDarkly awareness, so bento should propose where capabilities fit.
- [ ] Evaluate fine-grained LaunchDarkly governance concepts (teams, roles, API tokens, and flag lifecycle policies) — deferred until we decide whether they belong on pipeline diagrams.
- [ ] Evaluate what it means to run in a cloud environment with respect to Ollama (not likely) and AWS Bedrock + Anthropic keys. Increased usage is the real driver for running 24/7.
- [ ] Evaluate what we require to run as a local service on Linux (`systemctl` / user service).
- [ ] Consider running as a local service on macOS (`launchd` / `launchctl`), analogous to Linux systemd.
- [ ] Add an MCP integration from the application into Glean so bento can pull account/POV context directly and eliminate today’s cut-and-paste workflow.
- [ ] Create `build-and-deploy.sh` scripts to package the solution into the respective service layout (`systemctl` on Linux, `launchd` on macOS). Very likely a user service.
