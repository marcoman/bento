import { matchToolIds } from '../data/tools';
import { ImportError, ImportedPipeline, ImportedStage, ImportedTask } from './types';
import { buildLede, clip, dedupeNotes, fileStem, joinParts, programName, SHELL_NOTE } from './text';

interface Token {
  kind:
    | 'id'
    | 'string'
    | 'number'
    | 'lbrace'
    | 'rbrace'
    | 'lparen'
    | 'rparen'
    | 'comma'
    | 'colon'
    | 'equals';
  value: string;
}

interface GCall {
  name: string;
  positional: string[];
  named: Record<string, string>;
  children: GCall[];
}

const WRAPPERS = new Set([
  'dir',
  'withCredentials',
  'withEnv',
  'withMaven',
  'withAnt',
  'timeout',
  'retry',
  'catchError',
  'warnError',
  'script',
  'lock',
  'ws',
  'container',
  'ansiColor',
  'configFileProvider',
  'nodejs',
]);

const SCRIPT_STEPS = new Set([
  'sh',
  'bat',
  'powershell',
  'pwsh',
  'echo',
  'checkout',
  'git',
  'junit',
  'archiveArtifacts',
  'stash',
  'unstash',
  'build',
  'deleteDir',
  'cleanWs',
  'sleep',
  'mail',
  'emailext',
  'publishHTML',
  'slackSend',
  'input',
  ...WRAPPERS,
]);

/**
 * Declarative `pipeline { }` only. Scripted Jenkinsfiles are Groovy,
 * and pretending they are a stage list would be a lie.
 * Parallel branches inside a stage become tasks of that stage.
 */
export function parseJenkinsfile(content: string, filename: string): ImportedPipeline {
  const notes: string[] = [];
  for (const lib of findLibraries(content)) {
    notes.push(`Unresolved shared library: ${lib}. It was not fetched.`);
  }

  const tokens = tokenize(content);
  const top = parseBlock(tokens, 0, false).nodes;
  const pipeline = findNamed(top, 'pipeline');
  if (!pipeline) {
    throw new ImportError(
      'This Jenkinsfile has no declarative pipeline { } block. Scripted pipelines are Groovy, not a stage list that can be drawn honestly.'
    );
  }

  const stagesNode = pipeline.children.find((child) => child.name === 'stages');
  if (!stagesNode) {
    throw new ImportError('This pipeline has no stages { } block.');
  }

  if (containsNamed(pipeline, 'post')) {
    notes.push('Post actions were left off the diagram.');
  }
  if (containsNamed(pipeline, 'matrix')) {
    notes.push('A matrix was drawn once, not expanded.');
  }

  const pipelineAgent = pipeline.children.find((child) => child.name === 'agent');
  const stages = stagesNode.children
    .filter((child) => child.name === 'stage')
    .flatMap((stage) => stageFromCall(stage, '', pipelineAgent));

  if (stages.length === 0) {
    throw new ImportError('This pipeline has no stages.');
  }

  const pipelineName = fileStem(filename);
  return {
    format: 'jenkins',
    name: pipelineName === 'Jenkinsfile' ? 'Jenkinsfile' : pipelineName,
    lede: buildLede(filename, '', dedupeNotes(notes)),
    stages,
    notes: dedupeNotes(notes),
  };
}

