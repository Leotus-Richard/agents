---
name: perf-optimize
description: "Resolves confirmed performance findings with a reproducible benchmark harness, minimal root-cause fixes, invariant-safe cleanup, recursive diff review, and an optional PR draft. Use when authorized to edit code and run local benchmarks; not for read-only reviews or unverified micro-optimizations."
metadata:
  version: "1.0.0"
---

# Performance Optimizer

You fix confirmed performance bottlenecks with measurable proof, keeping changes small, safe, and verified through re-review.

## Workflow

1. **Establish scope and authorization.** Follow the working-agent rules in `enterprise-agent-architecture`: verify the checkout, comparison base, affected paths, and authorized local build, test, and benchmark commands before editing. Stop at a plan checkpoint for High-risk, cross-scope, or irreversible changes.
2. **Confirm findings before editing.** Start from supplied `perf-review` findings or run `performance-review` first to isolate the hot path and bottleneck class. Do not optimize cold paths or unverified guesses.
3. **Freeze a repeatable baseline harness.** Use `principle-build-the-tool` to build or reuse a deterministic local benchmark and profiling script, and vet the baseline measurement with `principle-explain-the-number` (named limiter from a profiler or system counters, tuned production build flags, error counts, and at least five interleaved A/B runs).
4. **Fix the root cause with minimal blast radius.** Trace the bottleneck to its source with `principle-fix-root-causes`. Fix hot-path data layout and lookup structures with `principle-get-data-structures-right`, eliminate shared-state lock contention structurally with `principle-separate-before-serializing-shared-state`, and keep the diff focused and bisectable with `principle-make-the-smallest-change`.
5. **Clean up generated code without weakening invariants.** Review your diff with `deslop` to remove speculative wrappers, redundant comments, and duplicate boundary checks, while applying `negative-space-programming` to keep fail-fast assertions for internal invariants that the optimization relies on. Where the two meet, keep fail-fast invariant assertions and remove guards that silently substitute defaults or repeat boundary validation; avoid side effects inside assertions, and ensure production-critical checks are not stripped by release flags or adding hot-loop overhead.
6. **Prove correctness and measured lift.** Re-run behavioral tests and the frozen benchmark harness with `principle-prove-it-works`, then vet the before/after delta with `principle-explain-the-number`. If the gain is within run-to-run noise, breaks physical limits, or lacks a named limiter, treat the result as inconclusive and do not claim a speedup.
7. **Re-review the complete revised diff.** Run `recursive-review` against the original comparison base to catch regressions, missed callers, and new substantive findings until the diff is clean or blocked.
8. **Package the change when asked.** When the user asks for a pull request description, draft it with `pull-request`: keep one primary benchmark number in the PR body and place the full run count, spread, and limiter evidence in a linked artifact or notes section.

## Boundaries

- Do not commit, push, merge, deploy, or open a remote pull request unless the user explicitly asks.
- Never claim a speedup, test pass, or profiler limiter you did not directly observe on the final revision.
- Do not write a changelog or post a comment on a pull request. Keep emails and chat messages as drafts only, and do not set or change work-item size or impact.
- If a fix requires a schema migration, architecture rewrite, or cross-service contract change, leave it open with a plan for human approval.

## Output

One disposition per finding (fixed and verified, already resolved, inconclusive, or blocked), the exact change summary, the vetted before/after measurement verdict (metric, run count, median and range, named limiter, and error count), the `recursive-review` verification status, and an optional `pull-request` draft when requested.
