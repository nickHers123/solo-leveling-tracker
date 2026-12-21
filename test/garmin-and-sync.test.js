const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const GarminMap = require('../garmin-map');
const SyncDecision = require('../sync-decision');

test('empty cloud uploads local and does not treat {} as a real tracker', function () {
  const local = { nutrition: { '2026-12-01': { meals: [] } }, workouts: [], benchmarks: [], updatedAt: '2026-12-01T00:00:00.000Z' };
  assert.equal(SyncDecision.decideSync(local, null).action, 'upload');
  assert.equal(SyncDecision.decideSync(local, { state: {}, updated_at: '2026-12-12T00:00:00.000Z' }).reason, 'empty-cloud');
});

test('newer cloud downloads, newer local uploads, equal time stays', function () {
  const base = { nutrition: {}, workouts: [], benchmarks: [] };
  const cloud = { state: base, updated_at: '2026-12-10T12:00:00.000Z' };
  assert.equal(SyncDecision.decideSync(Object.assign({ updatedAt: '2026-12-09T12:00:00.000Z' }, base), cloud).action, 'download');
  assert.equal(SyncDecision.decideSync(Object.assign({ updatedAt: '2026-12-11T12:00:00.000Z' }, base), cloud).action, 'upload');
  assert.equal(SyncDecision.decideSync(Object.assign({ updatedAt: '2026-12-10T12:00:00.000Z' }, base), cloud).action, 'insync');
});

test('missing local updated time asks instead of wiping either side', function () {
  const local = { nutrition: {}, workouts: [{ id: 'w1' }], benchmarks: [] };
  const cloud = { state: { nutrition: {}, workouts: [], benchmarks: [] }, updated_at: '2026-12-10T12:00:00.000Z' };
  const decision = SyncDecision.decideSync(local, cloud);
  assert.equal(decision.action, 'choose');
  assert.match(decision.message, /Nothing was overwritten/);
});

test('activity CSV keeps run and swim with distance and duration, skips strength', function () {
  const csv = [
    'Activity Type,Date,Favorite,Title,Distance,Calories,Time,Avg HR',
    'Running,2026-12-01 07:12:00,false,Morning Run,5.21,320,28:14,150',
    'Pool Swimming,2026-12-02 18:00:00,false,Lane Swim,1.50,280,32:00,128',
    'Strength Training,2026-12-03 17:00:00,false,Gym,0,200,45:00,110',
    'Cycling,2026-12-03 12:00:00,false,Ride,20.0,400,40:00,130',
    'Running,2026-12-04 07:00:00,false,No Distance,,100,20:00,140'
  ].join('\n');
  const parsed = GarminMap.parseGarminFile(csv);
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.activities.length, 2);
  assert.equal(parsed.activities[0].pattern, 'run');
  assert.equal(parsed.activities[0].unit, 'km');
  assert.equal(parsed.activities[0].distance, 5.21);
  assert.equal(parsed.activities[0].timeSec, 1694);
  assert.equal(parsed.activities[0].date, '2026-12-01');
  assert.match(parsed.activities[0].notes, /Garmin/);
  assert.equal(parsed.activities[1].pattern, 'swim');
  assert.equal(parsed.activities[1].unit, 'km');
  assert.equal(parsed.activities[1].distance, 1.5);
});

test('same activity CSV row produces a stable id for a second import', function () {
  const csv = 'Activity Type,Date,Title,Distance,Time\nRunning,2026-12-01 07:12:00,Morning Run,5,28:00\n';
  const a = GarminMap.parseGarminFile(csv).activities[0];
  const b = GarminMap.parseGarminFile(csv).activities[0];
  assert.equal(a.garminActivityId, b.garminActivityId);
});

test('sleepData.json maps date, clocks, duration, and quality', function () {
  const json = JSON.stringify({
    sleepData: [{
      calendarDate: '2026-12-05',
      sleepStartTimestampLocal: '2026-12-04T22:45:00.0',
      sleepEndTimestampLocal: '2026-12-05T06:45:00.0',
      sleepTimeSeconds: 28800,
      sleepScores: { overall: { value: 82 } }
    }]
  });
  const parsed = GarminMap.parseGarminFile(json);
  assert.equal(parsed.sleep.length, 1);
  const night = parsed.sleep[0];
  assert.equal(night.date, '2026-12-05');
  assert.equal(night.bedtime, '22:45');
  assert.equal(night.wakeTime, '06:45');
  assert.equal(night.durationMin, 480);
  assert.equal(night.quality, 4);
  assert.match(night.notes, /Garmin/);
});

