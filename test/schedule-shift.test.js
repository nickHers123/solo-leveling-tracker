'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ScheduleShift = require('../schedule-shift.js');

const SAMPLE_EXERCISES = [
  { name: 'Weighted Pull-Ups', env: 'BARS', pattern: 'pull', includeBw: true, isCardio: false },
  { name: 'Barbell Bench Press', env: 'GYM', pattern: 'push', includeBw: false, isCardio: false },
  { name: '50m Freestyle Speed Repeats', env: 'POOL', pattern: 'swim', includeBw: false, isCardio: true },
  { name: '800m Interval Repeat', env: 'RUN', pattern: 'run', includeBw: false, isCardio: true }
];

function makeSampleWeek(targets) {
  const t = targets || {
    pullupsReps: 12,
    weightedPullupKg: 12.5,
    benchKg: 60,
    free50Sec: 29.8,
    run800Sec: 152,
    runPaceKmh: 13.4
  };
  const blueprint = [
    { dayIndex: 0, dayLabel: 'MON', date: '2026-12-14', type: 'BARS' },
    { dayIndex: 1, dayLabel: 'TUE', date: '2026-12-15', type: 'SWIM' },
    { dayIndex: 2, dayLabel: 'WED', date: '2026-12-16', type: 'GYM' },
    { dayIndex: 3, dayLabel: 'THU', date: '2026-12-17', type: 'RUN' },
    { dayIndex: 4, dayLabel: 'FRI', date: '2026-12-18', type: 'BARS' },
    { dayIndex: 5, dayLabel: 'SAT', date: '2026-12-19', type: 'RUN' },
    { dayIndex: 6, dayLabel: 'SUN', date: '2026-12-20', type: 'REST' }
  ];
  return blueprint.map((d) => {
    const tpl = ScheduleShift.defaultTemplateForType(d.type, t, 110, d.dayIndex);
    return {
      dayIndex: d.dayIndex,
      dayLabel: d.dayLabel,
      date: d.date,
      type: tpl.type,
      env: tpl.env,
      title: tpl.title,
      targetText: tpl.targetText,
      done: false
    };
  });
}

test('editing a planned day swaps displaced session onto later unfinished slot of new type', () => {
  const week = makeSampleWeek();
  // On Tuesday (SWIM), Ethan switches to GYM (which was on WED)
  const res = ScheduleShift.shiftOnDayEdit(week, 1, 'GYM', { todayStr: '2026-12-15' });
  assert.equal(res.changed, true);
  assert.equal(res.days[1].type, 'GYM');
  assert.equal(res.days[2].type, 'SWIM');
  assert.deepEqual(res.movedIndices, [1, 2]);
  assert.match(res.summary, /TUE → GYM/);
  assert.match(res.summary, /SWIM moved to WED/);
});

test('skipping a planned day (or marking REST) cascades forward and absorbs later REST day', () => {
  const week = makeSampleWeek();
  // Skip WED (GYM); THU=RUN, FRI=BARS, SAT=RUN, SUN=REST should cascade forward
  const res = ScheduleShift.shiftOnSkipDay(week, 2, { todayStr: '2026-12-16' });
  assert.equal(res.changed, true);
  assert.equal(res.days[2].type, 'REST');
  assert.equal(res.days[3].type, 'GYM');
  assert.equal(res.days[4].type, 'RUN');
  assert.equal(res.days[5].type, 'BARS');
  assert.equal(res.days[6].type, 'RUN');
  assert.deepEqual(res.movedIndices, [2, 3, 4, 5, 6]);
  assert.match(res.summary, /WED skipped \(REST\)/);
});

test('logging a workout of a different type adapts that day and moves missed session forward', () => {
  const week = makeSampleWeek();
  // Today is TUE (planned SWIM), but Ethan logs a RUN session
  const res = ScheduleShift.adaptOnLoggedWorkout(week, '2026-12-15', 'RUN', { todayStr: '2026-12-15' });
  assert.equal(res.changed, true);
  assert.equal(res.days[1].type, 'RUN');
  // Displaced SWIM should take THU's RUN slot so no session is lost
  assert.equal(res.days[3].type, 'SWIM');
  assert.deepEqual(res.movedIndices, [1, 3]);
  assert.match(res.summary, /\[SCHEDULE ADAPTED\]/);
});

