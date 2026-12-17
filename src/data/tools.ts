import type { PipelineFormat } from '../import/types';

export interface ToolDef {
  id: string;
  name: string;
  file: string;
  // TODO: A tool can belong to more than one type (language, cloud, registry, deploy).
  // Leave the picker alphabetical until those types exist. Do not invent one type per tool.
}

/**
 * Catalog order is the left-to-right order on a stage.
 * LaunchDarkly leads, then pipeline marks, then the shell, then build tools.
 */
export const TOOLS: readonly ToolDef[] = [
  { id: 'launchdarkly', name: 'LaunchDarkly', file: 'osmo.png' },
  { id: 'github', name: 'GitHub', file: 'github.svg' },
  { id: 'gitlab', name: 'GitLab', file: 'gitlab.svg' },
  { id: 'jenkins', name: 'Jenkins', file: 'jenkins.svg' },
  { id: 'azure-devops', name: 'Azure DevOps', file: 'azure-devops.svg' },
  { id: 'circleci', name: 'CircleCI', file: 'circleci.svg' },
  { id: 'harness', name: 'Harness', file: 'harness.svg' },
  { id: 'buildkite', name: 'Buildkite', file: 'buildkite.svg' },
  { id: 'teamcity', name: 'TeamCity', file: 'teamcity.svg' },
  { id: 'tekton', name: 'Tekton', file: 'tekton.svg' },
  { id: 'shell', name: 'Shell', file: 'shell.svg' },
  { id: 'cli', name: 'CLI', file: 'cli.svg' },
  { id: 'git', name: 'Git', file: 'git.svg' },
  { id: 'maven', name: 'Maven', file: 'maven.svg' },
  { id: 'gradle', name: 'Gradle', file: 'gradle.svg' },
  { id: 'npm', name: 'npm', file: 'npm.svg' },
  { id: 'java', name: 'Java', file: 'java.svg' },
  { id: 'python', name: 'Python', file: 'python.svg' },
  { id: 'node', name: 'Node.js', file: 'node.svg' },
  { id: 'dotnet', name: '.NET', file: 'dotnet.svg' },
  { id: 'go', name: 'Go', file: 'go.svg' },
  { id: 'rust', name: 'Rust', file: 'rust.svg' },
  { id: 'ruby', name: 'Ruby', file: 'ruby.svg' },
  { id: 'swift', name: 'Swift', file: 'swift.svg' },
  { id: 'kotlin', name: 'Kotlin', file: 'kotlin.svg' },
  { id: 'scala', name: 'Scala', file: 'scala.svg' },
  { id: 'php', name: 'PHP', file: 'php.svg' },
  { id: 'docker', name: 'Docker', file: 'docker.svg' },
  { id: 'kubernetes', name: 'Kubernetes', file: 'kubernetes.svg' },
  { id: 'helm', name: 'Helm', file: 'helm.svg' },
  { id: 'terraform', name: 'Terraform', file: 'terraform.svg' },
  { id: 'sentinel', name: 'Sentinel', file: 'sentinel.svg' },
  { id: 'openfeature', name: 'OpenFeature', file: 'openfeature.svg' },
  { id: 'pulumi', name: 'Pulumi', file: 'pulumi.svg' },
  { id: 'packer', name: 'Packer', file: 'packer.svg' },
  { id: 'ansible', name: 'Ansible', file: 'ansible.svg' },
  { id: 'argocd', name: 'Argo CD', file: 'argocd.svg' },
  { id: 'flux', name: 'Flux', file: 'flux.svg' },
  { id: 'spinnaker', name: 'Spinnaker', file: 'spinnaker.svg' },
  { id: 'aws', name: 'AWS', file: 'aws.svg' },
  { id: 'google-cloud', name: 'Google Cloud', file: 'google-cloud.svg' },
  { id: 'azure', name: 'Azure', file: 'azure.svg' },
  { id: 'jfrog', name: 'JFrog', file: 'jfrog.svg' },
  { id: 'sonatype', name: 'Sonatype', file: 'sonatype.svg' },
  { id: 'sonarqube', name: 'SonarQube', file: 'sonarqube.svg' },
  { id: 'snyk', name: 'Snyk', file: 'snyk.svg' },
  { id: 'trivy', name: 'Trivy', file: 'trivy.svg' },
  { id: 'vault', name: 'Vault', file: 'vault.svg' },
  { id: 'elasticsearch', name: 'Elasticsearch', file: 'elasticsearch.svg' },
  { id: 'datadog', name: 'Datadog', file: 'datadog.svg' },
  { id: 'grafana', name: 'Grafana', file: 'grafana.svg' },
  { id: 'prometheus', name: 'Prometheus', file: 'prometheus.svg' },
  { id: 'sentry', name: 'Sentry', file: 'sentry.svg' },
  { id: 'pagerduty', name: 'PagerDuty', file: 'pagerduty.svg' },
  { id: 'kafka', name: 'Kafka', file: 'kafka.svg' },
  { id: 'postgres', name: 'Postgres', file: 'postgres.svg' },
  { id: 'optimizely', name: 'Optimizely', file: 'optimizely.svg' },
  { id: 'jira', name: 'Jira', file: 'jira.svg' },
  { id: 'slack', name: 'Slack', file: 'slack.svg' },
];