test('sleep CSV maps a night and replaces by the same date fields', function () {
  const csv = 'Date,Bedtime,Wake Time,Sleep Time,Sleep Score\n2026-12-06,23:10,07:00,7h 50m,90\n';
  const night = GarminMap.parseGarminFile(csv).sleep[0];
  assert.equal(night.date, '2026-12-06');
  assert.equal(night.bedtime, '23:10');
  assert.equal(night.wakeTime, '07:00');
  assert.equal(night.durationMin, 470);
  assert.equal(night.quality, 5);
});

test('API activity records use meters and skip activities without distance', function () {
  const run = GarminMap.mapActivityRecord({
    activityId: 99,
    activityName: 'Easy Run',
    activityType: { typeKey: 'running' },
    startTimeLocal: '2026-12-07 06:30:00',
    duration: 1800,
    distance: 5000
  });
  assert.equal(run.pattern, 'run');
  assert.equal(run.unit, 'km');
  assert.equal(run.distance, 5);
  assert.equal(run.garminActivityId, '99');
  assert.match(run.notes, /Garmin activity 99/);
  const strength = GarminMap.mapActivityRecord({
    activityId: 100,
    activityName: 'Weights',
    activityType: { typeKey: 'strength_training' },
    startTimeLocal: '2026-12-07 18:00:00',
    duration: 2400,
    distance: 0
  });
  assert.equal(strength, null);
});

function mockRes() {
  const out = { statusCode: 0, payload: null };
  out.res = {
    setHeader: function () {},
    status: function (code) { out.statusCode = code; return this; },
    json: function (body) { out.payload = body; }
  };
  return out;
}

async function callGarmin(req, fetchImpl) {
  const prevFetch = global.fetch;
  if (fetchImpl) global.fetch = fetchImpl;
  const out = mockRes();
  try {
    await require('../api/garmin')(req, out.res);
  } finally {
    global.fetch = prevFetch;
  }
  return out;
}

test('garmin proxy rejects a missing key without reading Garmin', async function () {
  const prev = process.env.GARMIN_PERSONAL_API_KEY;
  delete process.env.GARMIN_PERSONAL_API_KEY;
  let fetchCount = 0;
  try {
    const out = await callGarmin(
      { method: 'POST', headers: {}, body: { startDate: '2026-12-01', endDate: '2026-12-02' } },
      async function () {
        fetchCount += 1;
        return { ok: false, status: 500, text: async function () { return 'should not run'; } };
      }
    );
    assert.equal(out.statusCode, 400);
    assert.match(out.payload.error, /No Garmin personal API key/);
    assert.equal(JSON.stringify(out.payload).includes('ApiKey'), false);
    assert.equal(fetchCount, 0);
  } finally {
    if (prev === undefined) delete process.env.GARMIN_PERSONAL_API_KEY;
    else process.env.GARMIN_PERSONAL_API_KEY = prev;
  }
});

