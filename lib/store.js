'use strict';

// Storage layer: one private GitHub repo holds the library and one JSON file per
// patient plan. Nothing is stored on the visitor's device as the source of truth;
// the browser only keeps a copy so the checklist still opens without a network.

const crypto = require('node:crypto');

const REPO = process.env.GH_DATA_REPO || 'PapaShokry/home-exercise-data';
const TOKEN = process.env.GH_TOKEN || '';
const BRANCH = process.env.GH_BRANCH || 'main';
const API = 'https://api.github.com';

function assertConfigured() {
  if (!TOKEN) {
    const e = new Error('server_not_configured');
    e.code = 'server_not_configured';
    throw e;
  }
}

async function gh(path, opts = {}) {
  assertConfigured();
  const res = await fetch(API + path, {
    ...opts,
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'home-exercise-app',
      ...(opts.headers || {}),
    },
    cache: 'no-store',
  });
  return res;
}

async function readJson(path) {
  const res = await gh(`/repos/${REPO}/contents/${encodeURI(path)}?ref=${BRANCH}`);
  if (res.status === 404) return { data: null, sha: null };
  if (!res.ok) throw new Error(`read ${path}: ${res.status} ${await res.text()}`);
  const body = await res.json();
  const text = Buffer.from(body.content, 'base64').toString('utf8');
  return { data: JSON.parse(text), sha: body.sha };
}

async function writeJson(path, data, message, sha) {
  const payload = {
    message,
    content: Buffer.from(JSON.stringify(data, null, 2)).toString('base64'),
    branch: BRANCH,
  };
  if (sha) payload.sha = sha;
  const res = await gh(`/repos/${REPO}/contents/${encodeURI(path)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = new Error(`write ${path}: ${res.status} ${await res.text()}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Read-modify-write with a couple of retries: two ticks landing together would
// otherwise overwrite each other, because the contents API is not transactional.
async function updateJson(path, mutate, message) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data, sha } = await readJson(path);
    const next = await mutate(data);
    if (next === null) return null;
    try {
      await writeJson(path, next, message, sha);
      return next;
    } catch (err) {
      if (err.status === 409 || err.status === 422) {
        await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw new Error('write_conflict');
}

// ---- library -------------------------------------------------------------

let libraryCache = { data: null, at: 0 };
const LIBRARY_TTL_MS = 20 * 1000;

async function readLibrary({ fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && libraryCache.data && now - libraryCache.at < LIBRARY_TTL_MS) {
    return libraryCache.data;
  }
  const { data } = await readJson('library.json');
  const library = data || { version: 1, exercises: [] };
  if (!Array.isArray(library.exercises)) library.exercises = [];
  libraryCache = { data: library, at: now };
  return library;
}

async function writeLibrary(library) {
  const { sha } = await readJson('library.json');
  library.version = 1;
  library.updatedAt = new Date().toISOString();
  await writeJson('library.json', library, 'library: update exercises', sha);
  libraryCache = { data: library, at: Date.now() };
  return library;
}

function findExercise(library, id) {
  return (library.exercises || []).find((ex) => ex.id === id) || null;
}

// ---- plans ---------------------------------------------------------------

const PLAN_DIR = 'plans';

function planPath(token) {
  return `${PLAN_DIR}/${token}.json`;
}

function newToken() {
  return crypto.randomBytes(12).toString('base64url');
}

async function readPlan(token) {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(token || '')) return null;
  const { data } = await readJson(planPath(token));
  return data;
}

async function listPlans() {
  const res = await gh(`/repos/${REPO}/contents/${PLAN_DIR}?ref=${BRANCH}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`list plans: ${res.status} ${await res.text()}`);
  const files = await res.json();
  if (!Array.isArray(files)) return [];
  const names = files
    .filter((f) => f.type === 'file' && f.name.endsWith('.json'))
    .map((f) => f.name);
  const plans = [];
  for (const name of names) {
    try {
      const { data } = await readJson(`${PLAN_DIR}/${name}`);
      if (data) plans.push(data);
    } catch (_) {
      /* skip an unreadable file rather than failing the whole list */
    }
  }
  plans.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return plans;
}

async function writePlan(plan) {
  const { sha } = await readJson(planPath(plan.token));
  plan.updatedAt = new Date().toISOString();
  await writeJson(planPath(plan.token), plan, `plan ${plan.token}: ${plan.patientName || ''}`, sha);
  return plan;
}

async function deletePlanFile(token) {
  const { sha } = await readJson(planPath(token));
  if (!sha) return false;
  const res = await gh(`/repos/${REPO}/contents/${encodeURI(planPath(token))}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `plan ${token}: delete`, sha, branch: BRANCH }),
  });
  return res.ok;
}

module.exports = {
  REPO,
  BRANCH,
  readJson,
  writeJson,
  updateJson,
  readLibrary,
  writeLibrary,
  findExercise,
  readPlan,
  writePlan,
  listPlans,
  deletePlanFile,
  newToken,
  planPath,
};
