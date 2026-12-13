import { AccountTeam, Person, PipelineTemplate, StageTemplate, TaskTemplate, emptyAccountTeam } from '../types';

/** Names offered on a fresh template. The diagram can add and remove its own. */
export const STARTER_PEOPLE: Person[] = [
  { id: 'person-engineer', label: 'Engineer' },
  { id: 'person-qa', label: 'QA' },
  { id: 'person-sre', label: 'SRE' },
  { id: 'person-product', label: 'Product' },
  { id: 'person-platform', label: 'Platform' },
];

function starterPeople(): Person[] {
  return STARTER_PEOPLE.map((person) => ({ ...person }));
}

function blankAccountTeam(): AccountTeam {
  return emptyAccountTeam();
}

export function makeId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export const PIPELINE_TEMPLATES: PipelineTemplate[] = [
  {
    id: 'cicd-reference',
    name: 'LaunchDarkly & CI/CD Pipeline (Reference)',
    description: 'Five-stage delivery flow from pull request to retired flag.',
    diagram: {
      schemaVersion: 1,
      eyebrow: 'LaunchDarkly',
      title: 'LaunchDarkly and your CI/CD Pipeline',
      lede: 'Five stages, from a pull request to a retired flag, and the LaunchDarkly capability that owns the control each one hides.',
      accountTeam: blankAccountTeam(),
      feedbackLoopCaption:
        "Auto-cleanup opens a pull request to remove the retired flag. The pipeline's own feedback loop, and the only arrow that runs backwards.",
      feedbackLoops: [
        {
          id: 'loop-cleanup',
          fromStageId: 'stage-monitor',
          toStageId: 'stage-code',
          label:
            "Auto-cleanup opens a pull request to remove the retired flag. The pipeline's own feedback loop, and the only arrow that runs backwards.",
        },
      ],
      tags: [
        { id: 'tag-eng', label: 'Engineering' },
        { id: 'tag-platform', label: 'Platform / SRE' },
        { id: 'tag-product', label: 'Product' },
        { id: 'tag-qa', label: 'QA' },
      ],
      people: starterPeople(),
      options: {
        showPeople: false,
        showCitations: true,
        showFeedbackLoop: true,
        stagesPerRow: null,
        enabledPillars: {
          'feature-management': true,
          'agent-management': true,
          'release-autopilot': true,
        },
      },
      stages: [
        {
          id: 'stage-code',
          title: 'Code',
          description: 'An engineer or an agent opens a pull request.',
          owner: 'Feature Engineer',
          beneficiary: 'Product Team',
          capabilities: ['feature-management', 'release-autopilot'],
          capabilityCitations: {
            'feature-management': ['tag-eng'],
          },
          tasks: [
            {
              id: 'task-specify',
              title: 'Specify the change',
              description: 'Turn the intent into a spec with an agent, before any code is written.',
              owner: 'Engineer',
              beneficiary: 'Product',
              capabilities: ['agent-management'],
            },
            {
              id: 'task-write',
              title: 'Write code',
              description: 'Implement the spec with an agent.',
              owner: 'Engineer',
              beneficiary: 'Product Team',
              capabilities: ['agent-management'],
            },
            {
              id: 'task-pr',
              title: 'Open pull request',
              description: 'Wrap new behavior behind a feature flag.',
              owner: 'Engineer',
              beneficiary: 'Code Reviewers',
              capabilities: ['feature-management'],
            },
          ],
        },
        {
          id: 'stage-build',
          title: 'Build/Test',
          description: 'One artifact, tested. Nothing environment-specific inside.',
          owner: 'CI Pipeline',
          beneficiary: 'Engineering',
          capabilities: ['feature-management', 'experimentation'],
          tasks: [
            {
              id: 'task-tests',
              title: 'Automated tests',
              description: 'Cover unit, regression, integration, and flag variations.',
              owner: 'CI Pipeline',
              beneficiary: 'Engineering',
              capabilities: ['feature-management'],
            },
            {
              id: 'task-appsec',
              title: 'AppSec scan',
              description: 'Scan the change for vulnerabilities before it is promoted.',
              owner: 'CI Pipeline',
              beneficiary: 'Security',
              capabilities: [],
            },
            {
              id: 'task-artifact',
              title: 'Build immutable artifact',
              description: 'Package one artifact. Nothing environment-specific inside.',
              owner: 'CI Runner',
              beneficiary: 'QA & Release',
              capabilities: ['feature-management'],
            },
          ],
        },
        {
          id: 'stage-deploy',
          title: 'Deploy',
          description: 'The flag exists first. The artifact lands dark.',
          owner: 'Platform / SRE',
          beneficiary: 'Operations',
          capabilities: ['feature-management'],
          tasks: [
            {
              id: 'task-dark',
              title: 'Deploy dark to prod',
              description: 'Ship code with flag off until ready to release.',
              owner: 'Release Bot',
              beneficiary: 'SRE',
              capabilities: ['feature-management'],
            },
          ],
        },
        {
          id: 'stage-release',
          title: 'Release',
          description: 'Revealed in stages, watched, reversed if it regresses.',
          owner: 'Product Manager',
          beneficiary: 'End Users',
          capabilities: [
            'feature-management',
            'observability',
            'segments',
            'release-autopilot',
          ],
          capabilityCitations: {
            'feature-management': ['tag-product'],
            'release-autopilot': ['tag-platform'],
          },
          tasks: [
            {
              id: 'task-rollout',
              title: 'Guarded rollout',
              description: 'Ramp traffic by segment with automatic rollback.',
              owner: 'Release Owner',
              beneficiary: 'Customers',
              capabilities: ['segments', 'release-autopilot'],
            },
          ],
        },
        {
          id: 'stage-monitor',
          title: 'Monitor',
          description: 'Measured in production, then the flag retires.',
          owner: 'SRE / Analytics',
          beneficiary: 'Leadership & Users',
          capabilities: [
            'experimentation',
            'observability',
            'vega',
            'release-autopilot',
          ],
          tasks: [
            {
              id: 'task-retire',
              title: 'Measure & retire flag',
              description: 'Evaluate metrics and open cleanup PR.',
              owner: 'Vega / Engineer',
              beneficiary: 'Engineering',
              capabilities: ['observability', 'release-autopilot'],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'agent-delivery',
    name: 'AI Agent Delivery Pipeline',
    description: 'Four-stage workflow for shipping and evaluating AI agents.',
    diagram: {
      schemaVersion: 1,
      eyebrow: 'LaunchDarkly',
      title: 'Agent Management in your CI/CD Pipeline',
      lede: 'From prompt and tool definitions to guarded production evaluations, without redeploying your application.',
      accountTeam: blankAccountTeam(),
      feedbackLoopCaption:
        'Online evaluations and trace annotations feed back into the next prompt and model iteration.',
      feedbackLoops: [
        {
          id: 'loop-agent-eval',
          fromStageId: 'stage-observe',
          toStageId: 'stage-author',
          label:
            'Online evaluations and trace annotations feed back into the next prompt and model iteration.',
        },
      ],
      tags: [
        { id: 'tag-ai', label: 'AI Engineering' },
        { id: 'tag-product', label: 'Product' },
        { id: 'tag-sre', label: 'SRE / AI Ops' },
      ],
      people: starterPeople(),
      options: {
        showPeople: true,
        showCitations: true,
        showFeedbackLoop: true,
        stagesPerRow: null,
        enabledPillars: {
          'feature-management': true,
          'agent-management': true,
          'release-autopilot': true,
        },
      },
      stages: [
        {
          id: 'stage-author',
          title: 'Author',
          description: 'Define agent instructions, model choice, and tools.',
          owner: 'AI Engineer',
          beneficiary: 'Product Team',
          capabilities: ['agent-management'],
          tasks: [
            {
              id: 'task-config',
              title: 'Create agent config',
              description: 'Externalize prompts and model parameters.',
              owner: 'AI Engineer',
              beneficiary: 'App Developers',
              capabilities: ['agent-management'],
            },
          ],
        },
        {
          id: 'stage-eval',
          title: 'Evaluate',
          description: 'Score variations against datasets before rollout.',
          owner: 'ML / QA',
          beneficiary: 'AI Engineer',
          capabilities: ['agent-management', 'experimentation'],
          tasks: [
            {
              id: 'task-offline-eval',
              title: 'Run benchmark suite',
              description: 'Compare accuracy, latency, and token cost.',
              owner: 'CI Runner',
              beneficiary: 'Product Team',
              capabilities: ['agent-management'],
            },
          ],
        },
        {
          id: 'stage-rollout',
          title: 'Rollout',
          description: 'Target beta cohorts with guarded model switches.',
          owner: 'Product Manager',
          beneficiary: 'Beta Users',
          capabilities: ['agent-management', 'segments', 'release-autopilot'],
          tasks: [
            {
              id: 'task-canary',
              title: 'Canary model routing',
              description: 'Route 10% of sessions to the new variation.',
              owner: 'Release Owner',
              beneficiary: 'End Users',
              capabilities: ['segments', 'release-autopilot'],
            },
          ],
        },
        {
          id: 'stage-observe',
          title: 'Observe',
          description: 'Track traces, online judges, and cost in production.',
          owner: 'SRE / AI Ops',
          beneficiary: 'Customers',
          capabilities: ['observability', 'vega'],
          tasks: [
            {
              id: 'task-traces',
              title: 'Monitor traces & judges',
              description: 'Alert on quality regressions or latency spikes.',
              owner: 'On-Call',
              beneficiary: 'Customers',
              capabilities: ['observability', 'vega'],
            },
          ],
        },
      ],
    },
  },
  {
    id: 'minimal-3-stage',
    name: 'Minimal 3-Stage Flow',
    description: 'Clean starting point with Build, Ship, and Measure.',
    diagram: {
      schemaVersion: 1,
      eyebrow: 'LaunchDarkly',
      title: 'Your Delivery Pipeline',
      lede: 'Add stages, attach tasks, and toggle the LaunchDarkly capabilities that apply to each step.',
      accountTeam: blankAccountTeam(),
      feedbackLoopCaption:
        'Insights from production feed directly back into the next iteration.',
      feedbackLoops: [],
      tags: [
        { id: 'tag-eng', label: 'Engineering' },
        { id: 'tag-product', label: 'Product' },
      ],
      people: starterPeople(),
      options: {
        showPeople: false,
        showCitations: true,
        showFeedbackLoop: false,
        stagesPerRow: null,
        enabledPillars: {
          'feature-management': true,
          'agent-management': false,
          'release-autopilot': true,
        },
      },
      stages: [
        {
          id: 'stage-min-1',
          title: 'Build',
          description: 'Write code and package a single deployable artifact.',
          owner: 'Engineering',
          beneficiary: 'QA',
          capabilities: ['feature-management'],
          tasks: [],
        },
        {
          id: 'stage-min-2',
          title: 'Ship',
          description: 'Deploy dark and release progressively to users.',
          owner: 'Platform',
          beneficiary: 'End Users',
          capabilities: ['feature-management', 'release-autopilot'],
          tasks: [],
        },
        {
          id: 'stage-min-3',
          title: 'Measure',
          description: 'Verify impact and clean up temporary flags.',
          owner: 'Product',
          beneficiary: 'Business',
          capabilities: ['observability'],
          tasks: [],
        },
      ],
    },
  },
];

export const STAGE_TEMPLATES: StageTemplate[] = [
  {
    id: 'st-blank',
    name: 'Blank Stage',
    category: 'Starter',
    stage: {
      title: 'New Stage',
      description: '',
      owner: '',
      beneficiary: '',
      capabilities: [],
      tasks: [],
    },
  },
  {
    id: 'st-code',
    name: 'Code',
    category: 'Core CI/CD',
    stage: {
      title: 'Code',
      description: 'An engineer or an agent opens a pull request.',
      owner: 'Feature Engineer',
      beneficiary: 'Product Team',
      capabilities: ['feature-management', 'release-autopilot'],
      tasks: [
        {
          id: 'tpl-specify',
          title: 'Specify the change',
          description: 'Turn the intent into a spec with an agent, before any code is written.',
          owner: 'Engineer',
          beneficiary: 'Product',
          capabilities: ['agent-management'],
        },
        {
          id: 'tpl-write',
          title: 'Write code',
          description: 'Implement the spec with an agent.',
          owner: 'Engineer',
          beneficiary: 'Product Team',
          capabilities: ['agent-management'],
        },
        {
          id: 'tpl-pr',
          title: 'Open pull request',
          description: 'Guard new code path with a flag.',
          owner: 'Engineer',
          beneficiary: 'Reviewers',
          capabilities: ['feature-management'],
        },
      ],
    },
  },
  {
    id: 'st-build',
    name: 'Build/Test',
    category: 'Core CI/CD',
    stage: {
      title: 'Build/Test',
      description: 'One artifact, tested. Nothing environment-specific inside.',
      owner: 'CI Pipeline',
      beneficiary: 'Engineering',
      capabilities: ['feature-management', 'experimentation'],
      tasks: [
        {
          id: 'tpl-tests',
          title: 'Automated tests',
          description: 'Cover unit, regression, integration, and flag variations.',
          owner: 'CI Pipeline',
          beneficiary: 'Engineering',
          capabilities: ['feature-management'],
        },
        {
          id: 'tpl-appsec',
          title: 'AppSec scan',
          description: 'Scan the change for vulnerabilities before it is promoted.',
          owner: 'CI Pipeline',
          beneficiary: 'Security',
          capabilities: [],
        },
      ],
    },
  },
  {
    id: 'st-security',
    name: 'Security & Compliance',
    category: 'Governance',
    stage: {
      title: 'Verify',
      description: 'Policy checks, approvals, and audit trails before prod.',
      owner: 'SecOps',
      beneficiary: 'Compliance',
      capabilities: ['feature-management'],
      tasks: [
        {
          id: 'tpl-approval',
          title: 'Approval gate',
          description: 'Require sign-off for production flag changes.',
          owner: 'Change Manager',
          beneficiary: 'Auditors',
          capabilities: ['feature-management'],
        },
      ],
    },
  },
  {
    id: 'st-deploy',
    name: 'Deploy',
    category: 'Core CI/CD',
    stage: {
      title: 'Deploy',
      description: 'The flag exists first. The artifact lands dark.',
      owner: 'Platform / SRE',
      beneficiary: 'Operations',
      capabilities: ['feature-management'],
      tasks: [],
    },
  },
  {
    id: 'st-release',
    name: 'Release',
    category: 'Core CI/CD',
    stage: {
      title: 'Release',
      description: 'Revealed in stages, watched, reversed if it regresses.',
      owner: 'Product Manager',
      beneficiary: 'End Users',
      capabilities: [
        'feature-management',
        'observability',
        'segments',
        'release-autopilot',
      ],
      tasks: [],
    },
  },
  {
    id: 'st-monitor',
    name: 'Monitor',
    category: 'Core CI/CD',
    stage: {
      title: 'Monitor',
      description: 'Measured in production, then the flag retires.',
      owner: 'SRE / Analytics',
      beneficiary: 'Customers',
      capabilities: ['experimentation', 'observability', 'vega', 'release-autopilot'],
      tasks: [],
    },
  },
  {
    id: 'st-agent-eval',
    name: 'Agent Eval',
    category: 'Agent Management',
    stage: {
      title: 'Agent Eval',
      description: 'Test prompt and model variations against golden datasets.',
      owner: 'AI Engineer',
      beneficiary: 'End Users',
      capabilities: ['agent-management', 'observability'],
      tasks: [],
    },
  },
];

export const TASK_TEMPLATES: TaskTemplate[] = [
  {
    id: 'tt-blank',
    name: 'Blank Task',
    category: 'Starter',
    task: {
      title: 'New Task',
      description: '',
      owner: '',
      beneficiary: '',
      capabilities: [],
    },
  },
  {
    id: 'tt-specify',
    name: 'Specify the change',
    category: 'Agent Management',
    task: {
      title: 'Specify the change',
      description: 'Turn the intent into a spec with an agent, before any code is written.',
      owner: 'Engineer',
      beneficiary: 'Product',
      capabilities: ['agent-management'],
    },
  },
  {
    id: 'tt-write-code',
    name: 'Write code',
    category: 'Agent Management',
    task: {
      title: 'Write code',
      description: 'Implement the spec with an agent.',
      owner: 'Engineer',
      beneficiary: 'Product Team',
      capabilities: ['agent-management'],
    },
  },
  {
    id: 'tt-open-pr',
    name: 'Open pull request',
    category: 'CI/CD',
    task: {
      title: 'Open pull request',
      description: 'Wrap new behavior behind a feature flag.',
      owner: 'Engineer',
      beneficiary: 'Code Reviewers',
      capabilities: ['feature-management'],
    },
  },
  {
    id: 'tt-appsec',
    name: 'AppSec scan',
    category: 'CI/CD',
    task: {
      title: 'AppSec scan',
      description: 'Scan the change for vulnerabilities before it is promoted.',
      owner: 'CI Pipeline',
      beneficiary: 'Security',
      capabilities: [],
    },
  },
  {
    id: 'tt-flag-wrap',
    name: 'Wrap change in flag',
    category: 'Feature Management',
    task: {
      title: 'Wrap change in flag',
      description: 'Decouple deployment from customer exposure.',
      owner: 'Engineer',
      beneficiary: 'Release Team',
      capabilities: ['feature-management'],
    },
  },
  {
    id: 'tt-unit-tests',
    name: 'Automated tests',
    category: 'CI/CD',
    task: {
      title: 'Automated tests',
      description: 'Cover unit, regression, integration, and flag variations.',
      owner: 'CI Pipeline',
      beneficiary: 'Engineering',
      capabilities: [],
    },
  },
  {
    id: 'tt-dark-deploy',
    name: 'Deploy dark artifact',
    category: 'CI/CD',
    task: {
      title: 'Deploy dark artifact',
      description: 'Push immutable build to production with flag off.',
      owner: 'Platform',
      beneficiary: 'SRE',
      capabilities: ['feature-management'],
    },
  },
  {
    id: 'tt-guarded-rollout',
    name: 'Guarded rollout',
    category: 'Release Autopilot',
    task: {
      title: 'Guarded rollout',
      description: 'Progressive percentage ramp with auto-rollback on regressions.',
      owner: 'Product Manager',
      beneficiary: 'End Users',
      capabilities: ['release-autopilot', 'observability'],
    },
  },
  {
    id: 'tt-experiment',
    name: 'Run A/B experiment',
    category: 'Experimentation',
    task: {
      title: 'Run A/B experiment',
      description: 'Measure conversion or latency lift across cohorts.',
      owner: 'Product Analyst',
      beneficiary: 'Product Team',
      capabilities: ['experimentation', 'segments'],
    },
  },
  {
    id: 'tt-cleanup-pr',
    name: 'Auto-cleanup retired flag',
    category: 'Release Autopilot',
    task: {
      title: 'Auto-cleanup retired flag',
      description: 'Open PR to remove stale flag references after 100% rollout.',
      owner: 'Vega / Autopilot',
      beneficiary: 'Engineering',
      capabilities: ['release-autopilot', 'vega'],
    },
  },
  {
    id: 'tt-agent-prompt',
    name: 'Tune agent config',
    category: 'Agent Management',
    task: {
      title: 'Tune agent config',
      description: 'Update system prompt or model routing without redeploying.',
      owner: 'AI Engineer',
      beneficiary: 'Customers',
      capabilities: ['agent-management'],
    },
  },
];
