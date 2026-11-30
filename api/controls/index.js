'use strict';
const { getDb } = require('../../lib/db');
const { send, readBody, toPublic, fail, sha256, newShortId, ipHash } = require('../../lib/http');
const Z = require('../../public/assets/zlconv.js');

// Perlu filter ratingCount>0 dulu baru sort ratingAvg, biar lewat index {ratingCount:1, ratingAvg:-1} di db.js.
const SORTS = {
  new: { createdAt: -1, _id: -1 },
  old: { createdAt: 1, _id: 1 },
  top: { ratingAvg: -1, ratingCount: -1, createdAt: -1 },
  low: { ratingAvg: 1, ratingCount: -1, createdAt: -1 }
};

const MAX_CONTENT_BYTES = 2 * 1024 * 1024; // sedikit di atas batas client (±1,5 MB), validasi ulang di server
const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function list(req, res, controls) {
  const q = req.query || {};
  const sort = SORTS[q.sort] ? q.sort : 'new';
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(q.limit, 10) || 12));
  const search = String(q.q || '').trim().slice(0, 40);

  const filter = {};
  if (sort === 'top' || sort === 'low') filter.ratingCount = { $gt: 0 };
  if (search) {
    const rx = new RegExp(escapeRx(search), 'i');
    filter.$or = [{ title: rx }, { author: rx }];
  }

  const total = await controls.countDocuments(filter);
  const docs = await controls.find(filter).sort(SORTS[sort]).skip((page - 1) * limit).limit(limit).toArray();
  send(res, 200, { items: docs.map(toPublic), total, hasMore: page * limit < total });
}

async function upload(req, res, controls) {
  const body = readBody(req);
  if (!body || typeof body.content !== 'string' || !body.content.trim()) {
    return send(res, 400, { error: 'File tidak boleh kosong.' });
  }
  if (Buffer.byteLength(body.content, 'utf8') > MAX_CONTENT_BYTES) {
    return send(res, 400, { error: 'File terlalu besar (maksimal ±1,5 MB).' });
  }

  let data;
  try { data = Z.parseLoose(body.content); }   // juga menerima baris komentar // di awal (hasil converter)
  catch (e) { return send(res, 400, { error: 'File ini bukan JSON yang valid.' }); }

  let a;
  try { a = Z.analyze(data, { filename: body.filename }); }
  catch (e) { return send(res, 400, { error: e.message }); }
  // Format yang dikenal wajib punya tombol; JSON dari launcher lain ('other') tidak bisa dihitung tombolnya, jadi dilewati.
  if (a.detect.format !== 'other' && a.stats.buttons + a.stats.joysticks === 0) {
    return send(res, 400, { error: 'Layout kontrol kosong — tidak ada tombol yang bisa ditampilkan.' });
  }

  // Dedupe berdasarkan isi file apa adanya, bukan hasil parse ulang — biar konsisten sama cara orang cek "file yang sama".
  const hash = sha256(body.content.trim());
  const existing = await controls.findOne({ hash });
  if (existing) return send(res, 200, { id: existing.shortId, duplicate: true });

  const author = Z.cleanName(body.author, 40) || a.author || 'pengguna launcher';

  let shortId;
  for (let tries = 0; tries < 5; tries++) {
    const candidate = newShortId();
    if (!(await controls.findOne({ shortId: candidate }))) { shortId = candidate; break; }
  }
  if (!shortId) return send(res, 500, { error: 'Gagal membuat id, coba lagi.' });

  await controls.insertOne({
    shortId, hash,
    title: a.title, author,
    launcher: a.detect.launcher, launcherLabel: a.detect.label, format: a.detect.format, compat: a.compat,
    description: a.description, stats: a.stats, thumb: a.thumb,
    content: body.content,
    ratingAvg: 0, ratingCount: 0, ratingSum: 0, downloads: 0,
    sizeBytes: Buffer.byteLength(body.content, 'utf8'),
    createdAt: new Date(), uploaderHash: ipHash(req)
  });

  send(res, 200, { id: shortId, duplicate: false });
}

module.exports = async function handler(req, res) {
  try {
    const db = await getDb();
    const controls = db.collection('controls');
    if (req.method === 'GET') return await list(req, res, controls);
    if (req.method === 'POST') return await upload(req, res, controls);
    res.setHeader('Allow', 'GET, POST');
    send(res, 405, { error: 'Method tidak didukung.' });
  } catch (e) { fail(res, e); }
};