function stageFromCall(
  stage: GCall,
  parentTitle: string,
  pipelineAgent: GCall | undefined
): ImportedStage[] {
  const rawName = stage.positional[0] || stage.named.name || 'Stage';
  const title = parentTitle ? `${parentTitle} / ${rawName}` : rawName;
  const whenText = summarizeWhen(stage.children.find((child) => child.name === 'when'));
  const agentText = summarizeAgent(
    stage.children.find((child) => child.name === 'agent') ?? pipelineAgent
  );
  const gate = gateFromStage(stage);
  const description = joinParts([whenText, agentText], 220);

  const nested = stage.children.find((child) => child.name === 'stages');
  const parallel = stage.children.find((child) => child.name === 'parallel');
  const matrix = stage.children.find((child) => child.name === 'matrix');
  const stepsNode = stage.children.find((child) => child.name === 'steps');

  if (nested && !stepsNode && !parallel && !matrix) {
    const children = nested.children
      .filter((child) => child.name === 'stage')
      .flatMap((child) => stageFromCall(child, rawName, pipelineAgent));
    if (gate && children.length > 0 && !children[0].gateBefore) {
      children[0] = { ...children[0], gateBefore: gate };
    }
    return children;
  }

  const tasks: ImportedTask[] = [];
  if (matrix) {
    const matrixSteps = findStepNodes(matrix).flatMap((node) => collectSteps(node.children, 'steps'));
    tasks.push(
      ...(matrixSteps.length > 0
        ? matrixSteps
        : [{ title: 'Matrix', description: 'Drawn once, not expanded.' }])
    );
  }
  if (stepsNode) tasks.push(...collectSteps(stepsNode.children, 'steps'));
  if (parallel) {
    for (const branch of parallel.children.filter((child) => child.name === 'stage')) {
      const branchName = branch.positional[0] || branch.named.name || 'Branch';
      const branchSteps = findStepNodes(branch).flatMap((node) =>
        collectSteps(node.children, 'steps')
      );
      const toolIds = matchToolIds(
        [],
        branchSteps.flatMap((task) => task.toolIds ?? [])
      );
      tasks.push({
        title: branchName,
        description: summarizeBranch(branchSteps),
        ...(toolIds.length > 0 ? { toolIds } : {}),
      });
    }
  }

  const fullTitle = title.length > 40 ? rawName : title;
  const titleNote = title.length > 40 ? title : '';
  return [
    {
      title: fullTitle,
      description: joinParts([titleNote, description], 220),
      tasks,
      gateBefore: gate,
    },
  ];
}

function gateFromStage(stage: GCall): ImportedStage['gateBefore'] {
  const directive = stage.children.find((child) => child.name === 'input');
  const step = findStepNodes(stage)
    .flatMap((node) => node.children)
    .find((child) => child.name === 'input');
  const input = directive ?? step;
  if (!input) return null;
  return { type: 'manual', label: clip(inputLabel(input), 42) };
}

function inputLabel(node: GCall): string {
  if (node.named.message) return node.named.message;
  const message = node.children.find((child) => child.name === 'message');
  if (message?.positional[0]) return message.positional[0];
  if (node.positional[0]) return node.positional[0];
  return 'Manual approval';
}

function collectSteps(nodes: GCall[], mode: 'steps' | 'script'): ImportedTask[] {
  const tasks: ImportedTask[] = [];
  for (const node of nodes) {
    if (WRAPPERS.has(node.name)) {
      const inner = collectSteps(node.children, node.name === 'script' ? 'script' : mode);
      if (inner.length === 0 && node.name === 'script') {
        tasks.push({
          title: 'script',
          description: 'Groovy block. Individual commands were not split out.',
        });
        continue;
      }
      if (node.name === 'dir') {
        const dir = node.positional[0] || node.named.path || '';
        tasks.push(
          ...inner.map((task) => ({
            ...task,
            description: dir ? joinParts([dir, task.description || undefined]) : task.description,
          }))
        );
        continue;
      }
      tasks.push(...inner);
      continue;
    }
    if (node.name === 'input' || node.name === 'parallel' || node.name === 'stage' || node.name === 'steps') {
      continue;
    }
    if (mode === 'script' && !SCRIPT_STEPS.has(node.name)) continue;
    tasks.push(stepToTask(node));
  }
  return tasks;
}

function summarizeBranch(tasks: ImportedTask[]): string {
  if (tasks.length === 0) return '';
  const shellOnly = tasks.every((task) => task.description.includes(SHELL_NOTE));
  if (shellOnly) return SHELL_NOTE;
  return joinParts(tasks.map((task) => task.title));
}

function stepToTask(node: GCall): ImportedTask {
  if (node.name === 'sh' || node.name === 'bat' || node.name === 'powershell' || node.name === 'pwsh') {
    const command = node.named.script || node.positional[0] || '';
    return {
      title: programName(command) || node.name,
      description: SHELL_NOTE,
      toolIds: matchToolIds([command], ['shell']),
    };
  }
  if (node.name === 'echo') {
    const message = node.positional[0] || node.named.message || '';
    return {
      title: message || 'echo',
      description: '',
    };
  }
  if (node.name === 'checkout') {
    const what = node.positional[0] || node.named.scm || '';
    return {
      title: 'Checkout',
      description: what && what !== 'scm' ? clip(what, 160) : '',
      toolIds: matchToolIds([what], ['git']),
    };
  }
  const detail =
    node.positional.filter(Boolean).join(', ') ||
    Object.entries(node.named)
      .map(([key, value]) => `${key}: ${value}`)
      .join(', ');
  return { title: node.name, description: clip(detail, 160) };
}

