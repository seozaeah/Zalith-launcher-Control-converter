'use strict';
const { getDb } = require('../../../lib/db');
const { send, fail, ID_RE, paramFromPath } = require('../../../lib/http');

function slugify(s) {
  return String(s || 'control').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'control';
}

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(res, 405, { error: 'Method tidak didukung.' });
    }

    const id = (req.query && req.query.id) || paramFromPath(req, /\/api\/controls\/([^/]+)\/download/);
    if (!ID_RE.test(String(id || ''))) return send(res, 400, { error: 'Link control tidak valid.' });

    const db = await getDb();
    const controls = db.collection('controls');
    const doc = await controls.findOne({ shortId: id });
    if (!doc) return send(res, 404, { error: 'Control tidak ditemukan.' });

    controls.updateOne({ _id: doc._id }, { $inc: { downloads: 1 } }).catch((e) => console.error(e));

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="' + slugify(doc.title) + '.json"');
    res.setHeader('Cache-Control', 'no-store');
    res.end(doc.content);
  } catch (e) { fail(res, e); }
};
