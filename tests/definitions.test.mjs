import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findDefinitionIssues, loadAgent, parseAgent, parseSkillsManifest } from '../scripts/definitions.mjs';
import { findEvaluationIssues, findRegistryIssues, findVersionIssues } from '../scripts/registry.mjs';
import { checkImportedSkills, requiredClosure } from '../scripts/check-skills.mjs';
import { renderCatalog } from '../scripts/catalog.mjs';
import { validateRepository } from '../scripts/validate.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const agentText = (overrides = '') => `---\nname: demo\ndescription: "Does a demo. Use when testing."\nmetadata:\n  version: "1.0.0"\n${overrides}---\n\n# Demo\n\nUse the \`alpha-skill\` skill.\n`;
const manifest = (skills, extra = {}) => JSON.stringify({ sources: [{ source: 'Leotus-Richard/AI-SKILLS', ref: 'v0.1.0', skills, ...extra }] });
const entry = (version, bump, expectedBehavior = 'Behaves as described for this version.') => ({ version, date: '2026-11-24', bump, expectedBehavior });

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'agents-definitions-'));
  t.after(() => {
    assert.equal(dirname(resolve(root)), resolve(tmpdir()));
    rmSync(root, { recursive: true, force: true });
  });
  mkdirSync(join(root, 'agents', 'demo'), { recursive: true });
  mkdirSync(join(root, 'registry'));
  writeFileSync(join(root, 'agents', 'demo', 'AGENT.md'), agentText());
  writeFileSync(join(root, 'agents', 'demo', 'skills.json'), manifest(['alpha-skill']));
  const registry = { schemaVersion: 1, agents: [{ name: 'demo', stage: 'build', license: 'Apache-2.0', versions: [entry('1.0.0', 'initial')], evaluations: [] }] };
  const save = () => writeFileSync(join(root, 'registry', 'agents.json'), JSON.stringify(registry));
  save();
  return { root, registry, save };
}

test('an agent definition needs a name, a one-line description, a version and instructions', () => {
  assert.deepEqual(parseAgent(agentText()), {
    name: 'demo', description: 'Does a demo. Use when testing.', version: '1.0.0', body: '# Demo\n\nUse the `alpha-skill` skill.',
  });
  assert.throws(() => parseAgent('# No frontmatter\n'), /missing YAML frontmatter/);
  assert.throws(() => parseAgent(agentText().replace('name: demo', 'name: Demo Agent')), /name must be lowercase/);
  assert.throws(() => parseAgent(agentText().replace('"Does a demo. Use when testing."', '""')), /description must be one line/);
  assert.throws(() => parseAgent(agentText().replace('"1.0.0"', '"1.0"')), /metadata\.version must be/);
  assert.throws(() => parseAgent('---\nname: demo\ndescription: x\nmetadata:\n  version: "1.0.0"\n---\n\n'), /has no instructions/);
  assert.throws(() => parseAgent(agentText().replace('name: demo\n', 'name: demo\nname: other\n')), /invalid YAML/);
});