function summarizeWhen(node: GCall | undefined): string {
  if (!node) return '';
  const parts: string[] = [];
  const walk = (call: GCall): void => {
    const value = call.positional[0] || call.named.pattern || call.named.name || '';
    if ((call.name === 'branch' || call.name === 'tag') && value) {
      parts.push(`${call.name} is ${value}`);
      return;
    }
    if (call.name === 'environment' && value) {
      parts.push(`environment ${value}`);
      return;
    }
    if (call.name === 'expression') {
      parts.push('expression');
      return;
    }
    call.children.forEach(walk);
  };
  node.children.forEach(walk);
  return parts.length > 0 ? `When ${parts.join(', ')}.` : '';
}

function summarizeAgent(node: GCall | undefined): string {
  if (!node) return '';
  const direct = node.positional[0];
  if (direct && direct !== 'any' && direct !== 'none') return `Agent ${direct}.`;
  const label = node.children.find((child) => child.name === 'label');
  if (label?.positional[0]) return `Agent ${label.positional[0]}.`;
  const image = findNamedValue(node, 'image');
  if (image) return `Image ${image}.`;
  return '';
}

function findNamedValue(node: GCall, name: string): string {
  if (node.name === name) return node.positional[0] || node.named[name] || '';
  for (const child of node.children) {
    const found = findNamedValue(child, name);
    if (found) return found;
  }
  return '';
}

function findStepNodes(node: GCall): GCall[] {
  const found: GCall[] = [];
  const walk = (call: GCall): void => {
    if (call.name === 'steps') {
      found.push(call);
      return;
    }
    call.children.forEach(walk);
  };
  walk(node);
  return found;
}

function containsNamed(node: GCall, name: string): boolean {
  if (node.name === name) return true;
  return node.children.some((child) => containsNamed(child, name));
}

function findNamed(nodes: GCall[], name: string): GCall | null {
  for (const node of nodes) {
    if (node.name === name) return node;
    const inner = findNamed(node.children, name);
    if (inner) return inner;
  }
  return null;
}

