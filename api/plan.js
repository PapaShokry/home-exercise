'use strict';

const crypto = require('node:crypto');
const store = require('../lib/store');
const { sendJson, fail, handleError, todayCairo, dayList } = require('../lib/http');

function versionOf(ex) {
  const raw = (ex.image && ex.image.data) || '';
  return crypto.createHash('sha1').update(raw).digest('hex').slice(0, 8);
}

function streakFor(plan, today) {
  const items = plan.items || [];
  if (!items.length) return 0;
  let streak = 0;
  const days = dayList(60, today);
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const date = days[i];
    const ticks = (plan.progress && plan.progress[date]) || {};
    const done = items.filter((it) => ticks[it.exerciseId] && ticks[it.exerciseId].done).length;
    const complete = done === items.length;
    if (complete) streak += 1;
    else if (i === days.length - 1) continue; // today may still be in progress
    else break;
  }
  return streak;
}

module.exports = async (req, res) => {
  try {
    if (req.method !== 'GET') return fail(res, 405, 'method_not_allowed');
    const token = String((req.query && req.query.t) || '');
    const plan = await store.readPlan(token);
    if (!plan) return fail(res, 404, 'not_found', 'الرابط غير صحيح أو البرنامج مش موجود');
    if (plan.active === false) {
      return fail(res, 410, 'inactive', 'البرنامج ده متوقف. كلّم المعالج.');
    }

    const library = await store.readLibrary();
    const today = todayCairo();
    const todayTicks = (plan.progress && plan.progress[today]) || {};

    const items = (plan.items || [])
      .map((it) => {
        const ex = store.findExercise(library, it.exerciseId);
        if (!ex) return null;
        return {
          exerciseId: it.exerciseId,
          name: ex.name,
          sets: it.sets || ex.sets || '',
          reps: it.reps || ex.reps || '',
          hold: it.hold || ex.hold || '',
          notes: ex.notes || '',
          imageUrl: ex.image && ex.image.data ? `/api/img?id=${encodeURIComponent(ex.id)}&v=${versionOf(ex)}` : null,
          done: !!(todayTicks[it.exerciseId] && todayTicks[it.exerciseId].done),
        };
      })
      .filter(Boolean);

    const week = dayList(7, today).map((date) => {
      const ticks = (plan.progress && plan.progress[date]) || {};
      const done = items.filter((it) => ticks[it.exerciseId] && ticks[it.exerciseId].done).length;
      return { date, done, total: items.length };
    });

    return sendJson(res, 200, {
      ok: true,
      patientName: plan.patientName || '',
      note: plan.note || '',
      today,
      items,
      week,
      streak: streakFor(plan, today),
    });
  } catch (err) {
    return handleError(res, err);
  }
};