test('a skills manifest pins each repository it imports from at a revision that is safe on a command line', () => {
  const first = { source: 'Leotus-Richard/AI-SKILLS', ref: 'v0.1.0', skills: ['alpha-skill'], requires: ['beta'] };
  const second = { source: 'someone/else', ref: '0123abc', skills: ['gamma'] };
  const parse = (...sources) => parseSkillsManifest(JSON.stringify({ sources }));
  assert.deepEqual(parse(first, second), {
    sources: [first, { ...second, requires: [] }],
    skills: ['alpha-skill', 'gamma'],
  });
  assert.deepEqual(parseSkillsManifest('{"sources":[]}'), { sources: [], skills: [] });
  assert.throws(() => parseSkillsManifest(JSON.stringify(first)), /sources must be a list, with one entry per repository/);
  assert.throws(() => parse({ ...first, source: 'not a repository' }), /source must be a GitHub repository written as owner\/repo/);
  assert.throws(() => parse({ ...first, ref: 'v1 && echo' }), /ref must be a tag, branch or commit/);
  assert.throws(() => parse({ ...first, skills: ['Alpha Skill'] }), /skills must be a list of skill names/);
  assert.throws(() => parse({ ...first, skills: [] }), /skills must be a list of skill names/);
  assert.throws(() => parse({ ...first, requires: 'beta' }), /requires must be a list of skill names/);
  assert.throws(() => parse({ ...first, requires: ['alpha-skill'] }), /"alpha-skill" is listed twice/);
  assert.throws(() => parse(first, { ...second, skills: ['beta'] }), /"beta" is listed twice/, 'every source installs into one folder');
  assert.throws(() => parse(first, { ...first, ref: 'v0.2.0', skills: ['other'], requires: [] }), /a source is listed twice/);
  assert.throws(() => parseSkillsManifest('{'), /invalid JSON/);
});

test('an imported skill must be named where the agent should use it', t => {
  const { root } = fixture(t);
  assert.deepEqual(findDefinitionIssues(root), []);
  writeFileSync(join(root, 'agents', 'demo', 'skills.json'), manifest(['alpha-skill', 'unused-skill']));
  assert.match(findDefinitionIssues(root).join('\n'), /imports "unused-skill" but AGENT\.md never names it/);
  writeFileSync(join(root, 'agents', 'demo', 'AGENT.md'), agentText().replace('name: demo', 'name: other'));
  assert.match(findDefinitionIssues(root).join('\n'), /name must match the folder/);
});

test('the registry tracks each version, its expected behaviour, and what tested it', t => {
  const { root, registry, save } = fixture(t);
  assert.equal(validateRepository(root).agents.length, 1);

  assert.deepEqual(findVersionIssues('demo', [entry('1.0.0', 'initial'), entry('1.1.0', 'minor'), entry('2.0.0', 'major')], '2.0.0'), []);
  assert.match(findVersionIssues('demo', [entry('1.0.0', 'initial')], '1.1.0').join('\n'), /AGENT\.md is at 1\.1\.0; add a versions entry/);
  assert.match(findVersionIssues('demo', [entry('1.0.0', 'initial'), entry('1.0.1', 'minor')], '1.0.1').join('\n'), /patch bump, but bump says minor/);
  assert.match(findVersionIssues('demo', [entry('1.0.0', 'initial', 'short')], '1.0.0').join('\n'), /expectedBehavior must say/);
  assert.match(findVersionIssues('demo', [entry('1.1.0', 'initial'), entry('1.0.0', 'patch')], '1.0.0').join('\n'), /oldest first/);

  const record = { version: '1.0.0', date: '2026-11-24', target: 'opencode', model: 'qwen/qwen3.6-35b-a3b', result: 'Found the root cause in 3 of 4 cases.' };
  assert.deepEqual(findEvaluationIssues('demo', [record], '1.0.0', ['claude', 'opencode']), []);
  const bad = findEvaluationIssues('demo', [{ ...record, target: 'vim', model: '', version: '2.0.0', runUrl: 'http://x' }], '1.0.0', ['claude', 'opencode']).join('\n');
  assert.match(bad, /newer than the agent/);
  assert.match(bad, /target must be one of claude, opencode/);
  assert.match(bad, /model must name the model/);
  assert.match(bad, /runUrl must be an https link/);

  registry.agents[0].stage = 'party';
  registry.agents.push({ name: 'ghost', stage: 'build', license: 'Apache-2.0', versions: [entry('1.0.0', 'initial')] });
  save();
  assert.throws(() => validateRepository(root), /stage must be one of plan, design, build, review, test, release, operate[\s\S]*ghost: the registry points to an agent that does not exist/);
  assert.match(findRegistryIssues({ schemaVersion: 1, agents: [] }, [loadAgent(root, 'demo')], ['claude']).join('\n'), /demo: missing registry entry/);
});

