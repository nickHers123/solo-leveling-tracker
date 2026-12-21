(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.GarminMap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function patternFromType(typeStr) {
    var t = String(typeStr || '').toLowerCase();
    if (!t) return null;
    if (t.indexOf('swim') !== -1) return 'swim';
    if (t.indexOf('hike') !== -1) return 'hike';
    if (t.indexOf('run') !== -1 || t.indexOf('treadmill') !== -1) return 'run';
    return null;
  }

  function dateFromLocal(value) {
    var s = String(value == null ? '' : value).trim();
    if (!s) return null;
    var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
    var us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (us) return us[3] + '-' + pad2(us[1]) + '-' + pad2(us[2]);
    return null;
  }

  function clockFrom(value) {
    if (value == null || value === '') return null;
    if (typeof value === 'number' && isFinite(value)) {
      var d = new Date(value);
      if (!isFinite(d.getTime())) return null;
      return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
    }
    var s = String(value).trim();
    var labeled = s.match(/T(\d{2}):(\d{2})/);
    if (labeled) return labeled[1] + ':' + labeled[2];
    var hm = s.match(/^(\d{1,2}):(\d{2})/);
    if (hm) return pad2(hm[1]) + ':' + hm[2];
    return null;
  }

  function clockToMinutes(clock) {
    var parts = String(clock || '').split(':');
    if (parts.length < 2) return null;
    var h = Number(parts[0]);
    var m = Number(parts[1]);
    if (!isFinite(h) || !isFinite(m)) return null;
    return ((h * 60 + m) % 1440 + 1440) % 1440;
  }

  function minutesToClock(mins) {
    var m = ((Math.round(mins) % 1440) + 1440) % 1440;
    return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
  }

  function durationFromClocks(bed, wake) {
    var b = clockToMinutes(bed);
    var w = clockToMinutes(wake);
    if (b == null || w == null) return null;
    var diff = w - b;
    if (diff <= 0) diff += 1440;
    return diff;
  }

  function firstNum() {
    for (var i = 0; i < arguments.length; i++) {
      if (arguments[i] == null || arguments[i] === '') continue;
      var n = Number(arguments[i]);
      if (isFinite(n)) return n;
    }
    return null;
  }

  function qualityFromScore(score) {
    if (score == null || !isFinite(Number(score))) return 3;
    var n = Number(score);
    if (n >= 1 && n <= 5) return Math.round(n);
    if (n >= 85) return 5;
    if (n >= 70) return 4;
    if (n >= 55) return 3;
    if (n >= 40) return 2;
    return 1;
  }

  function extractScore(src) {
    if (!src || typeof src !== 'object') return null;
    if (src.sleepScores && src.sleepScores.overall && isFinite(Number(src.sleepScores.overall.value))) {
      return Number(src.sleepScores.overall.value);
    }
    if (isFinite(Number(src.sleepScore))) return Number(src.sleepScore);
    if (isFinite(Number(src.overallScore))) return Number(src.overallScore);
    if (src.quality != null && isFinite(Number(src.quality)) && Number(src.quality) >= 1 && Number(src.quality) <= 5) {
      return Number(src.quality);
    }
    return null;
  }

  function parseHmsToSeconds(str) {
    var clean = String(str || '').trim();
    if (!clean) return NaN;
    if (clean.indexOf(':') === -1) {
      var n = parseFloat(clean);
      return isNaN(n) ? NaN : n;
    }
    var parts = clean.split(':').map(Number);
    if (parts.some(function (p) { return !isFinite(p); })) return NaN;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return NaN;
  }

  function parseDurationMin(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (!s) return null;
    var hm = s.match(/(\d+(?:\.\d+)?)\s*h(?:ours?|r)?(?:\s*(\d+)\s*m(?:in)?)?/);
    if (hm && s.indexOf('h') !== -1) return Math.round(Number(hm[1]) * 60 + Number(hm[2] || 0));
    if (s.indexOf(':') !== -1) {
      var sec = parseHmsToSeconds(s);
      if (isFinite(sec) && sec > 0) return Math.round(sec / 60);
      return null;
    }
    var n = parseFloat(s);
    if (!isFinite(n) || n <= 0) return null;
    if (s.indexOf('min') !== -1) return Math.round(n);
    if (n <= 16) return Math.round(n * 60);
    return Math.round(n);
  }

  function mapSleepRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var src = raw.dailySleepDTO && typeof raw.dailySleepDTO === 'object' ? raw.dailySleepDTO : raw;
    var date = dateFromLocal(src.calendarDate || src.date || src.sleepDate || src.calendar_date || '') ||
      dateFromLocal(src.sleepEndTimestampLocal || src.wakeTime || src.wake || '');
    if (!date) return null;
    var bedtime = clockFrom(src.sleepStartTimestampLocal || src.bedtime || src.bedTime || src.sleepStart || src['Bed Time'] || '');
    var wakeTime = clockFrom(src.sleepEndTimestampLocal || src.wakeTime || src.wake || src.sleepEnd || src['Wake Time'] || '');
    var seconds = firstNum(src.sleepTimeSeconds, src.durationInSeconds, src.sleepDurationSeconds, src.asleepSeconds);
    var durationMin = seconds != null && seconds > 0 ? Math.round(seconds / 60) : null;
    if (durationMin == null && src.durationMin != null && isFinite(Number(src.durationMin))) durationMin = Math.round(Number(src.durationMin));
    if (durationMin == null && src.duration != null) durationMin = parseDurationMin(src.duration);
    if ((!bedtime || !wakeTime) && durationMin) {
      wakeTime = wakeTime || '07:00';
      if (!bedtime) bedtime = minutesToClock(clockToMinutes(wakeTime) - durationMin);
    }
    if (bedtime && wakeTime && (!durationMin || durationMin <= 0)) durationMin = durationFromClocks(bedtime, wakeTime);
    if (!bedtime || !wakeTime || !durationMin || durationMin <= 0 || durationMin > 20 * 60) return null;
    var score = extractScore(src);
    return {
      date: date,
      bedtime: bedtime,
      wakeTime: wakeTime,
      durationMin: durationMin,
      quality: qualityFromScore(score),
      notes: score != null ? ('Garmin sleep score ' + Math.round(score)) : 'Garmin'
    };
  }

  function roundDist(distance, unit) {
    if (unit === 'km') return Math.round(distance * 100) / 100;
    return Math.round(distance);
  }

  function finalizeActivity(pattern, date, name, distance, unit, timeSec, garminActivityId) {
    if (pattern !== 'run' && pattern !== 'swim' && pattern !== 'hike') return null;
    if (!date || !isFinite(distance) || distance <= 0 || !isFinite(timeSec) || timeSec <= 0) return null;
    var id = garminActivityId || ['csv', pattern, date, String(distance), unit, String(Math.round(timeSec))].join(':');
    return {
      garminActivityId: String(id),
      date: date,
      exercise: name || (pattern === 'swim' ? 'Swim' : (pattern === 'hike' ? 'Hike' : 'Run')),
      pattern: pattern,
      distance: roundDist(distance, unit),
      unit: unit,
      timeSec: Math.round(timeSec * 100) / 100,
      notes: 'Garmin activity ' + id
    };
  }

  function fromMeters(pattern, meters) {
    if (!isFinite(meters) || meters <= 0) return null;
    if (pattern === 'swim' || meters < 1000) return { distance: meters, unit: 'm' };
    return { distance: meters / 1000, unit: 'km' };
  }

  function parseDistance(raw, pattern) {
    var s = String(raw || '').trim().toLowerCase().replace(/,/g, '');
    var n = parseFloat(s);
    if (!isFinite(n) || n <= 0) return null;
    if (s.indexOf('mi') !== -1) return { distance: n * 1.60934, unit: 'km' };
    if (s.indexOf('km') !== -1) return { distance: n, unit: 'km' };
    if (/[0-9]\s*m$/.test(s) && s.indexOf('km') === -1) return { distance: n, unit: 'm' };
    if (pattern === 'swim') {
      if (n >= 25) return { distance: n, unit: 'm' };
      return { distance: n, unit: 'km' };
    }
    if (n >= 100) return { distance: n, unit: 'm' };
    return { distance: n, unit: 'km' };
  }

  function mapActivityRecord(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var typeKey = '';
    if (raw.activityType && typeof raw.activityType === 'object') {
      typeKey = raw.activityType.typeKey || raw.activityType.type || '';
    } else if (typeof raw.activityType === 'string') {
      typeKey = raw.activityType;
    }
    typeKey = typeKey || raw.activityTypeKey || raw.typeKey || raw['Activity Type'] || '';
    var name = raw.activityName || raw.name || raw.Title || raw.title || '';
    var pattern = patternFromType(typeKey) || patternFromType(name);
    if (!pattern) return null;
    var timeSec = firstNum(raw.duration, raw.durationInSeconds, raw.movingDuration, raw.elapsedDuration);
    if (timeSec == null) {
      var parsed = parseHmsToSeconds(raw.Time || raw.time || raw['Moving Time'] || '');
      timeSec = isFinite(parsed) ? parsed : null;
    }
    var date = dateFromLocal(raw.startTimeLocal || raw.Date || raw.date || '');
    if (!date || timeSec == null) return null;
    var dist;
    if (raw.distanceMeters != null && isFinite(Number(raw.distanceMeters))) {
      dist = fromMeters(pattern, Number(raw.distanceMeters));
    } else if (raw.startTimeLocal != null || raw.activityId != null || raw.activityType) {
      dist = fromMeters(pattern, Number(raw.distance));
    } else if (pattern === 'hike') {
      dist = parseDistance(raw.distance != null ? raw.distance : raw.Distance, 'run');
    } else {
      dist = parseDistance(raw.distance != null ? raw.distance : raw.Distance, pattern);
    }
    if (!dist) return null;
    var id = raw.activityId != null ? String(raw.activityId) : (raw.garminActivityId || raw['Activity ID'] || '');
    return finalizeActivity(pattern, date, String(name || ''), dist.distance, dist.unit, timeSec, id);
  }

  function isSleepLike(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    return !!(obj.calendarDate || obj.dailySleepDTO || obj.sleepTimeSeconds || obj.sleepStartTimestampLocal || obj.bedtime || obj.sleepScore || obj.sleepData);
  }

  function isActivityLike(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    return !!(obj.activityId || obj.activityType || obj.activityName || obj['Activity Type']);
  }

  function collectSleepRecords(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data.filter(isSleepLike);
    if (typeof data !== 'object') return [];
    var keys = ['sleepData', 'dailySleepSummaries', 'sleepSummaries', 'dailySleepDTOs', 'sleeps'];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(data[keys[i]])) return data[keys[i]];
    }
    if (data.dailySleepDTO) return [data];
    if (isSleepLike(data)) return [data];
    return [];
  }

  function collectActivityRecords(data) {
    if (!data) return [];
    if (Array.isArray(data)) return data.filter(isActivityLike);
    if (typeof data !== 'object') return [];
    var keys = ['activities', 'activityList'];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(data[keys[i]])) return data[keys[i]].filter(isActivityLike);
    }
    if (isActivityLike(data)) return [data];
    return [];
  }

  function parseCsv(text) {
    var rows = [];
    var row = [];
    var cell = '';
    var inQuotes = false;
    var s = String(text || '').replace(/^\uFEFF/, '');
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (inQuotes) {
        if (c === '"') {
          if (s[i + 1] === '"') { cell += '"'; i++; }
          else inQuotes = false;
        } else cell += c;
      } else if (c === '"') {
        inQuotes = true;
      } else if (c === ',') {
        row.push(cell);
        cell = '';
      } else if (c === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (c !== '\r') {
        cell += c;
      }
    }
    if (cell.length || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter(function (r) {
      return r.some(function (value) { return String(value || '').trim() !== ''; });
    });
  }

  function headerMap(headers) {
    var map = {};
    headers.forEach(function (h, i) {
      map[String(h || '').trim().toLowerCase()] = i;
    });
    return map;
  }

  function pick(map, row, names) {
    for (var i = 0; i < names.length; i++) {
      var idx = map[names[i]];
      if (idx == null) continue;
      var value = row[idx];
      if (value != null && String(value).trim() !== '') return String(value).trim();
    }
    return '';
  }

  function mapActivityCsvRow(headers, row) {
    var map = headerMap(headers);
    var typeName = pick(map, row, ['activity type', 'type']);
    var title = pick(map, row, ['title', 'activity name', 'name']);
    var pattern = patternFromType(typeName) || patternFromType(title);
    if (!pattern) return null;
    var date = dateFromLocal(pick(map, row, ['date', 'start time']));
    var timeRaw = pick(map, row, ['time', 'moving time', 'elapsed time', 'duration']);
    var timeSec = parseHmsToSeconds(timeRaw);
    var dist = parseDistance(pick(map, row, ['distance']), pattern);
    var id = pick(map, row, ['activity id', 'activityid']);
    if (!dist) return null;
    return finalizeActivity(pattern, date, title || typeName, dist.distance, dist.unit, timeSec, id);
  }

  function mapSleepCsvRow(headers, row) {
    var map = headerMap(headers);
    var date = dateFromLocal(pick(map, row, ['calendar date', 'date', 'sleep date']));
    var bedRaw = pick(map, row, ['bedtime', 'bed time', 'sleep start', 'start time', 'fell asleep']);
    var wakeRaw = pick(map, row, ['wake time', 'wake', 'sleep end', 'end time', 'woke']);
    var durationRaw = pick(map, row, ['sleep time', 'duration', 'asleep', 'time asleep', 'sleep duration']);
    var scoreRaw = pick(map, row, ['sleep score', 'score', 'quality']);
    if (!date) date = dateFromLocal(wakeRaw) || dateFromLocal(bedRaw);
    var record = {
      calendarDate: date,
      bedtime: clockFrom(bedRaw) || bedRaw,
      wakeTime: clockFrom(wakeRaw) || wakeRaw,
      duration: durationRaw,
      sleepScore: scoreRaw === '' ? null : Number(scoreRaw)
    };
    return mapSleepRecord(record);
  }

  function parseGarminFile(text) {
    var trimmed = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!trimmed) return { sleep: [], activities: [], error: 'File is empty.' };
    if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') {
      var data;
      try {
        data = JSON.parse(trimmed);
      } catch (e) {
        return { sleep: [], activities: [], error: 'Could not parse JSON.' };
      }
      var sleep = collectSleepRecords(data).map(mapSleepRecord).filter(Boolean);
      var activities = collectActivityRecords(data).map(mapActivityRecord).filter(Boolean);
      if (!sleep.length && !activities.length) {
        return { sleep: [], activities: [], error: 'No Garmin sleep nights or run/swim/hike activities with duration and distance were in that JSON.' };
      }
      return { sleep: sleep, activities: activities };
    }
    var rows = parseCsv(trimmed);
    if (rows.length < 2) return { sleep: [], activities: [], error: 'CSV needs a header and at least one row.' };
    var headers = rows[0];
    var joined = headers.join(' ').toLowerCase();
    if (joined.indexOf('activity type') !== -1) {
      var mapped = rows.slice(1).map(function (row) { return mapActivityCsvRow(headers, row); }).filter(Boolean);
      if (!mapped.length) {
        return { sleep: [], activities: [], error: 'No run, swim, or hike rows with both duration and distance. Strength rows are skipped.' };
      }
      return { sleep: [], activities: mapped };
    }
    if (joined.indexOf('sleep') !== -1 || joined.indexOf('bed') !== -1 || joined.indexOf('wake') !== -1) {
      var nights = rows.slice(1).map(function (row) { return mapSleepCsvRow(headers, row); }).filter(Boolean);
      if (!nights.length) return { sleep: [], activities: [], error: 'No sleep rows with a date were found.' };
      return { sleep: nights, activities: [] };
    }
    return { sleep: [], activities: [], error: 'Unrecognized file. Use a Garmin Connect activity-list CSV, sleepData.json, or a sleep CSV with date, bedtime, and wake time.' };
  }

  return {
    patternFromType: patternFromType,
    mapSleepRecord: mapSleepRecord,
    mapActivityRecord: mapActivityRecord,
    collectSleepRecords: collectSleepRecords,
    collectActivityRecords: collectActivityRecords,
    parseGarminFile: parseGarminFile,
    qualityFromScore: qualityFromScore
  };
});
