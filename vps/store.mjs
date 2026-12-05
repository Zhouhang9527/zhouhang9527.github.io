import {createHash, randomBytes, scryptSync, timingSafeEqual} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';

export const digest = value => createHash('sha256').update(value).digest('hex');
export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 200) throw new Error('Use a password of 12–200 characters.');
  return salt + ':' + scryptSync(password, Buffer.from(salt, 'hex'), 64).toString('hex');
}
export function passwordOK(password, expected) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 200) return false;
  const [salt, key] = expected.split(':');
  return timingSafeEqual(Buffer.from(hashPassword(password, salt).split(':')[1], 'hex'), Buffer.from(key, 'hex'));
}
export function database(dir) {
  mkdirSync(dir, {recursive: true, mode: 0o700});
  const db = new DatabaseSync(join(dir, 'blog.sqlite'));
  db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON;");
  db.exec([
    'CREATE TABLE IF NOT EXISTS drafts (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, summary TEXT NOT NULL, body TEXT NOT NULL, version INTEGER NOT NULL, date TEXT NOT NULL);',
    'CREATE TABLE IF NOT EXISTS article_versions (id TEXT NOT NULL, version INTEGER NOT NULL, slug TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL, body TEXT NOT NULL, date TEXT NOT NULL, html TEXT NOT NULL, PRIMARY KEY(id,version));',
    'CREATE TABLE IF NOT EXISTS releases (id INTEGER PRIMARY KEY, created TEXT NOT NULL, label TEXT NOT NULL, snapshot TEXT NOT NULL);',
    'CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);',
    'CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL);',
    "CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY, path TEXT NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL, created TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','visible','hidden')));",
    'CREATE INDEX IF NOT EXISTS comment_page ON comments (path,status,id);',
    'CREATE INDEX IF NOT EXISTS comment_moderation ON comments (status,id);'
  ].join('\n'));
  const initialized = db.prepare("SELECT v FROM settings WHERE k='active'").get();
  if (!initialized) transaction(db, () => {
    const id = db.prepare('INSERT INTO releases(created,label,snapshot) VALUES(?,?,?)').run(new Date().toISOString(), 'GitHub Pages 基础版', '[]').lastInsertRowid;
    db.prepare("INSERT INTO settings(k,v) VALUES('active',?)").run(String(id));
  });
  return db;
}
export function transaction(db, run) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = run(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
export const getActive = db => db.prepare("SELECT id,created,label,snapshot FROM releases WHERE id=(SELECT v FROM settings WHERE k='active')").get();
export function activate(db,id) { db.prepare("UPDATE settings SET v=? WHERE k='active'").run(String(id)); }