test('every imported skill must exist at the pinned revision, with the skills it requires', async t => {
  const { root } = fixture(t);
  const check = async (found, skills = ['alpha-skill'], extra = {}) => {
    writeFileSync(join(root, 'agents', 'demo', 'skills.json'), manifest(skills, extra));
    return checkImportedSkills(root, typeof found === 'function' ? found : async () => found);
  };
  const at = 'Leotus-Richard/AI-SKILLS#v0.1.0';

  // A repository with no registry: only existence can be checked.
  assert.deepEqual(await check({ names: ['alpha-skill', 'other'] }), { issues: [], notices: [] });
  assert.deepEqual((await check({ names: ['other'] })).issues, [`demo: skill "alpha-skill" does not exist in ${at}`]);
  assert.match((await check(async () => { throw new Error('HTTP 500'); })).issues[0], /cannot read Leotus-Richard\/AI-SKILLS#v0\.1\.0: HTTP 500/);

  // A repository with a registry says what each skill requires, through other required skills too.
  const registry = {
    skills: [{ name: 'alpha-skill', requires: ['beta'] }, { name: 'beta', requires: ['gamma'] }, { name: 'gamma' }, { name: 'delta' }],
    contradictions: [{ topic: 'Asking or proceeding', sides: [['alpha-skill'], ['delta', 'gamma']], rule: 'Proceed on reversible work.' }],
  };
  const found = { names: registry.skills.map(skill => skill.name), registry };
  assert.deepEqual(requiredClosure(registry.skills, ['alpha-skill']), ['beta', 'gamma']);
  assert.deepEqual((await check(found)).issues, [`demo: the skills imported from ${at} require beta, gamma; add them to "requires"`]);
  assert.deepEqual((await check(found, ['alpha-skill'], { requires: ['beta', 'gamma', 'delta'] })).issues, [
    `demo: "requires" lists delta, which no skill imported from ${at} requires; import it under "skills" or remove it`,
  ]);
  // Both sides of a recorded contradiction is allowed; the check says which guidance applies.
  assert.deepEqual(await check(found, ['alpha-skill'], { requires: ['beta', 'gamma'] }), {
    issues: [],
    notices: ['demo: alpha-skill and gamma give different guidance on purpose (Asking or proceeding). Proceed on reversible work.'],
  });
});

test('the catalog lists agents by stage with what tested them', t => {
  const { root, registry, save } = fixture(t);
  let catalog = renderCatalog(root);
  assert.match(catalog, /## build \(1\)\n\n\| Agent \| Version \| Skills it imports \| Description \|\n\| --- \| --- \| --- \| --- \|\n\| \[demo\]\(\.\.\/agents\/demo\/AGENT\.md\) \| 1\.0\.0 \| `alpha-skill` from \[Leotus-Richard\/AI-SKILLS\]\(https:\/\/github\.com\/Leotus-Richard\/AI-SKILLS\) at `v0\.1\.0` \|/);
  assert.match(catalog, /- \*\*demo\*\* 1\.0\.0: not yet tested/);
  registry.agents[0].evaluations = [{ version: '1.0.0', date: '2026-11-24', target: 'opencode', model: 'qwen/qwen3.6-35b-a3b', result: 'Fixed 3 of 4 seeded bugs.' }];
  save();
  catalog = renderCatalog(root);
  assert.match(catalog, /- \*\*demo\*\* 1\.0\.0:\n  - `opencode` with `qwen\/qwen3\.6-35b-a3b` \(2026-11-24\): Fixed 3 of 4 seeded bugs\./);
});

test('this repository validates and its catalog is current', () => {
  assert.ok(validateRepository(repoRoot).agents.length >= 1);
  assert.equal(readFileSync(join(repoRoot, 'docs', 'CATALOG.md'), 'utf8'), renderCatalog(repoRoot));
});
