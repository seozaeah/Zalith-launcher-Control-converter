'use strict';
const { getDb } = require('../../../lib/db');
const { send, fail, readBody, ID_RE, VOTER_RE, voterHash, ipHash, paramFromPath } = require('../../../lib/http');

const round1 = (v) => Math.round(v * 10) / 10;

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return send(res, 405, { error: 'Method tidak didukung.' });
    }

    const id = (req.query && req.query.id) || paramFromPath(req, /\/api\/controls\/([^/]+)\/rate/);
    if (!ID_RE.test(String(id || ''))) return send(res, 400, { error: 'Link control tidak valid.' });

    const body = readBody(req);
    const stars = body && Number(body.stars);
    const voterRaw = body && body.voter;
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return send(res, 400, { error: 'Nilai rating harus 1 sampai 5.' });
    if (!voterRaw || !VOTER_RE.test(String(voterRaw))) return send(res, 400, { error: 'Identitas pemberi nilai tidak valid.' });

    const db = await getDb();
    const controls = db.collection('controls');
    const ratings = db.collection('ratings');

    const doc = await controls.findOne({ shortId: id });
    if (!doc) return send(res, 404, { error: 'Control tidak ditemukan.' });

    const voter = voterHash(String(voterRaw));
    const now = new Date();
    const existing = await ratings.findOne({ controlId: id, voter });

    let delta, countDelta;
    if (existing) {
      delta = stars - existing.stars; countDelta = 0;
      await ratings.updateOne({ _id: existing._id }, { $set: { stars, updatedAt: now, ipHash: ipHash(req) } });
    } else {
      delta = stars; countDelta = 1;
      await ratings.insertOne({ controlId: id, voter, stars, ipHash: ipHash(req), createdAt: now, updatedAt: now });
    }

    // Jumlah & hitungan disimpan incremental (ratingSum field internal, gak pernah diexpose lewat toPublic),
    // ratingAvg dihitung ulang dari situ tiap kali biar gak ada pembagian berulang yang numpuk galat pembulatan.
    await controls.updateOne({ _id: doc._id }, { $inc: { ratingSum: delta, ratingCount: countDelta } });
    const updated = await controls.findOne({ _id: doc._id }, { projection: { ratingSum: 1, ratingCount: 1 } });
    const ratingAvg = updated.ratingCount ? round1(updated.ratingSum / updated.ratingCount) : 0;
    await controls.updateOne({ _id: doc._id }, { $set: { ratingAvg } });

    send(res, 200, { mine: stars, ratingAvg, ratingCount: updated.ratingCount });
  } catch (e) { fail(res, e); }
};
