'use strict';
const { MongoClient } = require('mongodb');

// Koneksi dipakai ulang antar invokasi selama instance function masih hangat.
const cache = global.__zlMongo || (global.__zlMongo = { promise: null, indexed: false });

async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI belum diatur di environment variables.');

  if (!cache.promise) {
    cache.promise = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 }).connect();
  }
  let client;
  try { client = await cache.promise; }
  catch (e) { cache.promise = null; throw e; }

  const db = client.db(process.env.MONGODB_DB || 'zalith_controls');

  if (!cache.indexed) {
    const controls = db.collection('controls');
    const ratings = db.collection('ratings');
    await Promise.all([
      controls.createIndex({ shortId: 1 }, { unique: true }),
      controls.createIndex({ hash: 1 }, { unique: true }),
      controls.createIndex({ createdAt: -1, _id: -1 }),
      controls.createIndex({ ratingCount: 1, ratingAvg: -1 }),
      controls.createIndex({ uploaderHash: 1, createdAt: -1 }),
      ratings.createIndex({ controlId: 1, voter: 1 }, { unique: true }),
      ratings.createIndex({ ipHash: 1, updatedAt: -1 })
    ]);
    cache.indexed = true;
  }
  return db;
}

module.exports = { getDb };
