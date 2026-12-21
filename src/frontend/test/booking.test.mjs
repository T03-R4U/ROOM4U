import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { allPages, canCancel, conflictLabel, minutesOnDay, validGroupSize } from "../js/booking-utils.js";

test("Admin cancels Approved and Student cancels Pending or Approved only before start", () => {
  const start = "2030-07-02T14:00:00+07:00";
  const at = Date.parse(start);
  for (const role of ["Student", "Administrator"]) {
    assert.equal(canCancel("approved", start, role, at - 1), true);
    assert.equal(canCancel("approved", start, role, at), false);
    assert.equal(canCancel("pending", start, role, at - 1), role === "Student");
    for (const status of ["cancelled", "rejected"]) {
      assert.equal(canCancel(status, start, role, at - 1), false);
    }
  }
});

test("lists keep filters and include records beyond 20 and 100", async () => {
  const records = Array.from({ length: 201 }, (_, index) => index + 1);
  const items = await allPages(async ({ page, pageSize, status }) => {
    assert.equal(status, "all");
    return { items: records.slice((page - 1) * pageSize, page * pageSize), total: records.length };
  }, { status: "all" });
  assert.deepEqual(items, records);
  assert.deepEqual(await allPages(async () => ({ items: [], total: 0 })), []);
  await assert.rejects(allPages(async () => ({ items: [], total: 1 })));
});

test("cross-midnight occupancy is relative to the selected Vietnam date", () => {
  const date = "2030-07-02";
  assert.equal(minutesOnDay("2030-07-01T16:00:00Z", date), -60);
  assert.equal(minutesOnDay("2030-07-02T07:00:00Z", date), 840);
  assert.equal(minutesOnDay("2030-07-02T17:00:00Z", date), 1440);
});

test("TC-04 accepts blank or a whole group size from 1 to 50", () => {
  for (const value of ["", "1", "4", "50"]) assert.ok(validGroupSize(value));
  for (const value of ["0", "1.5", "51", "abc"]) assert.equal(validGroupSize(value), false);
});

test("conflicts show Vietnam time and kind without private booking or maintenance details", () => {
  const interval = {
    startAt: "2030-07-02T07:00:00Z", endAt: "2030-07-02T07:30:00Z",
    reason: "private", purpose: "private", bookingRequestId: "private"
  };
  for (const [kind, label] of [["maintenance_block", "Bảo trì"], ["approved_booking", "Đã đặt"]]) {
    const text = conflictLabel({ ...interval, kind });
    assert.ok(text.startsWith(label));
    assert.match(text, /14:00.*14:30/);
    assert.doesNotMatch(text, /private/);
  }
});

test("a new request between pages triggers a fresh read without losing the pending row", async () => {
  const records = Array.from({ length: 101 }, (_, id) => ({ id }));
  let calls = 0;
  const result = await allPages(async ({ page, pageSize }) => {
    if (++calls === 2) records.unshift({ id: 102 });
    return { items: records.slice((page - 1) * pageSize, page * pageSize), total: records.length };
  });
  assert.equal(calls, 4);
  assert.deepEqual(result, records);
});

test("all role pages wire the shared logout flow and resolve login under a subdirectory", () => {
  for (const role of ["admin", "student"]) {
    const folder = new URL("../pages/" + role + "/", import.meta.url);
    for (const name of readdirSync(folder).filter(name => name.endsWith(".html"))) {
      const html = readFileSync(new URL(name, folder), "utf8");
      assert.match(html, /data-action="logout"|data-logout[\s>]/, name);
      assert.match(html, /data-logout-confirm/, name);
      const script = html.match(/src="([^"]*\/logout\.js)"/)?.[1];
      assert.ok(script, name);
      const moduleUrl = new URL(script, folder);
      assert.ok(existsSync(moduleUrl));
      assert.equal(new URL("../index.html", moduleUrl).href, new URL("../index.html", import.meta.url).href);
    }
  }
});

test("local CSS assets resolve from the stylesheet folder", () => {
  const folder = new URL("../css/", import.meta.url);
  for (const name of readdirSync(folder).filter(name => name.endsWith(".css"))) {
    const url = new URL(name, folder);
    for (const [, path] of readFileSync(url, "utf8").matchAll(/url\(\s*["']?([^"'\s)]+)/g)) {
      if (!/^(data:|https?:|#)/.test(path)) assert.ok(existsSync(new URL(path, url)), name + " " + path);
    }
  }
});
