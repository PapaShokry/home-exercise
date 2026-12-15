'use strict';

const store = require('../lib/store');
const { sendJson, fail, requireAdmin, readBody, handleError, todayCairo, dayList } = require('../lib/http');

function summarise(plan, today) {
  const week = dayList(7, today);
  const items = plan.items || [];
  const dayStats = week.map((date) => {
    const ticks = (plan.progress && plan.progress[date]) || {};
    const done = items.filter((it) => ticks[it.exerciseId] && ticks[it.exerciseId].done).length;
    return { date, done, total: items.length };
  });
  const todayStats = dayStats[dayStats.length - 1];
  const allDates = Object.keys(plan.progress || {}).sort();
  return {
    token: plan.token,
    patientName: plan.patientName || '',
    note: plan.note || '',
    createdAt: plan.createdAt || null,
    active: plan.active !== false,
    itemCount: items.length,
    today: todayStats,
    week: dayStats,
    lastTickAt: allDates.length
      ? Object.values(plan.progress[allDates[allDates.length - 1]] || {})
          .map((t) => t.at)
          .sort()
          .pop() || null
      : null,
  };
}

function cleanPlanInput(body) {
  const patientName = String(body.patientName || '').trim().slice(0, 60);
  if (!patientName) return { error: 'اكتب اسم المريض' };
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return { error: 'اختر تمرين واحد على الأقل' };
  return {
    plan: {
      patientName,
      note: String(body.note || '').trim().slice(0, 600),
      items: items.slice(0, 40).map((it) => ({
        exerciseId: String(it.exerciseId || ''),
        sets: String(it.sets || '').trim().slice(0, 20),
        reps: String(it.reps || '').trim().slice(0, 30),
        hold: String(it.hold || '').trim().slice(0, 20),
      })),
    },
  };
}

module.exports = async (req, res) => {
  try {
    if (!requireAdmin(req, res)) return;
    const today = todayCairo();

    if (req.method === 'GET') {
      const plans = await store.listPlans();
      return sendJson(res, 200, {
        ok: true,
        plans: plans.map((p) => summarise(p, today)),
      });
    }

    if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
    const body = await readBody(req);
    const action = String(body.action || 'create');

    if (action === 'delete') {
      const token = String(body.token || '');
      const plan = await store.readPlan(token);
      if (!plan) return fail(res, 404, 'not_found');
      await store.deletePlanFile(token);
      return sendJson(res, 200, { ok: true, deleted: token });
    }

    if (action === 'update' && body.token) {
      const existing = await store.readPlan(String(body.token));
      if (!existing) return fail(res, 404, 'not_found');
      const { plan: input, error } = cleanPlanInput(body);
      if (error) return fail(res, 400, 'invalid', error);
      existing.patientName = input.patientName;
      existing.note = input.note;
      existing.items = input.items;
      if (typeof body.active === 'boolean') existing.active = body.active;
      const saved = await store.writePlan(existing);
      return sendJson(res, 200, { ok: true, plan: summarise(saved, today), token: saved.token });
    }

    const { plan: input, error } = cleanPlanInput(body);
    if (error) return fail(res, 400, 'invalid', error);
    const plan = {
      token: store.newToken(),
      patientName: input.patientName,
      note: input.note,
      items: input.items,
      active: true,
      createdAt: new Date().toISOString(),
      progress: {},
    };
    const saved = await store.writePlan(plan);
    return sendJson(res, 200, { ok: true, plan: summarise(saved, today), token: saved.token });
  } catch (err) {
    return handleError(res, err);
  }
};
