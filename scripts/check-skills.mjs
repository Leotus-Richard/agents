#!/usr/bin/env node
// Check every skill an agent imports against the repository it comes from, at the
// revision it is pinned to: the skill exists, and `requires` is exactly what the
// imported skills need. Needs the network, so it is separate from `npm run validate`.
// Usage: node scripts/check-skills.mjs [--root PATH]
//
// A repository may publish registry/skills.json, as AI-SKILLS does, saying which
// skills each one requires and which contradict each other on purpose. Without one,
// only the skills' existence can be checked.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listAgents, loadAgent } from './definitions.mjs';

const namesOf = value => (Array.isArray(value) ? value : []);

// Everything `names` require, directly or through another required skill, without `names` themselves.
export function requiredClosure(registrySkills, names) {
  const byName = new Map(namesOf(registrySkills).map(entry => [entry.name, entry]));
  const found = new Set();
  const queue = [...names];
  while (queue.length) {
    for (const next of namesOf(byName.get(queue.shift())?.requires)) {
      if (names.includes(next) || found.has(next)) continue;
      found.add(next);
      queue.push(next);
    }
  }
  return [...found].sort();
}

// `readSource(source, ref)` returns { names, registry }: the skill names in that revision,
// and its registry/skills.json when it publishes one (otherwise null).
export async function checkImportedSkills(root, readSource) {
  const issues = [];
  const notices = [];
  const cache = new Map();
  for (const name of listAgents(root)) {
    for (const entry of loadAgent(root, name).skills.sources) {
      const key = `${entry.source}#${entry.ref}`;
      if (!cache.has(key)) {
        cache.set(key, await readSource(entry.source, entry.ref).then(
          found => ({ names: new Set(found.names), registry: found.registry ?? null }),
          error => ({ error: error.message }),
        ));
      }
      const found = cache.get(key);
      if (found.error) { issues.push(`${name}: cannot read ${key}: ${found.error}`); continue; }
      const installed = [...entry.skills, ...entry.requires];
      for (const skill of installed) {
        if (!found.names.has(skill)) issues.push(`${name}: skill "${skill}" does not exist in ${key}`);
      }
      if (!found.registry) continue;
      const needed = requiredClosure(found.registry.skills, entry.skills);
      const missing = needed.filter(skill => !entry.requires.includes(skill));
      const extra = entry.requires.filter(skill => !needed.includes(skill));
      if (missing.length) issues.push(`${name}: the skills imported from ${key} require ${missing.join(', ')}; add ${missing.length > 1 ? 'them' : 'it'} to "requires"`);
      if (extra.length) issues.push(`${name}: "requires" lists ${extra.join(', ')}, which no skill imported from ${key} requires; import ${extra.length > 1 ? 'them' : 'it'} under "skills" or remove ${extra.length > 1 ? 'them' : 'it'}`);
      // A recorded contradiction is intended. Say which guidance applies, so the agent's author can decide.
      for (const contradiction of namesOf(found.registry.contradictions)) {
        const sides = namesOf(contradiction?.sides).map(side => namesOf(side).filter(skill => installed.includes(skill)));
        if (sides.length !== 2 || sides.some(side => !side.length)) continue;
        notices.push(`${name}: ${sides[0].join(', ')} and ${sides[1].join(', ')} give different guidance on purpose (${contradiction.topic}). ${contradiction.rule}`);
      }
    }
  }
  return { issues, notices };
}

async function getJson(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.json();
}

async function readFromGitHub(source, ref) {
  const registry = await getJson(`https://raw.githubusercontent.com/${source}/${ref}/registry/skills.json`);
  if (Array.isArray(registry?.skills)) return { names: registry.skills.map(skill => skill.name), registry };
  // No registry: a skill is a folder that holds a SKILL.md, wherever the repository keeps it.
  const token = process.env.GITHUB_TOKEN;
  const tree = await getJson(`https://api.github.com/repos/${source}/git/trees/${ref}?recursive=1`, {
    accept: 'application/vnd.github+json',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  });
  if (!tree) throw new Error('no such repository or revision');
  if (tree.truncated) throw new Error('the repository has too many files to list');
  const names = tree.tree
    .filter(item => item.type === 'blob' && /(?:^|\/)[^/]+\/SKILL\.md$/.test(item.path))
    .map(item => item.path.split('/').at(-2));
  return { names, registry: null };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = args[0] === '--root' && args[1] ? args[1] : resolve(import.meta.dirname, '..');
  const { issues, notices } = await checkImportedSkills(root, readFromGitHub);
  for (const notice of notices) console.log(`Note: ${notice}`);
  if (issues.length) {
    console.error(`Skill check failed:\n${issues.map(issue => `- ${issue}`).join('\n')}`);
    process.exitCode = 1;
  } else console.log('Every imported skill exists at its pinned revision, with the skills it requires.');
}
