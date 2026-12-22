#!/usr/bin/env node
// ROOM4U PA5 #69 - dựng, reset và seed DS-FUNC theo PA4 §3.5.
// Chạy được trên Windows, macOS, Linux. Chỉ cần Node 22 (backend đã yêu cầu) và psql.
// Không dùng gói npm nào.  Cách dùng: node tests/fixture/scripts/fixture.mjs help
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---- cấu hình: biến môi trường, rồi fixture.env (không ghi đè biến đã có) ----
const envFile = process.env.FIXTURE_ENV ?? join(ROOT, 'fixture.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    const value = m[2].replace(/^(['"])(.*)\1$/, '$2');
    if (process.env[m[1]] === undefined && value !== '') process.env[m[1]] = value;
  }
}
const cfg = {
  PGHOST: '127.0.0.1', PGPORT: '5432', PGUSER: 'room4u_migrator',
  FUNC_DB: 'room4u_func', F0_TEMPLATE_DB: 'room4u_func_f0', APP_ROLE: 'room4u_app',
  ACCOUNTS_CSV: join(ROOT, 'accounts.local.csv'), RESET_MODE: 'template',
  RUNS_DIR: join(ROOT, 'runs'), BACKEND_DIR: '', PSQL: 'psql',
};
for (const k of Object.keys(cfg)) if (process.env[k]) cfg[k] = process.env[k];
for (const k of ['ACCOUNTS_CSV', 'RUNS_DIR', 'BACKEND_DIR']) {
  if (cfg[k] && !isAbsolute(cfg[k])) cfg[k] = resolve(ROOT, cfg[k]);
}

const die = (msg) => { console.error(`Lỗi: ${msg}`); process.exit(1); };
const info = (msg) => console.error(`-> ${msg}`);
const [cmd = 'help', ...args] = process.argv.slice(2);

// PA4 §3.5.4 và E3: fixture chỉ chạy trên database test riêng. Quy tắc tên giống backend #77
// (ROOM4U_PROFILE=test chỉ nhận room4u_func... hoặc room4u_test...), áp cho cả FUNC_DB lẫn F0.
// Database demo/release không bao giờ được nhận, kể cả khi đang trống.
const TEST_DB_NAME = /^room4u_(?:func|test)(?:_[a-z0-9]+)*$/;
const NOT_TEST_PART = /_(?:release|demo|prod|production|live)(?=_|$)/;
function checkConfig() {
  if (process.env.NODE_ENV === 'production') die('NODE_ENV=production: fixture không chạy trong tiến trình production');
  if (process.env.ROOM4U_PROFILE && process.env.ROOM4U_PROFILE !== 'test') {
    die(`ROOM4U_PROFILE=${process.env.ROOM4U_PROFILE}: fixture chỉ dùng với profile test`);
  }
  for (const k of ['FUNC_DB', 'F0_TEMPLATE_DB']) {
    if (!TEST_DB_NAME.test(cfg[k]) || NOT_TEST_PART.test(cfg[k])) {
      die(`${k}=${cfg[k]} không phải tên database test. Chỉ nhận room4u_func hoặc room4u_test, có thể thêm hậu tố _<chữ-số>
(ví dụ room4u_func_f0, room4u_test_thong), không chứa release, demo, prod hay live.`);
    }
  }
  if (!/^[a-z_][a-z0-9_]*$/.test(cfg.APP_ROLE)) die(`APP_ROLE không hợp lệ: ${cfg.APP_ROLE}`);
  if (cfg.FUNC_DB === cfg.F0_TEMPLATE_DB) die('FUNC_DB và F0_TEMPLATE_DB phải là hai database khác nhau');
  if (!['template', 'inplace'].includes(cfg.RESET_MODE)) die('RESET_MODE phải là template hoặc inplace');
}
if (cmd !== 'help') checkConfig();

// Mỗi database có thư mục runs riêng, để hai DS-FUNC chạy song song không ghi lẫn vào nhau.
const RUNS = join(cfg.RUNS_DIR, cfg.FUNC_DB);
const CURRENT = join(RUNS, 'CURRENT.json');

function optionValue(list, name) {
  const i = list.findIndex((a) => a === name || a.startsWith(`${name}=`));
  if (i < 0) return null;
  return list[i].startsWith(`${name}=`) ? list[i].slice(name.length + 1) : (list[i + 1] ?? null);
}

