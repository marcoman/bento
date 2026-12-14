export interface SamplePrompt {
  id: string;
  label: string;
  /** Folder under reference/, when this prompt belongs to a pinned example. */
  reference?: string;
  text: string;
}

/**
 * Prompts a new user can drop into chat.
 * The four reference folders keep the same text in PROMPT.
 */
export const SAMPLE_PROMPTS: readonly SamplePrompt[] = [
  {
    id: 'five-stages',
    label: 'Five stages',
    text: 'Build a 5 stage pipeline named code, build/test, deploy, release, monitor. For code, Python and Node with GitHub PRs. Use GitHub Actions in build/test for containerized microservices. Deploy with Helm and Terraform to AWS. Monitor with Grafana. Explore Feature Flags, Observability, and Release Autopilot as aspirational, and Experimentation as not in scope for prod.',
  },
  {
    id: 'gitlab-auto-devops',
    label: 'Auto DevOps',
    reference: 'gitlab-auto-devops',
    text: 'Build a GitLab Auto DevOps pipeline. Stages, in order: build, test, deploy, review, DAST, staging, canary, production, incremental rollout at 10%, 25%, 50%, and 100%, performance, and cleanup. Checkout is implicit. Build a container, run the tests, and deploy with Helm to Kubernetes. Review apps come and go with the branch. Performance is the monitoring step inside the pipeline, with browser and load tests. Cleanup retires the review app. Use GitLab, Docker, Kubernetes, and Helm. Treat canary and the rollout stages as Release Autopilot, and mark flag cleanup on the cleanup stage as next.',
  },
  {
    id: 'tydukes-coding-style-guide',
    label: 'Validate to monitor',
    reference: 'tydukes-coding-style-guide',
    text: 'Build a GitLab pipeline with stages validate, test, build, security, deploy to staging, smoke test, deploy to production, and monitor. Validate lints the frontend and the backend. Test both. Build the frontend and a backend image. Security runs SAST, dependency scanning, container scanning, and secret detection. Deploy to staging, smoke-test it, then a manual production deploy. The monitor stage runs k6 against production, is manual, and is allowed to fail. Use GitLab, Docker, and AWS. Mark Observability on monitor as next, and Release Autopilot on the production deploy as a POV that has not started.',
  },
  {
    id: 'debarpan-ci-cd',
    label: 'Gate before production',
    reference: 'debarpan-ci-cd',
    text: 'Build a GitHub Actions delivery pipeline. Start with CI for build and test, then build and push the image, deploy to staging, run DAST, stop on a manual approval stage, and deploy to production. After production add a monitor stage for health checks and synthetic tests, then version, release, and a periodic image scan. Use GitHub and Docker. The approval stage sits between DAST and production. Mark Feature Management on the production deploy as current, and Experimentation as not in scope.',
  },
  {
    id: 'naveed-cicd-pipeline',
    label: 'Quality to production',
    reference: 'naveed-cicd-pipeline',
    text: 'Build a GitHub Actions pipeline for a Node API with Postgres. Stages, in order: code quality, security scan, unit tests, Docker build, integration tests, k6 performance tests, staging deploy, then production. Leave monitoring off the stage list. Note CloudWatch on the production stage, because the watch happens after the pipeline. Use GitHub, Node, Docker, Postgres, and AWS. Mark Observability as future.',
  },
];