test('garmin proxy uses the server env key when the request has none', async function () {
  const prev = process.env.GARMIN_PERSONAL_API_KEY;
  process.env.GARMIN_PERSONAL_API_KEY = 'server-only-key';
  const calls = [];
  try {
    const out = await callGarmin(
      { method: 'POST', headers: {}, body: { startDate: '2026-12-01', endDate: '2026-12-14' } },
      async function (url, options) {
        calls.push({ url: String(url), headers: (options && options.headers) || {} });
        if (String(url).indexOf('/personal-api-key/token') !== -1) {
          return { ok: true, status: 200, text: async function () { return 'opaque-bearer-token\n'; } };
        }
        if (String(url).indexOf('/activities/search/activities') !== -1) {
          return {
            ok: true,
            status: 200,
            text: async function () {
              return JSON.stringify([
                {
                  activityId: 7,
                  activityName: 'Trail Hike',
                  activityType: { typeKey: 'hiking' },
                  startTimeLocal: '2026-12-03 08:00:00',
                  duration: 3600,
                  distance: 8000
                },
                {
                  activityId: 8,
                  activityName: 'Easy Run',
                  activityType: { typeKey: 'running' },
                  startTimeLocal: '2026-12-04 07:00:00',
                  duration: 1800,
                  distance: 5000
                }
              ]);
            }
          };
        }
        return { ok: true, status: 200, text: async function () { return '[]'; } };
      }
    );

    const tokenCall = calls.find(function (call) { return call.url.indexOf('/token') !== -1; });
    const dataCalls = calls.filter(function (call) { return call.url.indexOf('/token') === -1; });
    assert.equal(out.statusCode, 200);
    assert.equal(out.payload.ok, true);
    assert.equal(tokenCall.headers.Accept, '*/*');
    assert.equal(tokenCall.headers.Authorization, 'ApiKey server-only-key');
    assert.equal(out.payload.activities.length, 2);
    assert.equal(out.payload.activities.some(function (act) { return act.pattern === 'run'; }), true);
    const hike = out.payload.activities.find(function (act) { return act.pattern === 'hike'; });
    assert.ok(hike);
    assert.equal(hike.exercise, 'Trail Hike');
    assert.equal(hike.mode, 'cardio');
    assert.equal(hike.unit, 'km');
    assert.equal(hike.distance, 8);
    assert.equal(Object.prototype.hasOwnProperty.call(hike, 'sets'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(hike, 'reps'), false);
    dataCalls.forEach(function (call) {
      assert.equal(call.headers.Authorization, 'Bearer opaque-bearer-token');
      assert.equal(call.headers.Accept, 'application/json');
    });
    const body = JSON.stringify(out.payload);
    assert.equal(body.includes('server-only-key'), false);
    assert.equal(body.includes('opaque-bearer-token'), false);
  } finally {
    if (prev === undefined) delete process.env.GARMIN_PERSONAL_API_KEY;
    else process.env.GARMIN_PERSONAL_API_KEY = prev;
  }
});

test('garmin proxy prefers a request key over the server env key', async function () {
  const prev = process.env.GARMIN_PERSONAL_API_KEY;
  process.env.GARMIN_PERSONAL_API_KEY = 'server-only-key';
  const calls = [];
  try {
    const out = await callGarmin(
      {
        method: 'POST',
        headers: {},
        body: { apiKey: 'browser-key', startDate: '2026-12-01', endDate: '2026-12-02' }
      },
      async function (url, options) {
        calls.push({ url: String(url), headers: (options && options.headers) || {} });
        if (String(url).indexOf('/personal-api-key/token') !== -1) {
          return { ok: true, status: 200, text: async function () { return '{"access_token":"json-bearer-token"}'; } };
        }
        return { ok: true, status: 200, text: async function () { return '[]'; } };
      }
    );
    const tokenCall = calls.find(function (call) { return call.url.indexOf('/token') !== -1; });
    assert.equal(out.statusCode, 200);
    assert.equal(tokenCall.headers.Authorization, 'ApiKey browser-key');
    assert.equal(tokenCall.headers.Accept, '*/*');
    const body = JSON.stringify(out.payload);
    assert.equal(body.includes('server-only-key'), false);
    assert.equal(body.includes('browser-key'), false);
    assert.equal(body.includes('json-bearer-token'), false);
  } finally {
    if (prev === undefined) delete process.env.GARMIN_PERSONAL_API_KEY;
    else process.env.GARMIN_PERSONAL_API_KEY = prev;
  }
});

function readInlineScript() {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const open = html.indexOf('<script>');
  const close = html.lastIndexOf('</script>');
  assert.ok(open !== -1 && close > open);
  return html.slice(open + '<script>'.length, close);
}

test('client startup pulls Garmin without a saved browser key', async function () {
  const script = readInlineScript();
  const init = script.slice(script.indexOf('// ---------- INIT ----------'));
  assert.match(init, /pullFromGarmin\(true\)/);
  assert.equal(/if\s*\(\s*getGarminApiKey\(\)\s*\)\s*\{[^}]*pullFromGarmin\(true\)/.test(init), false);

  const listeners = script.slice(script.indexOf('// Automatic Garmin pull'), script.indexOf('// ---------- INIT ----------'));
  assert.match(listeners, /visibilitychange[\s\S]*pullFromGarmin\(true\)/);
  assert.match(listeners, /addEventListener\('focus'[\s\S]*pullFromGarmin\(true\)/);
  assert.equal(listeners.includes('getGarminApiKey()'), false);

  const fnSrc = script.slice(
    script.indexOf('async function pullFromGarmin(isAuto)'),
    script.indexOf('function handleGarminFileImport(file)')
  );
  assert.match(fnSrc, /shiftDateStr\(endDate, -89\)/);
  assert.equal(/shiftDateStr\(endDate, -13\)/.test(fnSrc), false);
  assert.equal(/if\s*\(\s*!key\s*\)/.test(fnSrc), false);

  const calls = [];
  const context = {
    getGarminApiKey: function () { return ''; },
    garminPullInFlight: false,
    lastGarminAutoAttemptMs: 0,
    renderGarminUI: function () {},
    getLocalDateStr: function () { return '2026-12-13'; },
    shiftDateStr: function (endDate, delta) {
      assert.equal(endDate, '2026-12-13');
      assert.equal(delta, -89);
      return '2026-09-15';
    },
    showToast: function () { throw new Error('auto pull should not toast when nothing changed'); },
    saveGarminMeta: function () {},
    mergeGarminData: function (_data, mode) {
      assert.equal(mode, 'auto');
      return { totalChanges: 0, summary: 'No new Garmin records' };
    },
    fetch: async function (url, options) {
      calls.push({ url: String(url), options: options });
      return {
        ok: true,
        status: 200,
        text: async function () {
          return JSON.stringify({ ok: true, sleep: [], activities: [], warnings: [] });
        }
      };
    }
  };
  vm.createContext(context);
  await vm.runInContext(fnSrc + '\npullFromGarmin(true);', context);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/garmin');
  assert.equal(calls[0].options.headers['X-Garmin-Api-Key'], undefined);
  const sent = JSON.parse(calls[0].options.body);
  assert.equal(sent.apiKey, undefined);
  assert.equal(sent.startDate, '2026-09-15');
  assert.equal(sent.endDate, '2026-12-13');
  const lookbackDays = Math.round((Date.parse(sent.endDate) - Date.parse(sent.startDate)) / 86400000);
  assert.ok(lookbackDays > 14);
  assert.ok(lookbackDays >= 89);
  assert.equal(Object.prototype.hasOwnProperty.call(sent, 'apiKey'), false);
});

function ymdDiffDays(startStr, endStr) {
  return Math.round((Date.parse(endStr + 'T12:00:00Z') - Date.parse(startStr + 'T12:00:00Z')) / 86400000);
}

function queryParam(url, name) {
  const parsed = new URL(url, 'https://example.test');
  return parsed.searchParams.get(name);
}

test('garmin proxy splits a 90-day pull into windows of at most 31 days', async function () {
  const prev = process.env.GARMIN_PERSONAL_API_KEY;
  process.env.GARMIN_PERSONAL_API_KEY = 'server-only-key';
  const dataUrls = [];
  try {
    const out = await callGarmin(
      { method: 'POST', headers: {}, body: { startDate: '2026-09-15', endDate: '2026-12-13' } },
      async function (url) {
        const href = String(url);
        if (href.indexOf('/personal-api-key/token') !== -1) {
          return { ok: true, status: 200, text: async function () { return 'opaque-bearer-token\n'; } };
        }
        dataUrls.push(href);
        return { ok: true, status: 200, text: async function () { return '[]'; } };
      }
    );
    assert.equal(out.statusCode, 200);
    assert.equal(out.payload.ok, true);
    assert.equal(out.payload.range.startDate, '2026-09-15');
    assert.equal(out.payload.range.endDate, '2026-12-13');
    assert.ok(ymdDiffDays(out.payload.range.startDate, out.payload.range.endDate) > 14);

    const sleepUrls = dataUrls.filter(function (url) { return url.indexOf('dailySleepSummariesByDate') !== -1; });
    const activityUrls = dataUrls.filter(function (url) { return url.indexOf('/activities/search/activities') !== -1; });
    assert.ok(sleepUrls.length >= 3);
    assert.ok(activityUrls.length >= 3);

    sleepUrls.forEach(function (url) {
      const start = queryParam(url, 'startDate');
      const end = queryParam(url, 'endDate');
      assert.ok(start && end);
      assert.ok(ymdDiffDays(start, end) <= 30);
      assert.ok(ymdDiffDays(start, end) <= 31);
    });
    activityUrls.forEach(function (url) {
      const start = queryParam(url, 'startDate');
      const end = queryParam(url, 'endDate');
      assert.ok(ymdDiffDays(start, end) <= 30);
    });

    const sleepStarts = sleepUrls.map(function (url) { return queryParam(url, 'startDate'); }).sort();
    const sleepEnds = sleepUrls.map(function (url) { return queryParam(url, 'endDate'); }).sort();
    assert.equal(sleepStarts[0], '2026-09-15');
    assert.equal(sleepEnds[sleepEnds.length - 1], '2026-12-13');
    const body = JSON.stringify(out.payload);
    assert.equal(body.includes('server-only-key'), false);
    assert.equal(body.includes('opaque-bearer-token'), false);
  } finally {
    if (prev === undefined) delete process.env.GARMIN_PERSONAL_API_KEY;
    else process.env.GARMIN_PERSONAL_API_KEY = prev;
  }
});

test('hiking activity payload maps as hike cardio and strength stays skipped', function () {
  const hike = GarminMap.mapActivityRecord({
    activityId: 77,
    activityName: 'Morning Ridge Hike',
    activityType: { typeKey: 'hiking' },
    startTimeLocal: '2026-12-08 09:00:00',
    duration: 5400,
    distance: 9500
  });
  assert.equal(hike.pattern, 'hike');
  assert.equal(hike.exercise, 'Morning Ridge Hike');
  assert.equal(hike.unit, 'km');
  assert.equal(hike.distance, 9.5);
  assert.equal(hike.garminActivityId, '77');
  const strength = GarminMap.mapActivityRecord({
    activityId: 78,
    activityName: 'Weights',
    activityType: { typeKey: 'strength_training' },
    startTimeLocal: '2026-12-08 18:00:00',
    duration: 2400,
    distance: 0
  });
  assert.equal(strength, null);
});

test('garmin proxy source keeps the server env key fallback', function () {
  const src = fs.readFileSync(path.join(__dirname, '../api/garmin.js'), 'utf8');
  assert.match(src, /process\.env\.GARMIN_PERSONAL_API_KEY/);
  assert.equal(/GARMIN_PERSONAL_API_KEY\s*=\s*['"][^'"]+['"]/.test(src), false);
});

test('tracker UI can add edit hide and restore foods and exercises', function () {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.match(html, /catalog\.js/);
  assert.match(html, /id="addCustomExerciseBtn"/);
  assert.match(html, /id="customExerciseModal"/);
  assert.match(html, /data-edit-builtin-preset/);
  assert.match(html, /data-hide-builtin-preset/);
  assert.match(html, /data-edit-ex/);
  assert.match(html, /data-hide-ex/);
  assert.match(html, /data-restore-fuel/);
  assert.match(html, /data-restore-ex/);
  assert.match(html, /solo_system_tracker_v1/);
  assert.match(html, /customExercises/);
  assert.match(html, /hiddenFuelPresetKeys/);
  assert.match(html, /hiddenExerciseIds/);
  const script = readInlineScript();
  assert.match(script, /pattern !== 'hike'/);
  assert.match(html, /option value="hike"/);
});

test('expanded exercise library and fuel presets stay in place', function () {
  const script = readInlineScript();
  const fuel = script.slice(script.indexOf('const FUEL_PRESETS'), script.indexOf('const EXERCISE_POOL'));
  const pool = script.slice(script.indexOf('const EXERCISE_POOL'), script.indexOf('// ---------- PROTEIN TARGETS'));
  assert.equal((fuel.match(/name:/g) || []).length, 36);
  const envs = {};
  for (const match of pool.matchAll(/env:\s*['"]([A-Z]+)['"]/g)) {
    envs[match[1]] = (envs[match[1]] || 0) + 1;
  }
  assert.deepEqual(envs, { HOME: 38, BARS: 22, GYM: 28, POOL: 14, RUN: 12 });
});
