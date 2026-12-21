const test = require('node:test');
const assert = require('node:assert/strict');
const Catalog = require('../catalog');

const BUILTIN_FUEL = [
  { name: 'Chicken Breast 200g', protein: 46, notes: 'Lean poultry protein hit', isSurplus: false },
  { name: 'Steamed White Rice (Large Bowl)', protein: 6, notes: 'Surplus Boost', isSurplus: true }
];

const BUILTIN_EXERCISES = [
  { id: 'home_oa_pushup', env: 'HOME', name: 'One-Arm Wide Push-Ups', pattern: 'push', muscles: 'Chest', baseSets: 4, repScheme: '5–8', tempo: '3-1-X', includeBw: true, defaultWeight: 0, defaultReps: 6, cues: ['Brace'], priority: 1 },
  { id: 'run_easy', env: 'RUN', name: 'Easy Aerobic Run', pattern: 'run', muscles: 'Legs', baseSets: 1, repScheme: '20 min', tempo: 'easy', isCardio: true, defaultDist: 5, defaultUnit: 'km', cues: ['Relax'], priority: 2 }
];

test('custom food and exercise entries appear alongside built-ins', function () {
  const state = {
    customFuelPresets: [{ id: 'cp_1', name: 'Ethan Chili', protein: 32, calories: 540, notes: 'homemade', isSurplus: true }],
    customExercises: [{ id: 'cx_1', env: 'HOME', name: 'Ring Rows', pattern: 'pull', muscles: 'Lats', baseSets: 3, repScheme: '8–12', tempo: '2-0-1', includeBw: true, defaultWeight: 0, defaultReps: 10, cues: ['Squeeze'], priority: 9 }]
  };
  const foods = Catalog.resolveFuelPresets(BUILTIN_FUEL, state);
  const exercises = Catalog.resolveExercises(BUILTIN_EXERCISES, state);
  assert.equal(foods.some(function (p) { return p.name === 'Ethan Chili' && p.custom; }), true);
  assert.equal(foods.some(function (p) { return p.name === 'Chicken Breast 200g' && p.builtin; }), true);
  assert.equal(exercises.some(function (ex) { return ex.name === 'Ring Rows' && ex.custom; }), true);
  assert.equal(exercises.some(function (ex) { return ex.id === 'home_oa_pushup'; }), true);
});

test('editing a custom or built-in food or exercise changes the picker without rewriting logs', function () {
  const logs = {
    meals: [{ id: 'm1', name: 'Chicken Breast 200g', protein: 46 }],
    workouts: [{ id: 'w1', exercise: 'One-Arm Wide Push-Ups', mode: 'strength', reps: 6 }]
  };
  let state = {
    customFuelPresets: [{ id: 'cp_1', name: 'Ethan Chili', protein: 32, notes: '', isSurplus: false }],
    customExercises: [{ id: 'cx_1', env: 'GYM', name: 'Landmine Press', pattern: 'push', muscles: 'Shoulders', baseSets: 3, repScheme: '8', tempo: '2-0-1', cues: [], priority: 8 }]
  };

  state = Catalog.saveCustomFuelPreset(state, { id: 'cp_1', name: 'Ethan Chili XL', protein: 40, notes: 'extra', isSurplus: true });
  state = Catalog.saveCustomExercise(state, { id: 'cx_1', env: 'GYM', name: 'Landmine Press Heavy', pattern: 'push', muscles: 'Shoulders', baseSets: 4, repScheme: '6', tempo: '2-0-1', cues: [], priority: 8 });
  state = Catalog.saveBuiltinFuelOverride(state, 'Chicken Breast 200g', { name: 'Chicken Breast 250g', protein: 57, notes: 'Bigger cut', isSurplus: false });
  state = Catalog.saveBuiltinExerciseOverride(state, 'home_oa_pushup', { name: 'One-Arm Push-Ups', muscles: 'Chest, Core' });

  const foods = Catalog.resolveFuelPresets(BUILTIN_FUEL, state);
  const exercises = Catalog.resolveExercises(BUILTIN_EXERCISES, state);
  assert.equal(foods.find(function (p) { return p.id === 'cp_1'; }).name, 'Ethan Chili XL');
  assert.equal(foods.find(function (p) { return p.builtinKey === 'Chicken Breast 200g'; }).name, 'Chicken Breast 250g');
  assert.equal(exercises.find(function (ex) { return ex.id === 'cx_1'; }).name, 'Landmine Press Heavy');
  assert.equal(exercises.find(function (ex) { return ex.id === 'home_oa_pushup'; }).name, 'One-Arm Push-Ups');

  assert.equal(logs.meals[0].name, 'Chicken Breast 200g');
  assert.equal(logs.workouts[0].exercise, 'One-Arm Wide Push-Ups');
});

