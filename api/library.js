'use strict';

const crypto = require('node:crypto');
const store = require('../lib/store');
const { sendJson, fail, requireAdmin, readBody, handleError } = require('../lib/http');

const MAX_IMAGE_BYTES = 900 * 1024;

function stripForList(ex) {
  const copy = { ...ex };
  if (copy.image && copy.image.data) {
    copy.imageUrl = `/api/img?id=${encodeURIComponent(ex.id)}&v=${versionOf(ex)}`;
    copy.hasImage = true;
    delete copy.image;
  } else {
    copy.hasImage = false;
  }
  return copy;
}

function versionOf(ex) {
  const raw = (ex.image && ex.image.data) || '';
  return crypto.createHash('sha1').update(raw).digest('hex').slice(0, 8);
}

function cleanExercise(input) {
  const name = String(input.name || '').trim().slice(0, 80);
  if (!name) return { error: 'اكتب اسم التمرين' };
  const ex = {
    id: String(input.id || '').trim() || crypto.randomUUID(),
    name,
    sets: String(input.sets || '').trim().slice(0, 20),
    reps: String(input.reps || '').trim().slice(0, 30),
    hold: String(input.hold || '').trim().slice(0, 20),
    notes: String(input.notes || '').trim().slice(0, 1500),
    updatedAt: new Date().toISOString(),
  };
  if (input.image && input.image.data) {
    const data = String(input.image.data);
    if (data.length > MAX_IMAGE_BYTES * 1.4) return { error: 'الصورة كبيرة جداً' };
    ex.image = { mime: String(input.image.mime || 'image/jpeg'), data };
  }
  return { exercise: ex };
}

module.exports = async (req, res) => {
  try {
    if (!requireAdmin(req, res)) return;

    if (req.method === 'GET') {
      const library = await store.readLibrary();
      const exercises = library.exercises.map(stripForList);
      return sendJson(res, 200, { ok: true, exercises, updatedAt: library.updatedAt || null });
    }

    if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
    const body = await readBody(req);
    const action = String(body.action || 'save');

    if (action === 'delete') {
      const id = String(body.id || '');
      const library = await store.readLibrary({ fresh: true });
      const before = library.exercises.length;
      library.exercises = library.exercises.filter((ex) => ex.id !== id);
      if (library.exercises.length === before) return fail(res, 404, 'not_found');
      await store.writeLibrary(library);
      return sendJson(res, 200, { ok: true, deleted: id });
    }

    const { exercise, error } = cleanExercise(body.exercise || {});
    if (error) return fail(res, 400, 'invalid', error);

    const library = await store.readLibrary({ fresh: true });
    const index = library.exercises.findIndex((ex) => ex.id === exercise.id);
    if (index >= 0) {
      // keep the old picture when the form was saved without picking a new one
      if (!exercise.image && library.exercises[index].image) {
        exercise.image = library.exercises[index].image;
      }
      library.exercises[index] = exercise;
    } else {
      library.exercises.push(exercise);
    }
    await store.writeLibrary(library);
    return sendJson(res, 200, { ok: true, exercise: stripForList(exercise) });
  } catch (err) {
    return handleError(res, err);
  }
};