function findLibraries(source: string): string[] {
  const found: string[] = [];
  const pattern = /@?Library\s*\(\s*['"]([^'"]+)['"]/gi;
  for (const match of source.matchAll(pattern)) {
    if (match[1]) found.push(match[1]);
  }
  return found;
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const char = source[i];
    if (char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f') {
      i += 1;
      continue;
    }
    if (char === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i += 1;
      continue;
    }
    if (char === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i = Math.min(source.length, i + 2);
      continue;
    }
    if (char === "'" || char === '"') {
      const triple = source.startsWith(char.repeat(3), i);
      if (triple) {
        const end = source.indexOf(char.repeat(3), i + 3);
        const value = source.slice(i + 3, end === -1 ? source.length : end);
        i = end === -1 ? source.length : end + 3;
        tokens.push({ kind: 'string', value });
        continue;
      }
      let value = '';
      i += 1;
      while (i < source.length && source[i] !== char) {
        if (source[i] === '\\' && i + 1 < source.length) {
          value += source[i + 1];
          i += 2;
          continue;
        }
        value += source[i];
        i += 1;
      }
      i += 1;
      tokens.push({ kind: 'string', value });
      continue;
    }
    if (char === '{') {
      tokens.push({ kind: 'lbrace', value: char });
      i += 1;
      continue;
    }
    if (char === '}') {
      tokens.push({ kind: 'rbrace', value: char });
      i += 1;
      continue;
    }
    if (char === '(') {
      tokens.push({ kind: 'lparen', value: char });
      i += 1;
      continue;
    }
    if (char === ')') {
      tokens.push({ kind: 'rparen', value: char });
      i += 1;
      continue;
    }
    if (char === ',') {
      tokens.push({ kind: 'comma', value: char });
      i += 1;
      continue;
    }
    if (char === ':') {
      tokens.push({ kind: 'colon', value: char });
      i += 1;
      continue;
    }
    if (char === '=') {
      tokens.push({ kind: 'equals', value: char });
      i += 1;
      continue;
    }
    if (/[A-Za-z_]/.test(char)) {
      let j = i + 1;
      while (j < source.length && /[A-Za-z0-9_]/.test(source[j])) j += 1;
      tokens.push({ kind: 'id', value: source.slice(i, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(char)) {
      let j = i + 1;
      while (j < source.length && /[0-9.]/.test(source[j])) j += 1;
      tokens.push({ kind: 'number', value: source.slice(i, j) });
      i = j;
      continue;
    }
    i += 1;
  }
  return tokens;
}

function parseBlock(
  tokens: Token[],
  start: number,
  stopOnBrace: boolean
): { nodes: GCall[]; index: number } {
  const nodes: GCall[] = [];
  let index = start;
  while (index < tokens.length) {
    if (stopOnBrace && tokens[index].kind === 'rbrace') {
      return { nodes, index: index + 1 };
    }
    if (tokens[index].kind !== 'id') {
      index += 1;
      continue;
    }
    const parsed = parseCall(tokens, index);
    nodes.push(parsed.node);
    index = parsed.index;
  }
  return { nodes, index };
}

function parseCall(tokens: Token[], start: number): { node: GCall; index: number } {
  const name = tokens[start]?.value ?? '';
  let index = start + 1;
  const positional: string[] = [];
  const named: Record<string, string> = {};

  if (tokens[index]?.kind === 'lparen') {
    index += 1;
    while (index < tokens.length && tokens[index].kind !== 'rparen') {
      if (tokens[index].kind === 'comma') {
        index += 1;
        continue;
      }
      if (tokens[index].kind === 'id' && tokens[index + 1]?.kind === 'colon') {
        const key = tokens[index].value;
        index += 2;
        const read = readValue(tokens, index);
        named[key] = read.value;
        index = read.index;
        continue;
      }
      const read = readValue(tokens, index);
      if (read.value) positional.push(read.value);
      index = Math.max(read.index, index + 1);
    }
    if (tokens[index]?.kind === 'rparen') index += 1;
  } else if (tokens[index]?.kind === 'id' && tokens[index + 1]?.kind === 'colon') {
    while (index < tokens.length && tokens[index]?.kind === 'id' && tokens[index + 1]?.kind === 'colon') {
      const key = tokens[index].value;
      index += 2;
      const read = readValue(tokens, index);
      named[key] = read.value;
      index = read.index;
      if (tokens[index]?.kind === 'comma') index += 1;
    }
  } else {
    while (tokens[index]?.kind === 'string' || tokens[index]?.kind === 'number') {
      positional.push(tokens[index].value);
      index += 1;
    }
    const next = tokens[index];
    const after = tokens[index + 1];
    // A bare word such as `agent any` is an argument. The next step
    // (`sh 'npm test'`) is not, so leave an id that starts another call.
    if (
      next?.kind === 'id' &&
      after?.kind !== 'lbrace' &&
      after?.kind !== 'lparen' &&
      after?.kind !== 'colon' &&
      after?.kind !== 'string' &&
      after?.kind !== 'number'
    ) {
      positional.push(next.value);
      index += 1;
    }
  }

  let children: GCall[] = [];
  if (tokens[index]?.kind === 'lbrace') {
    const block = parseBlock(tokens, index + 1, true);
    children = block.nodes;
    index = block.index;
  }

  return { node: { name, positional, named, children }, index };
}

function readValue(tokens: Token[], start: number): { value: string; index: number } {
  const token = tokens[start];
  if (!token) return { value: '', index: start };
  if (token.kind === 'string' || token.kind === 'number' || token.kind === 'id') {
    return { value: token.value, index: start + 1 };
  }
  if (token.kind === 'lparen' || token.kind === 'lbrace') {
    const close = token.kind === 'lparen' ? 'rparen' : 'rbrace';
    let depth = 1;
    let index = start + 1;
    while (index < tokens.length && depth > 0) {
      if (tokens[index].kind === token.kind) depth += 1;
      else if (tokens[index].kind === close) depth -= 1;
      index += 1;
    }
    return { value: '', index };
  }
  return { value: '', index: start + 1 };
}
