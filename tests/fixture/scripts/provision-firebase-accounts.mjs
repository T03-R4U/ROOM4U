#!/usr/bin/env node
// ROOM4U PA5 #69 - tạo (hoặc tìm) 4 tài khoản test PA4 trên Firebase TEST project và ghi
// accounts.local.csv (alias, firebase_uid) cho lệnh build.
//
// Chỉ người có quyền quản trị Firebase test project chạy được (cần GOOGLE_APPLICATION_CREDENTIALS).
// Mật khẩu lấy từ biến môi trường S_A_PASSWORD, S_B_PASSWORD, A_A_PASSWORD, A_B_PASSWORD
// (đặt trong terminal hoặc CI secret), KHÔNG ghi vào repo, tài liệu, log hay bằng chứng.
// Dùng firebase-admin mà backend đã cài (BACKEND_DIR/node_modules), không cài thêm gì.
//
//   BACKEND_DIR=../../src/backend FIREBASE_PROJECT_ID=<test-project> node scripts/provision-firebase-accounts.mjs
//   Thêm --lookup-only để chỉ đọc UID của tài khoản đã có, không tạo mới.
import { createRequire } from 'node:module';
import { writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ACCOUNTS = [
  { alias: 'S-A', email: 'student-a@example.test', name: 'Student A', secret: 'S_A_PASSWORD' },
  { alias: 'S-B', email: 'student-b@example.test', name: 'Student B', secret: 'S_B_PASSWORD' },
  { alias: 'A-A', email: 'admin-a@example.test', name: 'Admin A', secret: 'A_A_PASSWORD' },
  { alias: 'A-B', email: 'admin-b@example.test', name: 'Admin B', secret: 'A_B_PASSWORD' },
];
const lookupOnly = process.argv.includes('--lookup-only');
const die = (m) => { console.error(`Lỗi: ${m}`); process.exit(1); };

const backendDir = process.env.BACKEND_DIR && resolve(process.env.BACKEND_DIR);
if (!backendDir || !existsSync(join(backendDir, 'package.json'))) die('Đặt BACKEND_DIR trỏ tới src/backend (đã npm install)');
const projectId = process.env.FIREBASE_PROJECT_ID;
if (!projectId) die('Đặt FIREBASE_PROJECT_ID là Firebase TEST project');
if (/prod/i.test(projectId)) die('Tên project có chữ "prod": script chỉ dành cho test project');
if (process.env.FIREBASE_AUTH_EMULATOR_HOST) die('Backend không chấp nhận emulator; bỏ FIREBASE_AUTH_EMULATOR_HOST');

let admin;
try {
  const require = createRequire(join(backendDir, 'package.json'));
  admin = require('firebase-admin');
} catch {
  die('Không tìm thấy firebase-admin trong BACKEND_DIR. Chạy npm install trong src/backend trước.');
}
const app = admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId }, 'room4u-fixture');
const auth = app.auth();

const rows = ['alias,firebase_uid'];
for (const a of ACCOUNTS) {
  let user = null;
  try { user = await auth.getUserByEmail(a.email); } catch (e) { if (e?.code !== 'auth/user-not-found') throw e; }
  if (!user && !lookupOnly) {
    const password = process.env[a.secret];
    if (!password) { console.error(`Bỏ qua ${a.alias}: chưa đặt ${a.secret}`); continue; }
    user = await auth.createUser({ email: a.email, password, displayName: a.name, emailVerified: true });
    console.log(`Đã tạo ${a.alias} (${a.email})`);
  } else if (user) {
    console.log(`Đã có ${a.alias} (${a.email})`);
  } else {
    console.error(`Chưa có ${a.alias} (${a.email}) trên Firebase`);
    continue;
  }
  rows.push(`${a.alias},${user.uid}`);
}
await app.delete();
const out = process.env.ACCOUNTS_CSV ? resolve(process.env.ACCOUNTS_CSV) : join(ROOT, 'accounts.local.csv');
writeFileSync(out, rows.join('\n') + '\n');
console.log(`Đã ghi ${rows.length - 1} UID vào ${out} (file này đã nằm trong .gitignore)`);
