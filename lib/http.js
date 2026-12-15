'use strict';

const crypto = require('node:crypto');

const TZ = 'Africa/Cairo';

// Today's date in the clinic's timezone, as YYYY-MM-DD. The server decides the
// day, not the phone, so a wrong phone clock cannot file a tick on the wrong day.
function todayCairo() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return parts;
}

function dayList(count, endDate) {
  const days = [];
  const [y, m, d] = String(endDate).split('-').map(Number);
  const base = Date.UTC(y, m - 1, d);
  for (let i = count - 1; i >= 0; i -= 1) {
    const t = new Date(base - i * 86400000);
    days.push(t.toISOString().slice(0, 10));
  }
  return days;
}

function sendJson(res, status, body, extraHeaders) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  }
  res.end(JSON.stringify(body));
}

function fail(res, status, code, message) {
  sendJson(res, status, { ok: false, code, message: message || code });
}

function hash(s) {
  return crypto.createHash('sha256').update(String(s)).digest();
}

// Shared passcode for the therapist console. There are no accounts: one code,
// compared in constant time, kept in a Vercel environment variable.
function isAdmin(req) {
  const want = process.env.ADMIN_CODE || '';
  if (!want) return false;
  const given = req.headers['x-admin-code'] || '';
  if (!given || String(given).length > 200) return false;
  const a = hash(given);
  const b = hash(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requireAdmin(req, res) {
  if (isAdmin(req)) return true;
  fail(res, 401, 'unauthorized', 'رمز الدخول غير صحيح');
  return false;
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (_) {
    return {};
  }
}

function handleError(res, err) {
  const code = err && err.code === 'server_not_configured' ? 'server_not_configured' : 'server_error';
  const status = code === 'server_not_configured' ? 503 : 500;
  sendJson(res, status, {
    ok: false,
    code,
    message:
      code === 'server_not_configured'
        ? 'الخدمة غير مهيأة على السيرفر'
        : 'حدث خطأ غير متوقع، جرّب تاني',
  });
}

module.exports = { TZ, todayCairo, dayList, sendJson, fail, isAdmin, requireAdmin, readBody, handleError };
