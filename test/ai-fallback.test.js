'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const AiFallback = require('../ai-fallback.js');
const TrackerCatalog = require('../catalog.js');
const GarminMap = require('../garmin-map.js');
const analyzeHandler = require('../api/analyze.js');

const FOOD_PRESETS = [
  { name: 'Chicken Breast 200g', protein: 62 },
  { name: 'Whole Eggs x3', protein: 19 },
  { name: 'Whey Protein Shake (1 scoop)', protein: 25 },
  { name: 'Steamed White Rice (Large Bowl)', protein: 6 },
  { name: 'Salmon / Fish 180g', protein: 38 }
];

const EXERCISE_POOL = [
  { name: 'Weighted Pull-Ups', env: 'BARS', pattern: 'pull', includeBw: true, isCardio: false, defaultReps: 6, defaultWeight: 12.5 },
  { name: 'Barbell Bench Press', env: 'GYM', pattern: 'push', includeBw: false, isCardio: false, defaultReps: 5, defaultWeight: 60 },
  { name: '50m Freestyle Speed Repeats', env: 'POOL', pattern: 'swim', includeBw: false, isCardio: true, defaultDist: 50, defaultUnit: 'm' },
  { name: '800m Interval Repeat', env: 'RUN', pattern: 'run', includeBw: false, isCardio: true, defaultDist: 800, defaultUnit: 'm' },
  { name: 'Aerobic Run', env: 'RUN', pattern: 'run', includeBw: false, isCardio: true, defaultDist: 5, defaultUnit: 'km' }
];

test('local food parser parses multi-item meal with quantity scaling', () => {
  const res = AiFallback.parseFoodTextLocally(
    '2 eggs, a bowl of rice, and a protein shake',
    FOOD_PRESETS,
    []
  );
  assert.equal(res.source, 'local');
  assert.equal(res.items.length, 3);

  // 2 eggs scaled from Whole Eggs x3 (19g -> 13g, 210kcal -> 140kcal)
  assert.match(res.items[0].name, /Whole Eggs/i);
  assert.equal(res.items[0].protein, 13);
  assert.equal(res.items[0].calories, 140);

  // Rice bowl
  assert.match(res.items[1].name, /Rice/i);
  assert.equal(res.items[1].protein, 6);
  assert.equal(res.items[1].calories, 320);

  // Protein shake
  assert.match(res.items[2].name, /Whey Protein Shake/i);
  assert.equal(res.items[2].protein, 25);
  assert.equal(res.items[2].calories, 130);
});

test('local food parser scales gram quantities and matches user own meals', () => {
  const userMeals = [
    { name: 'Homemade Salmon Poke Bowl', protein: 42, calories: 610, notes: 'salmon rice avocado' }
  ];
  const res = AiFallback.parseFoodTextLocally(
    '150g chicken breast and homemade salmon poke bowl',
    FOOD_PRESETS,
    userMeals
  );
  assert.equal(res.items.length, 2);

  // 150g / 200g * 62g = 46.5 -> 47g
  assert.match(res.items[0].name, /Chicken Breast/i);
  assert.equal(res.items[0].protein, 47);
  assert.equal(res.items[0].calories, 248);

  // Matches Ethan's own meal
  assert.equal(res.items[1].name, 'Homemade Salmon Poke Bowl');
  assert.equal(res.items[1].protein, 42);
  assert.equal(res.items[1].calories, 610);
  assert.equal(res.items[1].matchedFrom, 'user_meal');
});

test('local exercise parser handles weighted calisthenics sets and load', () => {
  const res = AiFallback.parseExerciseTextLocally(
    'weighted pull ups 4x6 +12.5kg',
    EXERCISE_POOL
  );
  assert.equal(res.source, 'local');
  assert.equal(res.sessionType, 'BARS');
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].exercise, 'Weighted Pull-Ups');
  assert.equal(res.items[0].sets, 4);
  assert.equal(res.items[0].reps, 6);
  assert.equal(res.items[0].loadKg, 12.5);
  assert.equal(res.items[0].includeBw, true);
  assert.equal(res.items[0].mode, 'strength');
});

