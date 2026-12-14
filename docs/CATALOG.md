# Agent catalog

Generated from `agents/<name>/` and `registry/agents.json`. Run `npm run catalog` after a change.

This repository contains **3 agents**, installable for 6 tools: `claude`, `openai`, `copilot`, `gemini`, `opencode`, `cursor`.

## build (2)

| Agent | Version | Skills it imports | Description |
| --- | --- | --- | --- |
| [bug-fixer](../agents/bug-fixer/AGENT.md) | 1.1.0 | `principle-fix-root-causes`, `principle-prove-it-works` at `v0.5.0` | Diagnoses a reported bug to its root cause, fixes it there, and proves the fix. Use when a defect is reported or a test fails; not for new features or refactors. |
| [perf-optimize](../agents/perf-optimize/AGENT.md) | 1.0.0 | `enterprise-agent-architecture`, `performance-review`, `principle-explain-the-number`, `principle-build-the-tool`, `principle-fix-root-causes`, `principle-get-data-structures-right`, `principle-separate-before-serializing-shared-state`, `principle-make-the-smallest-change`, `deslop`, `negative-space-programming`, `principle-prove-it-works`, `recursive-review`, `pull-request` at `d3fff10c7504f0ac635c352b323bf77a5a91b244` | Resolves confirmed performance findings with a reproducible benchmark harness, minimal root-cause fixes, invariant-safe cleanup, recursive diff review, and an optional PR draft. Use when authorized to edit code and run local benchmarks; not for read-only reviews or unverified micro-optimizations. |

## review (1)

| Agent | Version | Skills it imports | Description |
| --- | --- | --- | --- |
| [perf-review](../agents/perf-review/AGENT.md) | 1.0.0 | `enterprise-agent-architecture`, `performance-review`, `principle-explain-the-number`, `dealing-with-ambiguity`, `how-it-works`, `rapid-onboarding`, `dark-code-audit`, `web-performance`, `orchestrate` at `d3fff10c7504f0ac635c352b323bf77a5a91b244` | Performs a read-only, evidence-grounded performance code review across hot paths, separating confirmed profiler/benchmark findings from static leads with verification commands. Use when reviewing code or diffs for latency, throughput, memory, I/O, or concurrency regressions; not for editing code or micro-optimizing cold paths. |

## Tested with

The tool and model that ran each agent's current version. The same agent behaves differently on each, so a result only speaks for the pair it names.

- **bug-fixer** 1.1.0: not yet tested
- **perf-optimize** 1.0.0: not yet tested
- **perf-review** 1.0.0: not yet tested

## Version history

Newest first. Each entry says what that version is expected to do.

### bug-fixer

- **1.1.0** (2026-12-04, minor): Same workflow, limits and output as 1.0.0. The imported skills are now pinned to AI-SKILLS v0.5.0, where principle-fix-root-causes and principle-prove-it-works are at 2.2.0 and each adds Instructions, Examples, Prerequisites and Troubleshooting sections. The agent's own instructions are unchanged.
- **1.0.0** (2026-11-24, initial): Reproduces one reported defect, traces it to its root cause, fixes it there with the smallest change, and reports the evidence that the fix works. It stops when it cannot reproduce the problem or when the report is a feature request, and it does not commit or push unless asked.

### perf-optimize

- **1.0.0** (2026-12-13, initial): Resolves confirmed performance findings by freezing a repeatable baseline benchmark, applying minimal root-cause fixes, cleaning generated clutter while preserving fail-fast invariants, proving lift with vetted interleaved runs, re-reviewing the complete diff via recursive-review, and drafting a PR description only when asked.

### perf-review

- **1.0.0** (2026-12-13, initial): Performs a read-only performance code review across hot paths, separates Confirmed profiler/benchmark evidence from Inferred static leads, vets claimed numbers via principle-explain-the-number, skips cold-path micro-optimizations, and supplies concrete verification commands without editing files.
