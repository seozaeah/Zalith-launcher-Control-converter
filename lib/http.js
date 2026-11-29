'use strict';
const crypto = require('crypto');

const SALT = process.env.HASH_SALT || 'ganti-dengan-string-acak';

const ID_RE = /^[A-Za-z0-9_-]{6,24}$/;
const VOTER_RE = /^[A-Za-z0-9-]{8,64}$/;

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const clientIp = (req) =>
  String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
  (req.socket && req.socket.remoteAddress) || 'unknown';

// IP & id pemilih tidak pernah disimpan mentah, hanya hash bergaram.
const ipHash = (req) => sha256(SALT + '|ip|' + clientIp(req)).slice(0, 32);
const voterHash = (voter) => sha256(SALT + '|voter|' + voter).slice(0, 32);
const newShortId = () => crypto.randomBytes(6).toString('base64url'); // 8 karakter [A-Za-z0-9_-]

function send(res, status, body, headers) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (headers) Object.keys(headers).forEach((k) => res.setHeader(k, headers[k]));
  res.end(JSON.stringify(body));
}

function readBody(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { return null; } }
  return b && typeof b === 'object' ? b : null;
}

function toPublic(d) {
  return {
    id: d.shortId,
    title: d.title,
    author: d.author,
    launcher: d.launcher,
    launcherLabel: d.launcherLabel,
    format: d.format,
    compat: Array.isArray(d.compat) ? d.compat : null,   // dokumen lama belum punya; klien menurunkannya dari `launcher`
    description: d.description,
    stats: d.stats,
    thumb: d.thumb,
    ratingAvg: d.ratingAvg || 0,
    ratingCount: d.ratingCount || 0,
    downloads: d.downloads || 0,
    sizeBytes: d.sizeBytes,
    createdAt: d.createdAt
  };
}

function fail(res, e) {
  console.error(e);
  const setup = e && /MONGODB_URI/.test(String(e.message));
  send(res, 500, { error: setup ? e.message : 'Terjadi kesalahan di server.' });
}

// Cadangan kalau req.query tidak terisi dari rute dinamis [id] di runtime tertentu.
function paramFromPath(req, pattern) {
  const m = String((req && req.url) || '').match(pattern);
  return m ? decodeURIComponent(m[1]) : null;
}

module.exports = { ID_RE, VOTER_RE, sha256, ipHash, voterHash, newShortId, send, readBody, toPublic, fail, paramFromPath };