test('logging a workout matching the planned type does not shift the schedule', () => {
  const week = makeSampleWeek();
  const res = ScheduleShift.adaptOnLoggedWorkout(week, '2026-12-15', 'SWIM', { todayStr: '2026-12-15' });
  assert.equal(res.changed, false);
  assert.deepEqual(res.movedIndices, []);
});

test('never rewrites completed (done) days or past days when shifting', () => {
  const week = makeSampleWeek();
  // MON is past, WED is already marked done
  week[2].done = true;

  // Trying to edit past day MON must be rejected
  const pastRes = ScheduleShift.shiftOnDayEdit(week, 0, 'RUN', { todayStr: '2026-12-15' });
  assert.equal(pastRes.changed, false);
  assert.equal(pastRes.days[0].type, 'BARS');

  // Skipping TUE (SWIM) must skip over done WED (GYM) and cascade starting at THU
  const skipRes = ScheduleShift.shiftOnSkipDay(week, 1, { todayStr: '2026-12-15' });
  assert.equal(skipRes.changed, true);
  assert.equal(skipRes.days[1].type, 'REST');
  assert.equal(skipRes.days[2].type, 'GYM'); // untouched because done=true
  assert.equal(skipRes.days[2].done, true);
  assert.equal(skipRes.days[3].type, 'SWIM');
  assert.equal(skipRes.days[4].type, 'RUN');
  assert.equal(skipRes.days[5].type, 'BARS');
  assert.equal(skipRes.days[6].type, 'RUN');
});

test('syncTargetsOnUnfinishedDays updates remaining unfinished days only, respecting done, past, and customTarget', () => {
  const week = makeSampleWeek();
  week[0].done = true; // past & done
  week[2].done = true; // done
  week[4].customTarget = true;
  week[4].targetText = 'Custom pull-up ladder';

  const newTargets = {
    pullupsReps: 15,
    weightedPullupKg: 17.5,
    benchKg: 67.5,
    free50Sec: 28.9,
    run800Sec: 145,
    runPaceKmh: 14.0
  };

  const res = ScheduleShift.syncTargetsOnUnfinishedDays(week, newTargets, {
    todayStr: '2026-12-15',
    proteinFloorG: 125
  });

  assert.equal(res.changed, true);
  // Past MON and done WED stay untouched
  assert.ok(!res.updatedIndices.includes(0));
  assert.ok(!res.updatedIndices.includes(2));
  assert.match(res.days[2].targetText, /60kg/);
  // Custom target FRI stays untouched
  assert.ok(!res.updatedIndices.includes(4));
  assert.equal(res.days[4].targetText, 'Custom pull-up ladder');
  // Unfinished TUE, THU, SAT, SUN updated with new targets & protein floor
  assert.match(res.days[1].targetText, /28\.9s/);
  assert.match(res.days[3].targetText, /2:25/);
  assert.match(res.days[5].targetText, /14\.0 km\/h/);
  assert.match(res.days[6].targetText, /125g\+ protein/);
});

test('inferSessionTypeFromWorkout classifies workouts against exercise pool', () => {
  assert.equal(
    ScheduleShift.inferSessionTypeFromWorkout({ exercise: 'Weighted Pull-Ups', mode: 'strength', includeBw: true }, SAMPLE_EXERCISES),
    'BARS'
  );
  assert.equal(
    ScheduleShift.inferSessionTypeFromWorkout({ exercise: 'Barbell Bench Press', mode: 'strength', includeBw: false }, SAMPLE_EXERCISES),
    'GYM'
  );
  assert.equal(
    ScheduleShift.inferSessionTypeFromWorkout({ exercise: '50m Freestyle Speed Repeats', mode: 'cardio', pattern: 'swim' }, SAMPLE_EXERCISES),
    'SWIM'
  );
  assert.equal(
    ScheduleShift.inferSessionTypeFromWorkout({ exercise: '800m Interval Repeat', mode: 'cardio', pattern: 'run' }, SAMPLE_EXERCISES),
    'RUN'
  );
});