test('hiding or deleting a built-in keeps old logs and restore brings the entry back', function () {
  const logs = {
    meals: [{ id: 'm1', name: 'Chicken Breast 200g', protein: 46 }],
    workouts: [{ id: 'w1', exercise: 'One-Arm Wide Push-Ups' }]
  };
  let state = {};
  state = Catalog.hideBuiltinFuel(state, 'Chicken Breast 200g');
  state = Catalog.hideBuiltinExercise(state, 'home_oa_pushup');

  let foods = Catalog.resolveFuelPresets(BUILTIN_FUEL, state);
  let exercises = Catalog.resolveExercises(BUILTIN_EXERCISES, state);
  assert.equal(foods.some(function (p) { return p.builtinKey === 'Chicken Breast 200g'; }), false);
  assert.equal(exercises.some(function (ex) { return ex.id === 'home_oa_pushup'; }), false);
  assert.equal(Catalog.listHiddenBuiltins(BUILTIN_FUEL, BUILTIN_EXERCISES, state).foods[0].name, 'Chicken Breast 200g');
  assert.equal(Catalog.listHiddenBuiltins(BUILTIN_FUEL, BUILTIN_EXERCISES, state).exercises[0].id, 'home_oa_pushup');

  assert.equal(logs.meals[0].name, 'Chicken Breast 200g');
  assert.equal(logs.workouts[0].exercise, 'One-Arm Wide Push-Ups');

  state = Catalog.restoreBuiltinFuel(state, 'Chicken Breast 200g');
  state = Catalog.restoreBuiltinExercise(state, 'home_oa_pushup');
  foods = Catalog.resolveFuelPresets(BUILTIN_FUEL, state);
  exercises = Catalog.resolveExercises(BUILTIN_EXERCISES, state);
  assert.equal(foods.some(function (p) { return p.builtinKey === 'Chicken Breast 200g'; }), true);
  assert.equal(exercises.some(function (ex) { return ex.id === 'home_oa_pushup'; }), true);
});

test('deleting a custom food or exercise removes only that catalog entry', function () {
  let state = {
    customFuelPresets: [
      { id: 'cp_1', name: 'Ethan Chili', protein: 32 },
      { id: 'cp_2', name: 'Rice Bowl', protein: 8 }
    ],
    customExercises: [
      { id: 'cx_1', env: 'HOME', name: 'Ring Rows', pattern: 'pull' },
      { id: 'cx_2', env: 'HOME', name: 'Pike Push-Ups', pattern: 'push' }
    ]
  };
  state = Catalog.deleteCustomFuelPreset(state, 'cp_1');
  state = Catalog.deleteCustomExercise(state, 'cx_1');
  assert.deepEqual(state.customFuelPresets.map(function (p) { return p.id; }), ['cp_2']);
  assert.deepEqual(state.customExercises.map(function (ex) { return ex.id; }), ['cx_2']);
});

test('legacy tracker state without catalog fields still resolves the built-in lists', function () {
  const foods = Catalog.resolveFuelPresets(BUILTIN_FUEL, { nutrition: {}, workouts: [], customFuelPresets: [] });
  const exercises = Catalog.resolveExercises(BUILTIN_EXERCISES, { workouts: [] });
  assert.equal(foods.length, 2);
  assert.equal(exercises.length, 2);
  const normalized = Catalog.normalizeCatalogState({ nutrition: {}, workouts: [], benchmarks: [] });
  assert.deepEqual(normalized.customFuelPresets, []);
  assert.deepEqual(normalized.customExercises, []);
  assert.deepEqual(normalized.hiddenFuelPresetKeys, []);
  assert.deepEqual(normalized.hiddenExerciseIds, []);
  assert.equal(typeof normalized.fuelPresetOverrides, 'object');
  assert.equal(typeof normalized.exerciseOverrides, 'object');
});