const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const pgEnv = { ...process.env, PGHOST: cfg.PGHOST, PGPORT: cfg.PGPORT, PGUSER: cfg.PGUSER, PGCLIENTENCODING: 'UTF8' };

// Chạy psql. Mật khẩu chỉ đi qua biến môi trường PGPASSWORD, không bao giờ in ra.
// Trên Windows psql in CRLF, nên đổi về LF trước khi so sánh hoặc ghi file.
const lf = (s) => s.replace(/\r\n/g, '\n');
function psql(db, args, { input, quiet = true, allowFail = false } = {}) {
  const r = spawnSync(cfg.PSQL, ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', db, ...args],
    { env: pgEnv, encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) die(`Không chạy được psql (${r.error.code}). Cài PostgreSQL client hoặc đặt PSQL tới psql.exe`);
  if (r.stderr && !quiet) process.stderr.write(r.stderr);
  else if (r.stderr) process.stderr.write(r.stderr.split('\n').filter((l) => /WARNING|ERROR|FATAL|CONTEXT/.test(l)).map((l) => l + '\n').join(''));
  if (r.status !== 0 && !allowFail) process.exit(r.status ?? 1);
  return r.status === 0 ? lf(r.stdout).replace(/\n$/, '') : null;
}
const sql = (db, statement, opts) => psql(db, ['-c', statement], opts);
// Windows đổi tham số dòng lệnh sang bảng mã hệ thống, làm hỏng tiếng Việt trong SQL và đường dẫn.
// Vì vậy câu lệnh cho -c chỉ dùng ASCII, còn file SQL đưa qua stdin dạng UTF-8.
const file = (db, path, vars = []) => psql(db, [...vars.flatMap((v) => ['-v', v]), '-f', '-'],
  { input: lf(readFileSync(path, 'utf8')) });

function dbExists(name) {
  return sql('postgres', `SELECT 1 FROM pg_database WHERE datname = ${lit(name)}`) === '1';
}

// Dấu nhận biết database do công cụ này dựng, lưu ở COMMENT ON DATABASE. Đọc được từ database
// postgres kể cả khi F0 đã khóa kết nối. Có tên DB trong dấu, nên DB đổi tên hoặc khôi phục
// từ bản dump dưới tên khác không được coi là fixture.
const marker = (name) => `room4u-fixture:${name}`;
const markDb = (name) => sql('postgres', `COMMENT ON DATABASE ${name} IS ${lit(marker(name))}`);
const isFixtureDb = (name) => sql('postgres',
  `SELECT shobj_description(oid, 'pg_database') FROM pg_database WHERE datname = ${lit(name)}`) === marker(name);

// Chỉ chủ database mới được dựng, ghi hay reset. Kiểm trước mọi thao tác ghi.
const ownedByCurrentUser = (name) => sql('postgres',
  `SELECT pg_get_userbyid(datdba) = current_user FROM pg_database WHERE datname = ${lit(name)}`) === 't';
function assertOwner(name) {
  if (!ownedByCurrentUser(name)) {
    die(`Role ${cfg.PGUSER} không phải chủ (owner) của database ${name}, nên fixture không ghi vào đó.
Chạy bằng role đã tạo database test (ví dụ room4u_migrator).`);
  }
}

// Mọi lệnh ghi (reset, seed, clock, fault, snap) đều đi qua đây: đúng tên DB test, có dấu fixture, đúng owner.
function assertFixtureDb(name) {
  if (!dbExists(name)) die(`Không có database ${name}. Chạy build (hoặc build-inplace) trước.`);
  if (!isFixtureDb(name)) {
    die(`Database ${name} không có dấu của fixture nên không ghi, xóa hay reset. Kiểm tra FUNC_DB và F0_TEMPLATE_DB trong fixture.env.
Nếu chắc chắn đây là DS-FUNC dựng bằng bản công cụ cũ, đánh dấu một lần bằng psql rồi chạy lại:
  COMMENT ON DATABASE ${name} IS ${lit(marker(name))};`);
  }
  assertOwner(name);
}

// build-inplace nhận database có sẵn, nên kiểm nó chưa có dữ liệu trước khi thay đổi bất cứ thứ gì.
function assertEmptyDb(name) {
  if (!dbExists(name)) die(`Không có database ${name}. Tạo database trống trước khi chạy build-inplace.`);
  const checks = { rooms: '', booking_requests: '', maintenance_blocks: '', users: " WHERE email NOT LIKE '%@example.test'" };
  for (const [table, where] of Object.entries(checks)) {
    if (sql(name, `SELECT to_regclass('public.${table}') IS NOT NULL`) !== 't') continue;
    if (sql(name, `SELECT EXISTS (SELECT 1 FROM public.${table}${where})`) === 't') {
      die(`Database ${name} đã có dữ liệu trong bảng ${table}, không dựng fixture lên đó. Nếu F0 đã dựng rồi, dùng reset.`);
    }
  }
}

function dropDb(name) {
  if (!dbExists(name)) return;
  assertFixtureDb(name);
  sql('postgres', `ALTER DATABASE ${name} IS_TEMPLATE false`);
  sql('postgres', `ALTER DATABASE ${name} ALLOW_CONNECTIONS true`);
  sql('postgres', `DROP DATABASE ${name} WITH (FORCE)`);
}

// Quyền runtime nằm trong backend để fixture và bản release dùng chung một nguồn.
const grantFile = () => join(cfg.BACKEND_DIR, 'scripts', 'grant-runtime.sql');
const appRoleExists = () => sql('postgres', `SELECT 1 FROM pg_roles WHERE rolname = ${lit(cfg.APP_ROLE)}`) === '1';

// Kiểm điều kiện trước khi xóa hay thay đổi database.
function checkBuildInputs(assumed) {
  if (assumed) return;
  if (!cfg.BACKEND_DIR) die('Đặt BACKEND_DIR trỏ tới src/backend, hoặc thêm --assumed-schema để chạy thử');
  if (!process.env.PGPASSWORD) die('Cần PGPASSWORD của role migrator để chạy migration');
  if (!existsSync(grantFile())) die(`Không thấy ${grantFile()}. Kiểm tra BACKEND_DIR`);
  if (!appRoleExists()) die(`Chưa có role ${cfg.APP_ROLE}. Tạo role này trước vì backend dùng nó lúc chạy`);
}

function grantRuntime(db, assumed) {
  if (assumed && !(cfg.BACKEND_DIR && existsSync(grantFile()) && appRoleExists())) {
    info(`Bỏ qua cấp quyền cho ${cfg.APP_ROLE}: chưa có role hoặc scripts/grant-runtime.sql của backend`);
    return;
  }
  info(`Cấp quyền runtime cho ${cfg.APP_ROLE} trên ${db}`);
  file(db, grantFile(), [`runtime_role=${cfg.APP_ROLE}`]);
}

function applyAll(db, assumed) {
  if (assumed) {
    info('Áp schema giả định PA3 (chỉ để chạy thử, KHÔNG phải migration của nhóm)');
    file(db, join(ROOT, 'sql', '00_pa3_assumed_schema.sql'));
  } else {
    info(`Chạy migration của backend vào ${db}`);
    const url = `postgresql://${encodeURIComponent(cfg.PGUSER)}:${encodeURIComponent(process.env.PGPASSWORD)}@${cfg.PGHOST}:${cfg.PGPORT}/${db}`;
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    for (const script of ['build', 'migrate']) {
      const r = spawnSync(npm, ['run', script, '--silent'], {
        cwd: cfg.BACKEND_DIR, stdio: 'inherit', shell: process.platform === 'win32',
        env: { ...process.env, MIGRATION_DATABASE_URL: url },
      });
      if (r.status !== 0) die(`npm run ${script} thất bại trong ${cfg.BACKEND_DIR}`);
    }
  }
  grantRuntime(db, assumed);
  file(db, join(ROOT, 'sql', '01_test_support.sql'), [`app_role=${cfg.APP_ROLE}`]);
  file(db, join(ROOT, 'sql', '10_fixture_lib.sql'));
  file(db, join(ROOT, 'sql', '20_cases.sql'));
  if (existsSync(cfg.ACCOUNTS_CSV)) {
    info(`Nạp Firebase UID từ ${relative(ROOT, cfg.ACCOUNTS_CSV)}`);
    psql(db, ['-c', '\\copy fixture.account_uid_in (alias, firebase_uid) FROM pstdin WITH (FORMAT csv, HEADER true)'],
      { input: readFileSync(cfg.ACCOUNTS_CSV, 'utf8') });
  } else {
    info('Chưa có accounts.local.csv: dùng UID giữ chỗ, đăng nhập thật sẽ bị 401');
  }
  console.log(`F0 hash ${sql(db, 'SELECT fixture.build_f0()')}`);
}

function reset() {
  if (cfg.RESET_MODE === 'template') {
    assertFixtureDb(cfg.F0_TEMPLATE_DB);          // kiểm mẫu trước, để không xóa FUNC_DB rồi mới báo lỗi
    dropDb(cfg.FUNC_DB);
    sql('postgres', `CREATE DATABASE ${cfg.FUNC_DB} TEMPLATE ${cfg.F0_TEMPLATE_DB}`);
    markDb(cfg.FUNC_DB);                          // comment và quyền CONNECT không được chép từ template
    if (appRoleExists()) {
      sql('postgres', `GRANT CONNECT ON DATABASE ${cfg.FUNC_DB} TO ${cfg.APP_ROLE}`);
    }
    return sql(cfg.FUNC_DB, 'SELECT fixture.check_f0()');
  }
  assertFixtureDb(cfg.FUNC_DB);
  return sql(cfg.FUNC_DB, 'SELECT fixture.reset_in_place()');
}

// Lần seed hiện hành. seed ghi runs/<FUNC_DB>/CURRENT.json gồm tên thư mục run và dấu của
// fixture.run_info trong DB. snap/compare chỉ ghi file vào thư mục đó khi dấu còn khớp DB,
// tức là chưa reset hay seed lại (kể cả từ máy hoặc terminal khác).
const dbRunStamp = () => sql(cfg.FUNC_DB, `SELECT coalesce(case_id, '') || '|' || coalesce(variant, '') || '|' ||
  coalesce(to_char(seeded_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), '') FROM fixture.run_info WHERE singleton`);
function currentRun() {
  let cur = null;
  try { cur = JSON.parse(readFileSync(CURRENT, 'utf8')); } catch { /* chưa seed lần nào */ }
  const ok = cur && /^[A-Za-z0-9_-]+$/.test(cur.dir ?? '') && cur.stamp === dbRunStamp() && existsSync(join(RUNS, cur.dir));
  if (ok) return join(RUNS, cur.dir);
  info(`Không có lần seed nào đang khớp ${cfg.FUNC_DB} (chưa seed, hoặc đã reset/seed lại), nên không ghi file vào runs/`);
  return null;
}

// Tên thao tác mà backend #77 (src/db/decision.ts) kiểm trong test_support.fault_hook.
const FAULT_OPS = ['submit', 'approve', 'reject', 'cancel', 'room_create', 'room_update',
  'suspend', 'resume', 'maintenance', 'maintenance_remove'];

const commands = {
  build(args) {
    if (cfg.RESET_MODE === 'inplace') die('build tạo database mới; ở RESET_MODE=inplace hãy dùng build-inplace');
    const assumed = args.includes('--assumed-schema');
    checkBuildInputs(assumed);
    // Kiểm cả hai database trước khi xóa cái nào.
    for (const db of [cfg.FUNC_DB, cfg.F0_TEMPLATE_DB]) if (dbExists(db)) assertFixtureDb(db);
    info(`Tạo database mẫu F0: ${cfg.F0_TEMPLATE_DB}`);
    dropDb(cfg.FUNC_DB); dropDb(cfg.F0_TEMPLATE_DB);
    sql('postgres', `CREATE DATABASE ${cfg.F0_TEMPLATE_DB}`);
    markDb(cfg.F0_TEMPLATE_DB);
    applyAll(cfg.F0_TEMPLATE_DB, assumed);
    sql('postgres', `ALTER DATABASE ${cfg.F0_TEMPLATE_DB} IS_TEMPLATE true`);
    sql('postgres', `ALTER DATABASE ${cfg.F0_TEMPLATE_DB} ALLOW_CONNECTIONS false`);
    console.log(reset());
  },
  'build-inplace'(args) {
    const assumed = args.includes('--assumed-schema');
    const db = cfg.FUNC_DB;
    checkBuildInputs(assumed);
    // Mọi bước kiểm chạy trước migration và trước khi ghi bất cứ thứ gì vào db.
    if (!dbExists(db)) die(`Không có database ${db}. Tạo database test trống (owner là ${cfg.PGUSER}) trước khi chạy build-inplace.`);
    assertOwner(db);
    if (isFixtureDb(db)) die(`${db} đã là DS-FUNC do fixture dựng. Dùng reset (RESET_MODE=inplace) thay cho build-inplace.`);
    if (optionValue(args, '--init-existing-db') !== db) {
      die(`${db} chưa có dấu fixture. build-inplace sẽ chạy migration, cài test_support và 4 tài khoản test vào đó.
Chỉ làm vậy với database dành riêng cho kiểm thử, không phải demo hay release. Nếu đúng, chạy lại kèm:
  --init-existing-db ${db}`);
    }
    assertEmptyDb(db);
    info(`Dựng F0 ngay trong ${db}`);
    applyAll(db, assumed);
    markDb(db);
  },
  reset() { console.log(reset()); },
  check() { assertFixtureDb(cfg.FUNC_DB); console.log(sql(cfg.FUNC_DB, 'SELECT fixture.check_f0()')); },
  seed(args) {
    const rest = [...args];
    let clock = null;
    const ci = rest.indexOf('--clock');
    if (ci >= 0) { clock = rest[ci + 1]; rest.splice(ci, 2); if (!clock) die('Thiếu giá trị sau --clock'); }
    const [caseId, variant = 'base'] = rest;
    if (!caseId) die('Thiếu mã ca. Ví dụ: seed TC-15 A4b');
    if (!/^[A-Za-z0-9-]+$/.test(caseId) || !/^[A-Za-z0-9-]+$/.test(variant)) die('Mã ca/biến thể chỉ gồm chữ, số và dấu -');
    console.log(reset());                           // dòng "F0 OK <hash>" cho smoke check
    // Mã run: thời điểm tới mili giây cộng phần ngẫu nhiên, để hai lần seed cùng giây không trùng thư mục.
    const runId = `${new Date().toISOString().replace(/[-:.]/g, '').replace('T', '-').slice(0, 18)}-${randomBytes(3).toString('hex')}`;
    const dirName = `${runId}_${caseId}_${variant}`;
    const dir = join(RUNS, dirName);
    const manifest = sql(cfg.FUNC_DB,
      `SELECT fixture.seed(${lit(caseId)}, ${lit(variant)}, ${clock ? lit(clock) : 'NULL'})`, { allowFail: true });
    if (manifest === null) die(`Seed ${caseId}/${variant} thất bại (xem lỗi ở trên)`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'manifest.json'),
      JSON.stringify({ runId, database: cfg.FUNC_DB, ...JSON.parse(manifest) }, null, 2) + '\n');
    writeFileSync(join(dir, 'snapshot-PRE.json'), sql(cfg.FUNC_DB, "SELECT jsonb_pretty(data) FROM fixture.snapshots WHERE name = 'PRE'") + '\n');
    writeFileSync(CURRENT, JSON.stringify({ runId, database: cfg.FUNC_DB, dir: dirName, stamp: dbRunStamp() }, null, 2) + '\n');
    info(`Đã seed ${caseId}/${variant}. Manifest: ${relative(process.cwd(), join(dir, 'manifest.json'))}`);
    const aliases = sql(cfg.FUNC_DB, "SELECT string_agg(alias, ', ' ORDER BY alias) FROM fixture.alias_map");
    console.log(`Đồng hồ: ${sql(cfg.FUNC_DB, 'SELECT fixture.clock_now()')}. Alias: ${aliases || 'không có'}`);
  },
  clock([spec]) {
    assertFixtureDb(cfg.FUNC_DB);
    if (!spec) return console.log(sql(cfg.FUNC_DB, 'SELECT fixture.clock_now()'));
    const fn = /^[+-]/.test(spec) ? 'step_clock' : 'set_clock';
    console.log(sql(cfg.FUNC_DB, `SELECT fixture.${fn}(${lit(spec)})`));
  },
  snap([name = 'POST']) {
    if (!/^[A-Za-z0-9_-]+$/.test(name)) die('Tên snapshot chỉ gồm chữ, số, - và _');
    assertFixtureDb(cfg.FUNC_DB);
    console.log(sql(cfg.FUNC_DB, `SELECT fixture.take_snapshot(${lit(name)})`));
    const dir = currentRun();
    if (dir) writeFileSync(join(dir, `snapshot-${name}.json`),
      sql(cfg.FUNC_DB, `SELECT jsonb_pretty(data) FROM fixture.snapshots WHERE name = ${lit(name)}`) + '\n');
  },
  compare([a = 'PRE', b = 'POST']) {
    assertFixtureDb(cfg.FUNC_DB);
    const out = psql(cfg.FUNC_DB, ['-F', '\t', '-c',
      `SELECT table_name, change, row_data FROM fixture.compare(${lit(a)}, ${lit(b)})`]);
    if (!out) return console.log(`${a} = ${b} (không có dòng nào thay đổi)`);
    console.log(`${a} khác ${b}:\n${out}`);
    const dir = currentRun();
    if (dir) writeFileSync(join(dir, `diff-${a}-${b}.tsv`), out + '\n');
    process.exitCode = 1;
  },
  fault([op]) {
    if (!op) die('Ví dụ: fault approve | fault room_update | fault off');
    if (op !== 'off' && !FAULT_OPS.includes(op)) die(`Thao tác không có trong backend #77: ${op}. Dùng một trong: ${FAULT_OPS.join(', ')}`);
    assertFixtureDb(cfg.FUNC_DB);
    if (op === 'off') sql(cfg.FUNC_DB, 'DELETE FROM test_support.fault_hook');
    else sql(cfg.FUNC_DB, `INSERT INTO test_support.fault_hook (operation) VALUES (${lit(op)}) ON CONFLICT DO NOTHING`);
    console.log(op === 'off' ? 'Đã tắt lỗi giả' : `Đã bật lỗi giả cho ${op}`);
  },
  list() {
    const r = spawnSync(cfg.PSQL, ['-X', '-q', '-d', cfg.FUNC_DB, '-f', '-'], {
      input: `SELECT case_id AS ca, variant AS bien_the, default_clock AS dong_ho,
              CASE WHEN db_seed THEN '' ELSE 'không dùng DS-FUNC' END AS ghi_chu, seed_summary AS seed
       FROM fixture.catalog ORDER BY case_id, variant;`, env: pgEnv, stdio: ['pipe', 'inherit', 'inherit'] });
    process.exitCode = r.status ?? 1;
  },
  help() {
    console.log(`Cách dùng: node scripts/fixture.mjs <lệnh> [tham số]
Chỉ chạy trên database test riêng (room4u_func..., room4u_test...), không bao giờ trên demo/release.

  build [--assumed-schema]   Tạo database mẫu F0, rồi tạo database test từ mẫu đó
  build-inplace --init-existing-db <FUNC_DB> [--assumed-schema]
                             Dựng F0 ngay trong FUNC_DB có sẵn và trống (DB test riêng, không được tạo DB mới)
  reset                      Đưa FUNC_DB về đúng F0 (kiểm hash), đồng hồ về T0
  seed <CA> [BIẾN-THỂ] [--clock SPEC]
                             Reset (in "F0 OK <hash>") rồi seed cho ca, ghi manifest vào runs/<FUNC_DB>/
  clock [SPEC|real|+1m|-1s]  Xem hoặc đặt đồng hồ test. SPEC: T0, T0-1s, "D 13:59:59", "D+1 10:00"
  snap [TÊN]                 Chụp snapshot 7 bảng (mặc định POST), ghi vào thư mục của lần seed hiện hành
  compare [A] [B]            So hai snapshot (mặc định PRE và POST); khác nhau thì exit 1
  fault <thao-tác>|off       Bật/tắt lỗi giả trước COMMIT (TC-30). Thao tác: ${FAULT_OPS.join(', ')}
  check                      Kiểm database đang đúng F0
  list                       Liệt kê ca và biến thể`);
  },
};

(commands[cmd] ?? (() => { commands.help(); process.exitCode = 2; }))(args);
