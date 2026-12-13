const test = require('node:test');
const assert = require('node:assert/strict');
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

test('garmin proxy rejects a missing key without reading Garmin', async function () {
  const handler = require('../api/garmin');
  const prev = process.env.GARMIN_PERSONAL_API_KEY;
  delete process.env.GARMIN_PERSONAL_API_KEY;
  let statusCode = 0;
  let payload = null;
  await handler(
    { method: 'POST', headers: {}, body: { startDate: '2026-12-01', endDate: '2026-12-02' } },
    {
      setHeader: function () {},
      status: function (code) { statusCode = code; return this; },
      json: function (body) { payload = body; }
    }
  );
  if (prev) process.env.GARMIN_PERSONAL_API_KEY = prev;
  assert.equal(statusCode, 400);
  assert.match(payload.error, /No Garmin personal API key/);
  assert.equal(JSON.stringify(payload).includes('ApiKey'), false);
});

async function callGarmin(req, fetchImpl) {
  const prevFetch = global.fetch;
  if (fetchImpl) global.fetch = fetchImpl;
  const out = { statusCode: 0, payload: null };
  try {
    await require('../api/garmin')(req, {
      setHeader: function () {},
      status: function (code) { out.statusCode = code; return this; },
      json: function (body) { out.payload = body; }
    });
  } finally {
    global.fetch = prevFetch;
  }
  return out;
}

test('garmin proxy ignores a server env key on an unauthenticated request', async function () {
  const prev = process.env.GARMIN_PERSONAL_API_KEY;
  process.env.GARMIN_PERSONAL_API_KEY = 'server-only-key';
  let fetchCount = 0;
  try {
    const out = await callGarmin(
      { method: 'POST', headers: {}, body: { startDate: '2025-11-20', endDate: '2025-11-30' } },
      async function () {
        fetchCount += 1;
        return { ok: false, status: 401, text: async function () { return 'no'; } };
      }
    );
    assert.equal(out.statusCode, 400);
    assert.match(out.payload.error, /No Garmin personal API key/);
    assert.equal(fetchCount, 0);
  } finally {
    if (prev === undefined) delete process.env.GARMIN_PERSONAL_API_KEY;
    else process.env.GARMIN_PERSONAL_API_KEY = prev;
  }
});

test('garmin proxy exchanges a plain-text bearer token', async function () {
  const calls = [];
  const out = await callGarmin(
    {
      method: 'POST',
      headers: { 'x-garmin-api-key': ['request-key'] },
      body: { startDate: '2025-11-20', endDate: '2025-11-30' }
    },
    async function (url, options) {
      calls.push({ url: String(url), headers: (options && options.headers) || {} });
      if (String(url).indexOf('/personal-api-key/token') !== -1) {
        return { ok: true, status: 200, text: async function () { return 'opaque-bearer-token\n'; } };
      }
      if (String(url).indexOf('dailySleepSummariesByDate') !== -1) {
        return { ok: true, status: 200, text: async function () { return '[]'; } };
      }
      if (String(url).indexOf('/activities/search/activities') !== -1) {
        return {
          ok: true,
          status: 200,
          text: async function () {
            return JSON.stringify([{
              activityId: 42,
              activityName: 'Park Run',
              activityType: { typeKey: 'running' },
              startTimeLocal: '2025-11-22 07:12:00',
              duration: 1500,
              distance: 5000
            }]);
          }
        };
      }
      return { ok: false, status: 500, text: async function () { return 'unexpected'; } };
    }
  );

  const tokenCall = calls.find(function (call) { return call.url.indexOf('/token') !== -1; });
  const dataCalls = calls.filter(function (call) { return call.url.indexOf('/token') === -1; });
  assert.equal(out.statusCode, 200);
  assert.equal(out.payload.ok, true);
  assert.equal(out.payload.sleep.length, 0);
  assert.equal(out.payload.activities.length, 1);
  assert.equal(out.payload.activities[0].pattern, 'run');
  assert.equal(out.payload.activities[0].distance, 5);
  assert.equal(tokenCall.headers.Accept, '*/*');
  assert.equal(tokenCall.headers.Authorization, 'ApiKey request-key');
  assert.equal(dataCalls.length, 2);
  dataCalls.forEach(function (call) {
    assert.equal(call.headers.Authorization, 'Bearer opaque-bearer-token');
    assert.equal(call.headers.Accept, 'application/json');
  });
  assert.equal(JSON.stringify(out.payload).includes('request-key'), false);
  assert.equal(JSON.stringify(out.payload).includes('opaque-bearer-token'), false);
});

test('garmin proxy still reads a JSON access_token', async function () {
  const calls = [];
  const out = await callGarmin(
    {
      method: 'POST',
      headers: {},
      body: { apiKey: 'json-request-key', startDate: '2025-11-20', endDate: '2025-11-30' }
    },
    async function (url, options) {
      calls.push({ url: String(url), headers: (options && options.headers) || {} });
      if (String(url).indexOf('/personal-api-key/token') !== -1) {
        return { ok: true, status: 200, text: async function () { return '{"access_token":"json-bearer-token"}'; } };
      }
      return { ok: true, status: 200, text: async function () { return '[]'; } };
    }
  );
  const dataCall = calls.find(function (call) { return call.url.indexOf('/token') === -1; });
  assert.equal(out.statusCode, 200);
  assert.equal(out.payload.ok, true);
  assert.equal(out.payload.sleep.length, 0);
  assert.equal(out.payload.activities.length, 0);
  assert.equal(dataCall.headers.Authorization, 'Bearer json-bearer-token');
});
