// Agent definitions: agents/<name>/AGENT.md (the agent) and agents/<name>/skills.json
// (the skills it imports, the repositories they come from, and the revision each is pinned to).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseDocument } from 'yaml';

export const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// A tag, branch or commit. Kept to characters that are safe on a command line.
export const REF = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
// A GitHub repository that holds skills, written owner/repo.
export const SOURCE = /^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/;
export const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
// The Skills CLI that installs the skills, pinned so an install is repeatable.
export const SKILLS_CLI = 'skills@1.7.4';
// Where an agent sits in the software development lifecycle.
export const STAGES = ['plan', 'design', 'build', 'review', 'test', 'release', 'operate'];

export function parseAgent(text, where = 'AGENT.md') {
  const match = /^(?:﻿)?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/u.exec(text);
  if (!match) throw new Error(`${where}: missing YAML frontmatter`);
  const document = parseDocument(match[1], { uniqueKeys: true });
  if (document.errors.length) throw new Error(`${where}: invalid YAML: ${document.errors[0].message}`);
  const data = document.toJS();
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`${where}: frontmatter must be a mapping`);
  if (typeof data.name !== 'string' || !NAME.test(data.name) || data.name.length > 64) {
    throw new Error(`${where}: name must be lowercase letters, digits and single hyphens, at most 64 characters`);
  }
  if (typeof data.description !== 'string' || !data.description.trim() || data.description.length > 1024 || /[\r\n]/.test(data.description)) {
    throw new Error(`${where}: description must be one line of 1 to 1024 characters`);
  }
  const version = data.metadata?.version;
  if (typeof version !== 'string' || !SEMVER.test(version)) {
    throw new Error(`${where}: metadata.version must be a quoted "MAJOR.MINOR.PATCH" string`);
  }
  const body = match[2].replace(/\r\n/g, '\n').trim();
  if (!body) throw new Error(`${where}: the agent has no instructions`);
  return { name: data.name, description: data.description.trim(), version, body };
}

// skills.json lists one entry per repository the agent imports skills from:
//   source    the GitHub repository, as owner/repo
//   ref       the tag, branch or commit the skills are pinned to
//   skills    the skills AGENT.md names
//   requires  skills those need in order to work (optional); installed with them
export function parseSkillsManifest(text, where = 'skills.json') {
  let data;
  try { data = JSON.parse(text); } catch (error) { throw new Error(`${where}: invalid JSON: ${error.message}`); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`${where}: must be an object`);
  if (!Array.isArray(data.sources)) throw new Error(`${where}: sources must be a list, with one entry per repository`);
  const isNames = value => Array.isArray(value) && value.every(name => typeof name === 'string' && NAME.test(name));
  const seen = new Set();
  const sources = data.sources.map((entry, index) => {
    const at = `${where}: sources[${index}]`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`${at} must be an object`);
    if (typeof entry.source !== 'string' || !SOURCE.test(entry.source)) throw new Error(`${at}.source must be a GitHub repository written as owner/repo`);
    if (typeof entry.ref !== 'string' || !REF.test(entry.ref)) throw new Error(`${at}.ref must be a tag, branch or commit`);
    if (!isNames(entry.skills) || !entry.skills.length) throw new Error(`${at}.skills must be a list of skill names`);
    const requires = entry.requires ?? [];
    if (!isNames(requires)) throw new Error(`${at}.requires must be a list of skill names`);
    // Skills from every source install into one folder, so a name can be used once.
    for (const name of [...entry.skills, ...requires]) {
      if (seen.has(name)) throw new Error(`${where}: skill "${name}" is listed twice`);
      seen.add(name);
    }
    return { source: entry.source, ref: entry.ref, skills: [...entry.skills], requires: [...requires] };
  });
  if (new Set(sources.map(entry => entry.source.toLowerCase())).size !== sources.length) {
    throw new Error(`${where}: a source is listed twice; give each repository one entry and one ref`);
  }
  // `skills` is every skill the instructions name, across the sources.
  return { sources, skills: sources.flatMap(entry => entry.skills) };
}

export function listAgents(root) {
  const directory = join(root, 'agents');
  if (!existsSync(directory)) return [];
  return readdirSync(directory).filter(name => statSync(join(directory, name)).isDirectory()).sort();
}

export function loadAgent(root, name) {
  if (!NAME.test(name)) throw new Error(`Invalid agent name: ${name}`);
  const directory = join(root, 'agents', name);
  const file = join(directory, 'AGENT.md');
  if (!existsSync(file)) {
    const known = listAgents(root);
    throw new Error(`Unknown agent: ${name}. Available: ${known.join(', ') || 'none'}.`);
  }
  const agent = parseAgent(readFileSync(file, 'utf8'), `agents/${name}/AGENT.md`);
  if (agent.name !== name) throw new Error(`agents/${name}/AGENT.md: name must match the folder`);
  const manifest = join(directory, 'skills.json');
  const skills = existsSync(manifest)
    ? parseSkillsManifest(readFileSync(manifest, 'utf8'), `agents/${name}/skills.json`)
    : { sources: [], skills: [] };
  return { ...agent, skills };
}

// Skill names the agent's instructions mention in code formatting.
export function namedInBody(body, names) {
  return names.filter(name => body.includes(`\`${name}\``));
}

export function findDefinitionIssues(root) {
  const issues = [];
  const names = listAgents(root);
  if (!names.length) issues.push('The repository contains no agents');
  for (const name of names) {
    if (!NAME.test(name)) { issues.push(`agents/${name}: folder name is not a valid agent name`); continue; }
    let agent;
    try { agent = loadAgent(root, name); } catch (error) { issues.push(error.message); continue; }
    // An imported skill that the instructions never mention would be installed and never used.
    for (const skill of agent.skills.skills) {
      if (!agent.body.includes(`\`${skill}\``)) {
        issues.push(`agents/${name}: skills.json imports "${skill}" but AGENT.md never names it; say where the agent should use it, or remove it`);
      }
    }
  }
  return issues;
}
