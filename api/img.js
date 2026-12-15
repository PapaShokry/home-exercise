'use strict';

const store = require('../lib/store');

// Pictures are served as real image bytes so the browser caches them and the
// JSON payloads stay small enough for a phone on mobile data.
module.exports = async (req, res) => {
  try {
    const id = String((req.query && req.query.id) || '');
    if (!id) {
      res.statusCode = 404;
      return res.end();
    }
    const library = await store.readLibrary();
    const ex = store.findExercise(library, id);
    if (!ex || !ex.image || !ex.image.data) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.end('no image');
    }
    const buf = Buffer.from(ex.image.data, 'base64');
    res.statusCode = 200;
    res.setHeader('Content-Type', ex.image.mime || 'image/jpeg');
    res.setHeader('Content-Length', String(buf.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.end(buf);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('error');
  }
};
