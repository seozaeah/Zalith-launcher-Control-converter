'use strict';
const { getDb } = require('../../../lib/db');
const Z = require('../../../public/assets/zlconv.js');
const { send, fail, toPublic, ID_RE, VOTER_RE, voterHash, paramFromPath } = require('../../../lib/http');

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(res, 405, { error: 'Method tidak didukung.' });
    }

    const id = (req.query && req.query.id) || paramFromPath(req, /\/api\/controls\/([^/?]+)/);
    if (!ID_RE.test(String(id || ''))) return send(res, 400, { error: 'Link control tidak valid.' });

    const db = await getDb();
    const doc = await db.collection('controls').findOne({ shortId: id });
    if (!doc) return send(res, 404, { error: 'Control tidak ditemukan.' });

    // ?raw=1 -> isi file JSON asli apa adanya, dipakai converter client-side (Z.toZL2) buat pratinjau.
    if (req.query && req.query.raw) {
      let data;
      try { data = Z.parseLoose(doc.content); }
      catch (e) { return send(res, 500, { error: 'Isi file rusak di server.' }); }
      return send(res, 200, data);
    }

    const pub = toPublic(doc);
    pub.mine = 0;
    const voterRaw = req.headers['x-voter'];
    if (voterRaw && VOTER_RE.test(String(voterRaw))) {
      const rating = await db.collection('ratings').findOne({ controlId: doc.shortId, voter: voterHash(String(voterRaw)) });
      if (rating) pub.mine = rating.stars;
    }
    send(res, 200, pub);
  } catch (e) { fail(res, e); }
};