export const TOOL_BY_ID: ReadonlyMap<string, ToolDef> = new Map(
  TOOLS.map((tool) => [tool.id, tool])
);

interface ToolSignal {
  id: string;
  pattern: RegExp;
  also?: readonly string[];
}

const SIGNALS: readonly ToolSignal[] = [
  { id: 'launchdarkly', pattern: /\b(launchdarkly|ld-find-code-refs)\b/i },
  { id: 'github', pattern: /\bgithub\b/i },
  { id: 'gitlab', pattern: /\bgitlab\b/i },
  { id: 'jenkins', pattern: /\bjenkins\b/i },
  { id: 'azure-devops', pattern: /\b(azure[-\s]?devops|azdo)\b/i },
  { id: 'circleci', pattern: /\bcircleci\b/i },
  { id: 'harness', pattern: /\bharness\b/i },
  { id: 'buildkite', pattern: /\bbuildkite\b/i },
  { id: 'teamcity', pattern: /\bteamcity\b/i },
  { id: 'tekton', pattern: /\btekton\b/i },
  { id: 'git', pattern: /\bgit\b|actions\/checkout\b/i },
  { id: 'maven', pattern: /\b(mvn|mvnw|maven)\b/i, also: ['java'] },
  { id: 'gradle', pattern: /\b(gradle|gradlew)\b/i, also: ['java'] },
  { id: 'npm', pattern: /\b(npm|pnpm|yarn)\b/i, also: ['node'] },
  { id: 'java', pattern: /\b(java|javac|openjdk)\b/i },
  { id: 'python', pattern: /\b(python3?|pip3?|pytest|poetry|pipenv|tox)\b/i },
  { id: 'node', pattern: /\b(node|nodejs)\b/i },
  { id: 'dotnet', pattern: /\b(dotnet|nuget|msbuild)\b/i },
  { id: 'go', pattern: /(^|[^\w])go(?=[\s/@.]|$)|golang\b|actions\/setup-go\b/i },
  { id: 'rust', pattern: /\b(rustc|cargo|rust)\b/i },
  { id: 'ruby', pattern: /\b(ruby|bundle|bundler|rake)\b/i },
  { id: 'swift', pattern: /\b(swift|swiftc|xcodebuild)\b/i },
  { id: 'kotlin', pattern: /\b(kotlin|kotlinc)\b|\.kts\b/i },
  { id: 'scala', pattern: /\b(scala|scalac|sbt)\b/i },
  { id: 'php', pattern: /\b(php|composer)\b/i },
  { id: 'docker', pattern: /\b(docker|dockerfile|podman)\b/i },
  { id: 'kubernetes', pattern: /\b(kubectl|kubernetes|k8s|kustomize|minikube)\b/i },
  { id: 'helm', pattern: /\bhelm\b/i, also: ['kubernetes'] },
  { id: 'terraform', pattern: /\b(terraform|terragrunt)\b/i },
  { id: 'sentinel', pattern: /\bsentinel\b/i },
  { id: 'openfeature', pattern: /\bopenfeature\b/i },
  { id: 'pulumi', pattern: /\bpulumi\b/i },
  { id: 'packer', pattern: /\bpacker\b/i },

  { id: 'ansible', pattern: /\bansible(?:-playbook)?\b/i },
  { id: 'argocd', pattern: /\b(argocd|argo-cd)\b/i },
  { id: 'flux', pattern: /\b(fluxcd|fluxctl)\b|\bflux\s+(bootstrap|install|reconcile|check)\b/i },
  { id: 'spinnaker', pattern: /\bspinnaker\b/i },
  { id: 'aws', pattern: /\b(aws|amazonaws|aws-actions)\b/i },
  { id: 'google-cloud', pattern: /\b(gcloud|gsutil|gcp|google-github-actions)\b/i },
  { id: 'azure', pattern: /(^|[^\w])az(?=[\s/@.]|$)|\bazure\b(?!\s*-?\s*devops)/i },
  { id: 'jfrog', pattern: /\b(jfrog|artifactory)\b/i },
  { id: 'sonatype', pattern: /\b(sonatype|nexus)\b/i },
  { id: 'sonarqube', pattern: /\b(sonarqube|sonar-scanner|sonar)\b/i },
  { id: 'snyk', pattern: /\bsnyk\b/i },
  { id: 'trivy', pattern: /\btrivy\b/i },
  { id: 'vault', pattern: /\bvault\b/i },
  { id: 'elasticsearch', pattern: /\belastic-?search\b/i },
  { id: 'datadog', pattern: /\b(datadog|dd-agent)\b/i },
  { id: 'grafana', pattern: /\bgrafana\b/i },
  { id: 'prometheus', pattern: /\bprometheus\b/i },
  { id: 'sentry', pattern: /\bsentry\b/i },
  { id: 'pagerduty', pattern: /\bpagerduty\b/i },
  { id: 'kafka', pattern: /\bkafka\b/i },
  { id: 'postgres', pattern: /\b(postgres(?:ql)?|psql)\b/i },
  { id: 'optimizely', pattern: /\boptimizely\b/i },
  { id: 'jira', pattern: /\bjira\b/i },
  { id: 'slack', pattern: /\bslack\b/i },
];

