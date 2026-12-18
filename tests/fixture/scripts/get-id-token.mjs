#!/usr/bin/env node
// ROOM4U PA5 - lấy Firebase ID token cho một tài khoản test để gọi API (TC-02, TC-06, TC-16...).
// Token ghi vào .tokens/<alias>.token (đã gitignore), KHÔNG in ra màn hình, KHÔNG đưa vào bằng chứng.
// Token hết hạn sau khoảng 60 phút; TC-02 cần token đã hết hạn thì giữ file cũ > 61 phút.
//
//   FIREBASE_WEB_API_KEY=<web api key của test project> S_A_PASSWORD=... node scripts/get-id-token.mjs S-A
//   (PowerShell: $env:FIREBASE_WEB_API_KEY="..."; $env:S_A_PASSWORD="..."; node scripts/get-id-token.mjs S-A)
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ACCOUNTS = {
  'S-A': ['student-a@example.test', 'S_A_PASSWORD'],
  'S-B': ['student-b@example.test', 'S_B_PASSWORD'],
  'A-A': ['admin-a@example.test', 'A_A_PASSWORD'],
  'A-B': ['admin-b@example.test', 'A_B_PASSWORD'],
};
const die = (m) => { console.error(`Lỗi: ${m}`); process.exit(1); };
const alias = process.argv[2];
if (!ACCOUNTS[alias]) die(`Dùng một trong: ${Object.keys(ACCOUNTS).join(', ')}`);
const [email, secret] = ACCOUNTS[alias];
const key = process.env.FIREBASE_WEB_API_KEY;
const password = process.env[secret];
if (!key) die('Đặt FIREBASE_WEB_API_KEY (Project settings > General > Web API key của test project)');
if (!password) die(`Đặt ${secret} trong terminal hoặc CI secret`);

const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(key)}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email, password, returnSecureToken: true }),
});
const body = await res.json().catch(() => ({}));
if (!res.ok || !body.idToken) die(`Đăng nhập ${alias} thất bại: ${body?.error?.message ?? res.status}`);
const dir = join(ROOT, '.tokens');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${alias}.token`), body.idToken, { mode: 0o600 });
const expires = new Date(Date.now() + Number(body.expiresIn ?? 3600) * 1000);
console.log(`Đã lưu token ${alias} vào .tokens/${alias}.token, hết hạn khoảng ${expires.toISOString()}`);
