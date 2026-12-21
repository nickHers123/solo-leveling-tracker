(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ScheduleShift = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function cloneDays(days) {
    return (Array.isArray(days) ? days : []).map(function (d) {
      return Object.assign({}, d);
    });
  }

  function formatSecMin(sec) {
    if (!isFinite(sec) || sec < 0) return '--';
    var mins = Math.floor(sec / 60);
    var rem = Math.round(sec - mins * 60);
    return mins + ':' + String(rem).padStart(2, '0');
  }

  function defaultTemplateForType(type, targets, proteinFloorG, dayIndex) {
    var t = targets || {
      pullupsReps: 12,
      weightedPullupKg: 12.5,
      benchKg: 60,
      free50Sec: 29.8,
      run800Sec: 152,
      runPaceKmh: 13.4
    };
    var floor = isFinite(Number(proteinFloorG)) && Number(proteinFloorG) >= 20
      ? Math.round(Number(proteinFloorG))
      : 100;

    if (type === 'GYM') {
      return {
        type: 'GYM',
        env: 'GYM',
        title: 'Strength — Barbell Bench & Legs',
        targetText: 'Barbell Bench Press 4×5 @ ' + t.benchKg + 'kg • Squats & Cable Rows'
      };
    }
    if (type === 'BARS') {
      if (dayIndex === 4) {
        return {
          type: 'BARS',
          env: 'BARS',
          title: 'Calisthenics — Pull/Push Volume',
          targetText: 'Weighted Pull-Ups +' + t.weightedPullupKg + 'kg & Dips • High-rep Pull-Ups (' + t.pullupsReps + '+)'
        };
      }
      return {
        type: 'BARS',
        env: 'BARS',
        title: 'Calisthenics / Bars + Pack',
        targetText: 'Muscle-ups first • Weighted Pull-Ups +' + t.weightedPullupKg + 'kg • Max Pull-Ups target: ' + t.pullupsReps + ' reps'
      };
    }
    if (type === 'SWIM') {
      return {
        type: 'SWIM',
        env: 'POOL',
        title: 'Swimming — 50m Speed + Glide',
        targetText: '6 × 50m Freestyle @ ' + Number(t.free50Sec).toFixed(1) + 's target + breaststroke drills'
      };
    }
    if (type === 'RUN') {
      if (dayIndex === 3) {
        return {
          type: 'RUN',
          env: 'RUN',
          title: 'Running — 800m Speed-Endurance',
          targetText: '3–4 × 800m @ ' + formatSecMin(t.run800Sec) + ' target (3m rest)'
        };
      }
      if (dayIndex === 5) {
        return {
          type: 'RUN',
          env: 'RUN',
          title: 'Aerobic Run or Pool Threshold',
          targetText: '5 km aerobic @ ' + Number(t.runPaceKmh).toFixed(1) + ' km/h (or 400m Breaststroke)'
        };
      }
      return {
        type: 'RUN',
        env: 'RUN',
        title: 'Running — Speed or Aerobic',
        targetText: '3–4 × 800m @ ' + formatSecMin(t.run800Sec) + ' or 5 km @ ' + Number(t.runPaceKmh).toFixed(1) + ' km/h'
      };
    }
    return {
      type: 'REST',
      env: 'HOME',
      title: 'Rest & Recovery',
      targetText: 'Full CNS recovery • ' + floor + 'g+ protein • 8.0h sleep • Optional hollow holds'
    };
  }

  function inferSessionTypeFromWorkout(entry, exercisePool) {
    if (!entry || typeof entry !== 'object') return null;
    if (entry.sessionType && ['GYM', 'BARS', 'SWIM', 'RUN', 'REST'].indexOf(entry.sessionType) !== -1) {
      return entry.sessionType;
    }
    var pat = String(entry.pattern || '').toLowerCase();
    var ex = String(entry.exercise || '').toLowerCase();
    if (pat === 'swim' || /\b(swim|freestyle|breaststroke|backstroke|butterfly|pool|kickboard|pull buoy)\b/.test(ex)) {
      return 'SWIM';
    }
    if (pat === 'run' || pat === 'hike' || /\b(run|jog|sprint|800m|400m|5k|10k|tempo|fartlek|stride|hike)\b/.test(ex)) {
      return 'RUN';
    }
    if (Array.isArray(exercisePool) && ex) {
      var found = exercisePool.find(function (item) {
        return item && String(item.name || '').toLowerCase() === ex;
      });
      if (found) {
        if (found.env === 'POOL') return 'SWIM';
        if (found.env === 'RUN') return 'RUN';
        if (found.env === 'GYM') return 'GYM';
        if (found.env === 'BARS') return 'BARS';
      }
    }
    if (/\b(barbell|smith|cable|machine|leg press|lat pulldown|t-bar|ez-bar|deadlift|hack squat|bench press|hip thrust|incline dumbbell|preacher|face pull|woodchop)\b/.test(ex)) {
      return 'GYM';
    }
    if (/\b(pull-up|pull up|chin-up|chin up|muscle-up|muscle up|dip|bar|lever|hanging leg|toes-to-bar|l-sit|windshield|korean)\b/.test(ex)) {
      return 'BARS';
    }
    if (entry.mode === 'strength') {
      return entry.includeBw ? 'BARS' : 'GYM';
    }
    return null;
  }

  function applySessionPayload(day, payload) {
    day.type = payload.type;
    day.env = payload.env;
    day.title = payload.title;
    day.targetText = payload.targetText;
    if (payload.customTarget) day.customTarget = true;
    else delete day.customTarget;
    if (payload.custom) day.custom = true;
    else delete day.custom;
  }

  function extractPayload(day) {
    return {
      type: day.type,
      env: day.env,
      title: day.title,
      targetText: day.targetText,
      customTarget: !!day.customTarget,
      custom: !!day.custom
    };
  }

  function canModifyDay(day, todayStr) {
    if (!day || day.done) return false;
    if (todayStr && day.date && day.date < todayStr) return false;
    return true;
  }

  function shiftOnDayEdit(days, dayIndex, newType, opts) {
    var options = opts || {};
    var todayStr = options.todayStr || '';
    var targets = options.targets || null;
    var proteinFloorG = options.proteinFloorG;
    var templateFn = typeof options.templateFn === 'function' ? options.templateFn : defaultTemplateForType;
    var customTargetText = typeof options.customTargetText === 'string' ? options.customTargetText.trim() : '';

    var nextDays = cloneDays(days);
    var pos = nextDays.findIndex(function (d) { return d.dayIndex === dayIndex; });
    if (pos === -1) {
      return { days: nextDays, movedIndices: [], changed: false, summary: '' };
    }

    var targetDay = nextDays[pos];
    if (!canModifyDay(targetDay, todayStr)) {
      return {
        days: nextDays,
        movedIndices: [],
        changed: false,
        summary: '[SYSTEM] ' + targetDay.dayLabel + ' is locked (completed or past day) — schedule unchanged.'
      };
    }

    var oldType = targetDay.type;
    var displaced = extractPayload(targetDay);
    var newTpl = templateFn(newType, targets, proteinFloorG, targetDay.dayIndex);

    if (oldType === newType) {
      if (customTargetText && customTargetText !== targetDay.targetText) {
        targetDay.targetText = customTargetText;
        targetDay.customTarget = true;
        targetDay.custom = true;
        return {
          days: nextDays,
          movedIndices: [],
          changed: true,
          summary: '[SYSTEM] Updated ' + targetDay.dayLabel + ' target.'
        };
      }
      return { days: nextDays, movedIndices: [], changed: false, summary: '' };
    }

    // Apply new session to the edited day
    targetDay.type = newTpl.type;
    targetDay.env = newTpl.env;
    targetDay.title = newTpl.title;
    targetDay.targetText = customTargetText || newTpl.targetText;
    targetDay.custom = true;
    if (customTargetText && customTargetText !== newTpl.targetText) {
      targetDay.customTarget = true;
    } else {
      delete targetDay.customTarget;
    }

    var laterSlots = [];
    for (var i = pos + 1; i < nextDays.length; i++) {
      if (canModifyDay(nextDays[i], todayStr)) {
        laterSlots.push(i);
      }
    }

    var movedIndices = [];
    var moves = [];

    if (oldType !== 'REST') {
      if (!laterSlots.length) {
        return {
          days: nextDays,
          movedIndices: [targetDay.dayIndex],
          changed: true,
          summary: '[SCHEDULE SHIFT] ' + targetDay.dayLabel + ' → ' + newType + ' • No later unfinished day left for displaced ' + oldType + '.'
        };
      }

      // If switching to another training type that already exists later this week,
      // place the displaced session into that later slot so the week keeps all sessions with minimal churn.
      var matchLaterPos = -1;
      if (newType !== 'REST') {
        for (var m = 0; m < laterSlots.length; m++) {
          if (nextDays[laterSlots[m]].type === newType) {
            matchLaterPos = m;
            break;
          }
        }
      }

      if (matchLaterPos !== -1) {
        var destIdx = laterSlots[matchLaterPos];
        applySessionPayload(nextDays[destIdx], displaced);
        movedIndices.push(targetDay.dayIndex, nextDays[destIdx].dayIndex);
        return {
          days: nextDays,
          movedIndices: movedIndices,
          changed: true,
          summary: '[SCHEDULE SHIFT] ' + targetDay.dayLabel + ' → ' + newType + ' • Displaced ' + oldType + ' moved to ' + nextDays[destIdx].dayLabel + '.'
        };
      }

      // Otherwise cascade displaced session forward onto later unfinished days,
      // stopping at the first REST day (absorbing it) or the end of the week.
      var restPos = -1;
      for (var r = 0; r < laterSlots.length; r++) {
        if (nextDays[laterSlots[r]].type === 'REST') {
          restPos = r;
          break;
        }
      }
      var endPos = restPos !== -1 ? restPos : (laterSlots.length - 1);
      var carry = displaced;
      var droppedType = null;

      for (var s = 0; s <= endPos; s++) {
        var slotIdx = laterSlots[s];
        var prevPayload = extractPayload(nextDays[slotIdx]);
        applySessionPayload(nextDays[slotIdx], carry);
        movedIndices.push(nextDays[slotIdx].dayIndex);
        moves.push(carry.type + '→' + nextDays[slotIdx].dayLabel);
        carry = prevPayload;
      }
      if (restPos === -1 && carry && carry.type !== 'REST') {
        droppedType = carry.type;
      }

      movedIndices.unshift(targetDay.dayIndex);
      var summary = '[SCHEDULE SHIFT] ' + targetDay.dayLabel + ' → ' + newType + ' • ' + moves.join(', ');
      if (droppedType) {
        summary += ' (' + droppedType + ' overflowed week)';
      }
      return {
        days: nextDays,
        movedIndices: movedIndices,
        changed: true,
        summary: summary + '.'
      };
    }

    // oldType === 'REST' and newType !== 'REST':
    // If newType was scheduled on a later unfinished day, move REST there so the week stays balanced.
    var laterSame = -1;
    for (var k = 0; k < laterSlots.length; k++) {
      if (nextDays[laterSlots[k]].type === newType) {
        laterSame = k;
        break;
      }
    }
    if (laterSame !== -1) {
      var restDestIdx = laterSlots[laterSame];
      var restTpl = templateFn('REST', targets, proteinFloorG, nextDays[restDestIdx].dayIndex);
      applySessionPayload(nextDays[restDestIdx], restTpl);
      movedIndices.push(targetDay.dayIndex, nextDays[restDestIdx].dayIndex);
      return {
        days: nextDays,
        movedIndices: movedIndices,
        changed: true,
        summary: '[SCHEDULE SHIFT] ' + targetDay.dayLabel + ' → ' + newType + ' • REST moved to ' + nextDays[restDestIdx].dayLabel + '.'
      };
    }

    return {
      days: nextDays,
      movedIndices: [targetDay.dayIndex],
      changed: true,
      summary: '[SCHEDULE SHIFT] ' + targetDay.dayLabel + ' → ' + newType + '.'
    };
  }

  function shiftOnSkipDay(days, dayIndex, opts) {
    var res = shiftOnDayEdit(days, dayIndex, 'REST', opts);
    if (res.changed && res.summary) {
      res.summary = res.summary.replace(' → REST', ' skipped (REST)');
    }
    return res;
  }

  function adaptOnLoggedWorkout(days, workoutDate, loggedType, opts) {
    if (!loggedType || loggedType === 'REST') {
      return { days: cloneDays(days), movedIndices: [], changed: false, summary: '' };
    }
    var list = Array.isArray(days) ? days : [];
    var target = list.find(function (d) { return d && d.date === workoutDate; });
    if (!target) {
      return { days: cloneDays(days), movedIndices: [], changed: false, summary: '' };
    }
    var options = opts || {};
    if (!canModifyDay(target, options.todayStr || '')) {
      return { days: cloneDays(days), movedIndices: [], changed: false, summary: '' };
    }
    if (target.type === loggedType) {
      return { days: cloneDays(days), movedIndices: [], changed: false, summary: '' };
    }
    var res = shiftOnDayEdit(days, target.dayIndex, loggedType, options);
    if (res.changed && res.summary) {
      res.summary = res.summary.replace('[SCHEDULE SHIFT]', '[SCHEDULE ADAPTED]');
    }
    return res;
  }

  function syncTargetsOnUnfinishedDays(days, targets, opts) {
    var options = opts || {};
    var todayStr = options.todayStr || '';
    var proteinFloorG = options.proteinFloorG;
    var templateFn = typeof options.templateFn === 'function' ? options.templateFn : defaultTemplateForType;

    var nextDays = cloneDays(days);
    var updatedIndices = [];

    nextDays.forEach(function (d) {
      if (!canModifyDay(d, todayStr)) return;
      if (d.customTarget) return;
      var tpl = templateFn(d.type, targets, proteinFloorG, d.dayIndex);
      if (tpl && tpl.targetText && d.targetText !== tpl.targetText) {
        d.targetText = tpl.targetText;
        updatedIndices.push(d.dayIndex);
      }
    });

    return {
      days: nextDays,
      updatedIndices: updatedIndices,
      changed: updatedIndices.length > 0,
      summary: updatedIndices.length
        ? '[TARGETS SYNCED] Updated ' + updatedIndices.length + ' remaining unfinished ' + (updatedIndices.length === 1 ? 'day.' : 'days.')
        : ''
    };
  }

  return {
    defaultTemplateForType: defaultTemplateForType,
    inferSessionTypeFromWorkout: inferSessionTypeFromWorkout,
    shiftOnDayEdit: shiftOnDayEdit,
    shiftOnSkipDay: shiftOnSkipDay,
    adaptOnLoggedWorkout: adaptOnLoggedWorkout,
    syncTargetsOnUnfinishedDays: syncTargetsOnUnfinishedDays
  };
});