const SHELL_NOTE = 'Shell script.';

function toolNameKey(name: string): string {
  return name.replace(/^[^a-z0-9]+/i, '').toLocaleLowerCase();
}

/**
 * Tools for the stage picker, A–Z by name.
 * A query narrows by the display name or the id (`dotnet` finds .NET).
 * The row on the card keeps catalog order.
 */
export function toolsForPicker(query: string): ToolDef[] {
  const needle = query.trim().toLocaleLowerCase();
  const sorted = [...TOOLS].sort((a, b) =>
    toolNameKey(a.name).localeCompare(toolNameKey(b.name), undefined, { sensitivity: 'base' })
  );
  if (!needle) return sorted;
  return sorted.filter(
    (tool) =>
      tool.name.toLocaleLowerCase().includes(needle) ||
      tool.id.toLocaleLowerCase().includes(needle)
  );
}

/**
 * Public path for a catalog icon.
 * SVG marks live in reference/icons. LaunchDarkly uses the Osmo glyph
 * already served with the capability icons.
 */
export function toolIconPath(tool: ToolDef): string {
  if (tool.file.endsWith('.png')) return `/icons/${tool.file}`;
  return `/reference/icons/${tool.file}`;
}

/** Known ids, in catalog order, with duplicates removed. */
export function orderToolIds(ids: readonly string[]): string[] {
  const wanted = new Set(ids);
  return TOOLS.filter((tool) => wanted.has(tool.id)).map((tool) => tool.id);
}

/**
 * Tools named by the text, plus any ids already known (a shell step, a checkout).
 * A Maven command also selects Java. npm also selects Node. Helm also selects Kubernetes.
 */
export function matchToolIds(texts: readonly string[], seed: readonly string[] = []): string[] {
  const found = new Set(seed.filter((id) => TOOL_BY_ID.has(id)));
  const blob = texts
    .map((text) => text.trim())
    .filter(Boolean)
    .join('\n');
  if (
    blob.includes(SHELL_NOTE) ||
    /\.(sh|bash)\b/i.test(blob) ||
    /\b(bash|zsh|powershell|pwsh)\b/i.test(blob)
  ) {
    found.add('shell');
  }
  for (const signal of SIGNALS) {
    if (!signal.pattern.test(blob)) continue;
    found.add(signal.id);
    for (const also of signal.also ?? []) found.add(also);
  }
  return orderToolIds([...found]);
}

/**
 * Stage row for an import. The pipeline format is itself a tool,
 * so a GitHub stage wears GitHub plus whatever the steps run.
 */
export function stageToolIds(
  texts: readonly string[],
  extra: readonly string[],
  format: PipelineFormat
): string[] {
  return matchToolIds(texts, [format, ...extra]);
}
