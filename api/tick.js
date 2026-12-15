'use strict';

const store = require('../lib/store');
const { sendJson, fail, handleError, readBody, todayCairo } = require('../lib/http');

// A patient ticks a box. The day always comes from the server clock in Cairo,
// so the checklist cannot be back-dated or forward-dated from the phone.
module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
    const body = await readBody(req);
    const token = String(body.token || '');
    const exerciseId = String(body.exerciseId || '');
    const done = body.done !== false;
    if (!token || !exerciseId) return fail(res, 400, 'invalid');

    const today = todayCairo();
    let updated = null;
    let notFound = false;

    updated = await store.updateJson(
      store.planPath(token),
      (plan) => {
        if (!plan) {
          notFound = true;
          return null;
        }
        if (!(plan.items || []).some((it) => it.exerciseId === exerciseId)) {
          notFound = true;
          return null;
        }
        plan.progress = plan.progress || {};
        plan.progress[today] = plan.progress[today] || {};
        if (done) {
          plan.progress[today][exerciseId] = { done: true, at: new Date().toISOString() };
        } else {
          delete plan.progress[today][exerciseId];
        }
        return plan;
      },
      `tick ${token}: ${exerciseId} ${done ? 'done' : 'undone'}`
    );

    if (notFound || !updated) return fail(res, 404, 'not_found');

    const ticks = (updated.progress && updated.progress[today]) || {};
    const total = (updated.items || []).length;
    const doneCount = (updated.items || []).filter((it) => ticks[it.exerciseId] && ticks[it.exerciseId].done).length;

    return sendJson(res, 200, {
      ok: true,
      date: today,
      done: doneCount,
      total,
      savedAt: new Date().toISOString(),
    });
  } catch (err) {
    return handleError(res, err);
  }
};
