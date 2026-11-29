# Startup prompts — Codex only

Copy the pack into the repository root, merging existing AGENTS.md and `.codex/config.toml` rather than overwriting project-specific settings. Preserve the hidden `.codex` directory. Restart the Codex session after installing project configuration; trust the project if required and appropriate. Use ChatGPT sign-in and Standard speed. Select root models manually in the client. The named agent definitions specify the model and effort of each child where supported.

## 1. New project / major architecture — GPT-6.2 Sol High

```text
Read AGENTS.md and act as Master Architect.
My objective is: [describe the project or major feature].
Inspect the existing repository and masterplan, if present. Ask focused questions only when requirements materially affect the architecture. Create or update the masterplan with system design, interfaces, module structure, dependencies, milestones, risks, test strategy and measurable acceptance criteria.
Build only the minimum working skeleton and foundational contracts needed by the implementation workers. Preserve existing user changes. Run baseline validation, prepare dependency-ordered tasks with disjoint write scopes, and save the execution handoff in .ai/STATE.md.
Do not implement the entire roadmap or spawn implementation workers in this phase. Stop at the requested architectural milestone and tell me when to switch to GPT-6 Luna High.
```

Skip this phase if the project already has an adequate plan and skeleton.

## 2. Main daily execution prompt — GPT-6 Luna High

```text
Read AGENTS.md, the existing masterplan (if present), and .ai/STATE.md if present. Act as Daily Orchestrator.
My objective is: [describe the feature, fix, or next milestone].
Use native Codex subagents only. Inspect the relevant code, plan dependency-ordered tasks, and create precise task specs with disjoint write scopes, acceptance criteria and validation commands. Spawn up to two budget_worker agents (GPT-6 Luna High) concurrently whenever independent substantial tasks are ready. Use one when tasks are dependent, and handle tiny changes directly. Never allow recursive delegation or more than two open child threads.
Monitor actual native agent status, integrate their changes and close completed threads. For meaningful integration checkpoints use independent_verifier (GPT-6.1 Terra Medium) for independent verification; use advanced_worker (GPT-6.1 Terra High) only for justified complex coding, and critical_reviewer (GPT-6.2 Sol Medium) only for exceptional risk. Run your own final validation and update .ai/STATE.md.
Follow AGENTS.md for role boundaries, cost controls, evidence, bounded retries and escalation. Do not silently substitute models or switch billing providers. Stop when the requested objective is verified or a genuine blocker needs my intervention. Report actual agents, changes, tests, assumptions and remaining risks.
```

Example objective: Implement the next incomplete milestone in masterplan.md and stop when its acceptance criteria pass.

## 3. Resume — GPT-6 Luna High

```text
Read AGENTS.md, the current masterplan and .ai/STATE.md. Resume as Daily Orchestrator from verified state. Check actual repository and live child-agent status before resuming; do not repeat completed work. Use up to two native budget_worker agents (GPT-6 Luna High) for independent tasks, Terra only for justified advanced coding or meaningful independent verification, and final root-owned validation. Update state and stop at completion or a genuine blocker. Follow all AGENTS.md cost and escalation policies.
```

## 4. Escalation / architectural decision — GPT-6.2 Sol High

```text
Read AGENTS.md, relevant masterplan sections and .ai/STATE.md. Act as escalation architect. Investigate the documented blocker or critical release risk using actual files and validation evidence. Identify the root cause, compare options, resolve the decision and update the relevant plan/contracts and state. Make only necessary foundational changes, validate them, and prepare precise correction tasks for Luna or Terra. Do not implement unrelated features. Report residual risks and whether I can return to Luna High.
```

For a bounded integration problem, use Sol Medium instead if available and appropriate.

## 5. Setup and checks

- `.codex/config.toml` contains the current native two-child cap and default Luna High subagent settings. Merge its `[agents]` keys into an existing config rather than creating a duplicate table. Root model is intentionally not pinned there, so switching to Sol for planning is straightforward.
- `.codex/agents/*.toml` contains five named agents. Check your client exposes these roles, or explicit native model/effort selection. Model availability varies by client/account; GPT-6.2 Sol may require a compatible Codex app or CLI if not in the IDE picker. Do not silently fall back to a higher-cost model.
- Start a fresh session in the project. In CLI, `codex --version` and `/subagents` (inside an interactive session, if supported) can help inspect the environment. In VS Code use the agent activity panel when available.
- Optional smoke test: ask the root to spawn one `budget_explorer` to report the repository's top-level structure without edits, then close it. Confirm the agent role/model/effort wherever the client exposes them. This consumes usage; skip if not needed.
- Native subagents consume your shared Codex allowance, and two workers may use more tokens than one. Review account Usage settings if you want to avoid purchased-credit usage; a prompt cannot enforce billing behavior.
- No external CLI, provider, API key, scheduler or install script is needed. These files are instructions/configuration, not a separately running automation. They have not been tested in your installed Codex client.

References (checked 2026-11-29):
- https://learn.chatgpt.com/docs/agent-configuration/subagents
- https://learn.chatgpt.com/docs/pricing?codex-pricing-plans=individual
- https://help.openai.com/en/articles/12642688-using-credits-for-flexible-usage-in-chatgpt-personal-plans
