# bento — Design & Jumpstart Context

This file captures the initial decisions so a fresh session can start building immediately.

## Goal

Build a modern, single-language (**Node + TypeScript**) web application that acts as a **highly opinionated diagram assembler**. The only outcome is a diagram that matches the visual system in `reference/feature-management/index.html`.

Users do not hand-place boxes or pick arbitrary fonts and colors. They assemble structured content — stages, tasks, and LaunchDarkly capability overlays — and the layout engine derives the geometry.

## Visual system (from `reference/feature-management/index.html`)

- **Three type sizes:**
  - Stage title: `22px` (`Sora`, bold)
  - LaunchDarkly capability: `16px` (`Inter`, semibold)
  - Everything else (numbers, descriptions, eyebrows, labels): `12px` (`Inter` / `JetBrains Mono`)
- **Color tokens (light and dark via `prefers-color-scheme`):**
  - Light: `--bg: #F8F8F8`, `--surface: #FFFFFF`, `--ink: #191919`, `--ink-2: #414042`, `--muted: #6D6E71`, `--line: #D1D6D9`, `--blue: #405BFF`, `--blue-ink: #2A3BA6`, `--cyan: #3DD6F5`
  - Dark: `--bg: #191919`, `--surface: #222227`, `--ink: #F8F8F8`, `--ink-2: #C9CDDA`, `--muted: #9AA0B2`, `--line: #35373F`, `--blue: #7084FF`, `--blue-ink: #9AA8FF`
- **Derived layout:** Horizontal positions derive from the stage grid (stage width + gap). Reordering or adding/removing a stage recalculates the grid automatically.
- **Icons:** `reference/feature-management/` holds the six PNG glyphs (`bot.png`, `chart.png`, `flag.png`, `flask.png`, `osmo.png`, `people.png`).

## Core data model (sketch)

```ts
export interface Diagram {
  id: string;
  title: string;
  eyebrow?: string;
  lede?: string;
  stages: Stage[];
}

export interface Stage {
  id: string;
  name: string;
  description: string;
  tasks: Task[];
  capabilities: CapabilityRef[]; // LaunchDarkly overlay for this stage
}

export interface Task {
  id: string;
  label: string;
  description?: string;
  capabilities?: CapabilityRef[];
}

export interface CapabilityRef {
  id: string;      // e.g. "release-autopilot", "feature-flags", "experimentation"
  name: string;    // Public LaunchDarkly product/capability name
  icon?: string;   // One of the reference icon keys
}
```

## Template library

Three levels of reusable JSON templates:

1. **Diagram templates** — complete starting maps (e.g., *LaunchDarkly and your CI/CD Pipeline* with 5 stages).
2. **Stage templates** — individual stages a user can drop into any diagram (e.g., *Code*, *Build & Test*, *Deploy*, *Release*, *Monitor*).
3. **Task templates** — common activities within a stage, optionally pre-mapped to LaunchDarkly capabilities.

## Scope & boundaries

- **Public product names only.** Use customer-facing LaunchDarkly capability names (e.g., *Release Autopilot*, *Feature Flags*, *Guarded Rollouts*, *Experimentation*, *Observability*). Do not include internal SE discovery machinery (hazards, signals, internal reference maps).
- **Standalone repo.** `bento` lives at `~/code/bento`, separate from `~/code/lunch-marcoly`.
- **First milestone:** Scaffold a Vite + TypeScript app, load one diagram template (CI/CD), render the live SVG canvas in the reference style, allow adding/editing/reordering stages and tasks, and export SVG/HTML.
