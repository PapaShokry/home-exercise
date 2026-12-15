'use strict';

const { sendJson, fail, isAdmin, readBody } = require('../lib/http');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return fail(res, 405, 'method_not_allowed');
  const body = await readBody(req);
  const code = String(body.code || req.headers['x-admin-code'] || '');
  if (!process.env.ADMIN_CODE) {
    return fail(res, 503, 'server_not_configured', 'رمز الدخول غير مهيأ على السيرفر');
  }
  // reuse the constant-time comparison from the shared guard
  const probe = { headers: { 'x-admin-code': code } };
  if (!isAdmin(probe)) {
    await new Promise((r) => setTimeout(r, 400));
    return fail(res, 401, 'unauthorized', 'رمز الدخول غير صحيح');
  }
  return sendJson(res, 200, { ok: true });
};