test('local exercise parser handles swim intervals like swam 6x50', () => {
  const res = AiFallback.parseExerciseTextLocally(
    'swam 6x50',
    EXERCISE_POOL
  );
  assert.equal(res.sessionType, 'SWIM');
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].mode, 'cardio');
  assert.equal(res.items[0].pattern, 'swim');
  assert.equal(res.items[0].sets, 6);
  assert.equal(res.items[0].distance, 50);
  assert.equal(res.items[0].unit, 'm');
});

test('local exercise parser detects plan-change directives (rest / swap day)', () => {
  const restRes = AiFallback.parseExerciseTextLocally(
    'rest day today',
    EXERCISE_POOL
  );
  assert.equal(restRes.sessionType, 'REST');
  assert.deepEqual(restRes.planChange, { sessionType: 'REST', dayHint: 'today' });
  assert.equal(restRes.items.length, 0);

  const swapRes = AiFallback.parseExerciseTextLocally(
    'swap wednesday to swim',
    EXERCISE_POOL
  );
  assert.equal(swapRes.sessionType, 'SWIM');
  assert.deepEqual(swapRes.planChange, { sessionType: 'SWIM', dayHint: 'WED' });
});

test('api/analyze.js validates method, payload, and VERCEL_OIDC_TOKEN', async () => {
  function mockRes() {
    return {
      statusCode: 200,
      headers: {},
      body: '',
      setHeader(k, v) { this.headers[k] = v; },
      end(chunk) { this.body = chunk; }
    };
  }

  // 405 on GET
  const res405 = mockRes();
  await analyzeHandler({ method: 'GET', headers: {} }, res405);
  assert.equal(res405.statusCode, 405);

  // 400 on missing text
  const res400 = mockRes();
  await analyzeHandler({ method: 'POST', headers: {}, body: { kind: 'food', text: '' } }, res400);
  assert.equal(res400.statusCode, 400);

  // 503 when OIDC token missing
  const prevToken = process.env.VERCEL_OIDC_TOKEN;
  delete process.env.VERCEL_OIDC_TOKEN;
  const res503 = mockRes();
  await analyzeHandler({ method: 'POST', headers: {}, body: { kind: 'food', text: '2 eggs' } }, res503);
  assert.equal(res503.statusCode, 503);

  // 200 with mocked Vercel AI Gateway fetch using VERCEL_OIDC_TOKEN
  const origFetch = global.fetch;
  let capturedAuth = '';
  let capturedModel = '';
  global.fetch = async (url, init) => {
    capturedAuth = init.headers.Authorization;
    capturedModel = JSON.parse(init.body).model;
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          choices: [{
            message: {
              content: JSON.stringify({
                items: [{ name: 'Whole Eggs', protein: 12, calories: 140, quantityNote: '2 large eggs' }]
              })
            }
          }]
        });
      }
    };
  };

  try {
    process.env.VERCEL_OIDC_TOKEN = 'test-oidc-token';
    const res200 = mockRes();
    await analyzeHandler({ method: 'POST', headers: {}, body: { kind: 'food', text: '2 eggs' } }, res200);
    assert.equal(res200.statusCode, 200);
    assert.equal(capturedAuth, 'Bearer test-oidc-token');
    assert.equal(capturedModel, 'google/gemini-2.5-flash');
    const json = JSON.parse(res200.body);
    assert.equal(json.ok, true);
    assert.equal(json.items[0].name, 'Whole Eggs');
    assert.equal(json.items[0].protein, 12);
    assert.equal(json.items[0].calories, 140);
  } finally {
    global.fetch = origFetch;
    if (prevToken === undefined) delete process.env.VERCEL_OIDC_TOKEN;
    else process.env.VERCEL_OIDC_TOKEN = prevToken;
  }
});

test('existing catalog.js and garmin-map.js remain intact', () => {
  assert.equal(typeof TrackerCatalog.resolveFuelPresets, 'function');
  assert.equal(typeof TrackerCatalog.resolveExercises, 'function');
  assert.equal(typeof GarminMap.mapActivityRecord, 'function');
  assert.equal(typeof GarminMap.parseGarminFile, 'function');
});