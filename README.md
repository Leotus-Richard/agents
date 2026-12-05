# agents

Agents I found useful in my software development lifecycle. Each agent is a short definition plus a list of the skills it imports. Most come from [AI-SKILLS](https://github.com/Leotus-Richard/AI-SKILLS), and an agent can import from any other skills repository on GitHub. You install an agent into a project for the coding tools you choose, and only those.

The [catalog](docs/CATALOG.md) lists the agents by lifecycle stage, with what each version is expected to do and which tool and model tested it.

## Install an agent

Run this in the project that will use the agent. Node.js 22.20.0 or newer and Git are required.

```sh
npx --yes github:Leotus-Richard/agents#<tag or commit> --agent bug-fixer --target claude opencode
```

- `--agent` names the agents to install.
- `--target` names the tools to install them for. Nothing is installed for a tool you do not name, and there is no "all" default.

For each tool you name, the command writes the agent in that tool's own format. It then installs the skills the agent imports, along with the skills those require, from each repository at the revision the agent pins. The skills are installed by the [Skills CLI](https://www.npmjs.com/package/skills), which npm fetches from its registry.

| Target | Tool | File written |
| --- | --- | --- |
| `claude` | Claude Code | `.claude/agents/<name>.md` |
| `openai` | OpenAI Codex | `.codex/agents/<name>.toml` |
| `copilot` | GitHub Copilot | `.github/agents/<name>.agent.md` |
| `gemini` | Gemini through Google Antigravity | `.agents/agents/<name>.md` |
| `opencode` | OpenCode | `.opencode/agents/<name>.md` |
| `cursor` | Cursor | `.cursor/agents/<name>.md` |

[Targets](docs/TARGETS.md) says how each tool finds and runs the agent, and what is known not to work.

Other options:

| Option | Effect |
| --- | --- |
| `--list` | Lists the agents and targets, and installs nothing |
| `--print` | Shows what would be written and run, and changes nothing |
| `--dir <path>` | Installs into another project folder |
| `--no-skills` | Writes the agent files only |
| `--force` | Replaces a file this tool did not write |

The command never replaces a file it did not write unless you pass `--force`. Files it wrote carry a marker line, so running it again updates them.

### With npm 12 or newer

npm 12 refuses to fetch a package from Git unless you allow it, so the command above stops with `EALLOWGIT`. Add `--allow-git=root` before the package:

```sh
npx --yes --allow-git=root github:Leotus-Richard/agents#<tag or commit> --agent bug-fixer --target claude opencode
```

`root` allows Git for the package you name on that command and for nothing it depends on. It applies to that one command and changes no setting. The skills are not affected either way: the Skills CLI comes from the npm registry.

To install without the flag, run the command from a checkout:

```sh
git clone https://github.com/Leotus-Richard/agents.git
cd agents
git checkout <tag or commit>
npm ci
node scripts/install.mjs --agent bug-fixer --target claude opencode --dir /path/to/your/project
```

## How an agent is defined

```
agents/<name>/
  AGENT.md       the agent: its role, workflow, limits and output
  skills.json    the skills it imports, the repositories they come from, and the tag or commit each is pinned to
```

- **An agent holds only what is specific to it.** Anything reusable belongs in AI-SKILLS as a skill, and the agent imports it.
- **Skills are never copied into this repository.** `skills.json` names them; the install fetches them.
- **Every imported skill is named in `AGENT.md`** at the step where the agent should use it. Validation fails otherwise.
- **`AGENT.md` is tool-neutral.** The adapters in `targets/` turn it into each tool's format, so a definition is written once.
- **No secrets.** This repository is public.

### Where skills come from

`skills.json` has one entry for each repository the agent imports from:

```json
{
  "sources": [
    {
      "source": "Leotus-Richard/AI-SKILLS",
      "ref": "v0.5.0",
      "skills": ["wayfinder"],
      "requires": ["grill-with-docs"]
    },
    {
      "source": "another-owner/their-skills",
      "ref": "<full commit hash>",
      "skills": ["their-skill"]
    }
  ]
}
```

- **`source`** is a GitHub repository, written `owner/repo`. Each repository has one entry and one `ref`.
- **`skills`** are the skills `AGENT.md` names.
- **`requires`** are skills those need in order to work. They are installed too, and `AGENT.md` does not have to name them. When a repository publishes `registry/skills.json`, as AI-SKILLS does, `npm run check:skills` says exactly which ones to list. For any other repository, list what its skills ask for.
- **A skill name can be used once** across all sources, because every skill installs into the same folder.
- **Pin a repository you do not control to a full commit hash.** A tag can be moved; a commit cannot. A skill runs with the agent's permissions, so read it before you import it.

`registry/agents.json` records each agent's lifecycle stage and version history. It also records which tool and model tested each version, because the same agent behaves differently on each.

## Develop

```sh
npm ci
npm run validate       # definitions, skills manifests, registry, and that every agent renders for every target
npm run catalog        # regenerate docs/CATALOG.md
npm test
npm run check:skills   # needs the network: every imported skill exists at its pinned revision, with the skills it requires
```

To try an agent from a checkout, run `npm run agents:install -- --agent <name> --target <tool> --dir <project>`.

## License

Apache-2.0. See [LICENSE](LICENSE).
