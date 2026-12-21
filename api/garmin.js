// Vercel Serverless Function: api/garmin.js
// Same-origin proxy for Garmin Personal API (pull-only).
// Accepts key from request (POST body apiKey or header X-Garmin-Api-Key),
// falling back to process.env.GARMIN_PERSONAL_API_KEY when set.
// Never logs, stores, or returns keys or tokens.

const GARMIN_BASE = 'https://personal.connectapi.garmin.com';
const TOKEN_URL = GARMIN_BASE + '/personalapitoken-service/personal-api/personal-api-key/token';

function formatYmd(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

function parseYmd(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(String(str))) return null;
  const parts = String(str).split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
}

const MAX_GARMIN_WINDOW_DIFF_DAYS = 30; // 31 inclusive days; sleep summaries max is 31 days

function normalizeDateRange(startStr, endStr) {
  const now = new Date();
  let end = parseYmd(endStr) || now;
  let start = parseYmd(startStr);
  if (!start) {
    start = new Date(end.getTime());
    start.setDate(start.getDate() - 13); // default 14 days when the client omits a start
  }
  if (start > end) {
    const tmp = start;
    start = end;
    end = tmp;
  }
  return { startDate: formatYmd(start), endDate: formatYmd(end) };
}

function splitDateRange(startStr, endStr, maxDiffDays) {
  const range = normalizeDateRange(startStr, endStr);
  const start = parseYmd(range.startDate);
  const end = parseYmd(range.endDate);
  const maxDiff = maxDiffDays == null ? MAX_GARMIN_WINDOW_DIFF_DAYS : maxDiffDays;
  const windows = [];
  let cursorEnd = new Date(end.getTime());
  while (cursorEnd.getTime() >= start.getTime()) {
    const cursorStart = new Date(cursorEnd.getTime());
    cursorStart.setDate(cursorStart.getDate() - maxDiff);
    if (cursorStart.getTime() < start.getTime()) {
      cursorStart.setTime(start.getTime());
    }
    windows.push({ startDate: formatYmd(cursorStart), endDate: formatYmd(cursorEnd) });
    cursorEnd = new Date(cursorStart.getTime());
    cursorEnd.setDate(cursorEnd.getDate() - 1);
  }
  return windows.reverse();
}

function tsToHHMM(ms, tzOffsetMin) {
  if (!isFinite(ms) || ms <= 0) return '';
  const adjusted = typeof tzOffsetMin === 'number' && isFinite(tzOffsetMin)
    ? new Date(ms + tzOffsetMin * 60000)
    : new Date(ms);
  const h = typeof tzOffsetMin === 'number' && isFinite(tzOffsetMin)
    ? adjusted.getUTCHours()
    : adjusted.getHours();
  const m = typeof tzOffsetMin === 'number' && isFinite(tzOffsetMin)
    ? adjusted.getUTCMinutes()
    : adjusted.getMinutes();
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

function tsToLocalYmd(ms, tzOffsetMin) {
  if (!isFinite(ms) || ms <= 0) return '';
  if (typeof tzOffsetMin === 'number' && isFinite(tzOffsetMin)) {
    const d = new Date(ms + tzOffsetMin * 60000);
    return d.getUTCFullYear() + '-' +
      String(d.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(d.getUTCDate()).padStart(2, '0');
  }
  return formatYmd(new Date(ms));
}

function scoreToQuality(score) {
  const n = Number(score);
  if (!isFinite(n) || n <= 0) return 4;
  if (n <= 5) return Math.max(1, Math.min(5, Math.round(n)));
  if (n >= 85) return 5;
  if (n >= 70) return 4;
  if (n >= 55) return 3;
  if (n >= 40) return 2;
  return 1;
}

function mapSleepRecord(raw, tzOffsetMin) {
  if (!raw || typeof raw !== 'object') return null;
  const dto = raw.dailySleepDTO || raw;
  const startMs = Number(dto.sleepStartTimestampLocal || dto.sleepStartTimestampGMT || 0);
  const endMs = Number(dto.sleepEndTimestampLocal || dto.sleepEndTimestampGMT || 0);
  const isLocalTs = !!dto.sleepStartTimestampLocal;

  let date = dto.calendarDate || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) && endMs > 0) {
    date = isLocalTs
      ? new Date(endMs).toISOString().slice(0, 10)
      : tsToLocalYmd(endMs, tzOffsetMin);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  const sleepSec = Number(dto.sleepTimeSeconds) ||
    ((Number(dto.deepSleepSeconds) || 0) + (Number(dto.lightSleepSeconds) || 0) + (Number(dto.remSleepSeconds) || 0)) ||
    (startMs > 0 && endMs > startMs ? Math.round((endMs - startMs) / 1000) : 0);

  if (!isFinite(sleepSec) || sleepSec < 600) return null;
  const durationMin = Math.round(sleepSec / 60);

  let bedtime = '23:00';
  let wakeTime = '07:00';
  if (startMs > 0 && endMs > 0) {
    if (isLocalTs) {
      const s = new Date(startMs);
      const e = new Date(endMs);
      bedtime = String(s.getUTCHours()).padStart(2, '0') + ':' + String(s.getUTCMinutes()).padStart(2, '0');
      wakeTime = String(e.getUTCHours()).padStart(2, '0') + ':' + String(e.getUTCMinutes()).padStart(2, '0');
    } else {
      bedtime = tsToHHMM(startMs, tzOffsetMin) || bedtime;
      wakeTime = tsToHHMM(endMs, tzOffsetMin) || wakeTime;
    }
  }

  const rawScore = (dto.sleepScores && dto.sleepScores.overall && dto.sleepScores.overall.value) ||
    dto.overallSleepScore ||
    dto.sleepScore ||
    null;
  const quality = scoreToQuality(rawScore);

  const noteParts = ['[Garmin]'];
  if (rawScore != null && isFinite(Number(rawScore))) {
    noteParts.push('Score ' + Math.round(Number(rawScore)) + '/100');
  }
  if (dto.deepSleepSeconds) noteParts.push('Deep ' + Math.round(dto.deepSleepSeconds / 60) + 'm');
  if (dto.remSleepSeconds) noteParts.push('REM ' + Math.round(dto.remSleepSeconds / 60) + 'm');

  return {
    date: date,
    bedtime: bedtime,
    wakeTime: wakeTime,
    durationMin: durationMin,
    quality: quality,
    notes: noteParts.join(' · '),
    garminKey: 'garmin_sleep_' + date
  };
}

function classifyActivityPattern(act) {
  const typeKey = String(
    (act.activityType && (act.activityType.typeKey || act.activityType.parentTypeKey)) ||
    act.activityTypeKey ||
    act.typeKey ||
    ''
  ).toLowerCase();
  const name = String(act.activityName || '').toLowerCase();
  const hay = typeKey + ' ' + name;

  if (hay.includes('swim') || hay.includes('pool') || hay.includes('open_water')) return 'swim';
  if (hay.includes('hike') || hay.includes('hiking')) return 'hike';
  if (hay.includes('run') || hay.includes('treadmill') || hay.includes('track') || hay.includes('jog')) return 'run';
  return null;
}

function mapActivityRecord(act, tzOffsetMin) {
  if (!act || typeof act !== 'object') return null;
  const pattern = classifyActivityPattern(act);
  if (!pattern) return null; // Map run, swim, and hike only; never invent strength sets

  const durationSec = Number(act.duration || act.movingDuration || act.elapsedDuration || 0);
  const distMeters = Number(act.distance || 0);
  if (!isFinite(durationSec) || durationSec <= 0 || !isFinite(distMeters) || distMeters <= 0) {
    return null;
  }

  let date = '';
  let ts = Date.now();
  if (act.startTimeLocal && /^\d{4}-\d{2}-\d{2}/.test(String(act.startTimeLocal))) {
    date = String(act.startTimeLocal).slice(0, 10);
    const parsed = Date.parse(String(act.startTimeLocal).replace(' ', 'T'));
    if (isFinite(parsed)) ts = parsed;
  } else if (act.beginTimestamp) {
    ts = Number(act.beginTimestamp);
    date = tsToLocalYmd(ts, tzOffsetMin);
  } else if (act.startTimeGMT && /^\d{4}-\d{2}-\d{2}/.test(String(act.startTimeGMT))) {
    const parsed = Date.parse(String(act.startTimeGMT).replace(' ', 'T') + 'Z');
    if (isFinite(parsed)) {
      ts = parsed;
      date = tsToLocalYmd(parsed, tzOffsetMin);
    } else {
      date = String(act.startTimeGMT).slice(0, 10);
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  let distance;
  let unit;
  if (pattern === 'swim' || distMeters < 1000) {
    distance = Math.round(distMeters);
    unit = 'm';
  } else {
    distance = Number((distMeters / 1000).toFixed(2));
    unit = 'km';
  }

  const title = String(act.activityName || (pattern === 'swim' ? 'Garmin Swim' : (pattern === 'hike' ? 'Garmin Hike' : 'Garmin Run'))).trim();
  const noteParts = ['[Garmin]'];
  if (act.averageHR) noteParts.push('Avg HR ' + Math.round(Number(act.averageHR)));
  if (act.calories) noteParts.push(Math.round(Number(act.calories)) + ' kcal');

  const garminId = act.activityId != null
    ? 'garmin_act_' + String(act.activityId)
    : 'garmin_act_' + date + '_' + pattern + '_' + Math.round(distMeters) + '_' + Math.round(durationSec);

  return {
    garminId: garminId,
    date: date,
    ts: ts,
    mode: 'cardio',
    exercise: title,
    pattern: pattern,
    distance: distance,
    unit: unit,
    timeSec: Number(durationSec.toFixed(2)),
    notes: noteParts.join(' · ')
  };
}

function extractBearerToken(tokenRes) {
  if (!tokenRes) return '';
  let candidate = '';
  if (tokenRes.json && typeof tokenRes.json === 'object') {
    candidate = tokenRes.json.access_token || tokenRes.json.token || tokenRes.json.accessToken || '';
  } else if (typeof tokenRes.json === 'string') {
    candidate = tokenRes.json;
  } else if (typeof tokenRes.text === 'string') {
    candidate = tokenRes.text;
  }
  candidate = String(candidate || '').trim().replace(/^Bearer\s+/i, '').trim();
  if (!candidate || candidate.startsWith('<') || /\s/.test(candidate)) {
    return '';
  }
  return candidate;
}

async function fetchJson(url, options) {
  const resp = await fetch(url, options);
  const text = await resp.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (e) {
    json = null;
  }
  return { ok: resp.ok, status: resp.status, json: json, text: text };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed. Use POST.' });
  }

  let body = {};
  if (req.method === 'POST') {
    if (typeof req.body === 'string') {
      try { body = JSON.parse(req.body); } catch (e) { body = {}; }
    } else if (req.body && typeof req.body === 'object') {
      body = req.body;
    }
  }

  const rawHeaderKey = Array.isArray(req.headers['x-garmin-api-key'])
    ? req.headers['x-garmin-api-key'][0]
    : req.headers['x-garmin-api-key'];
  const envKey = typeof process.env.GARMIN_PERSONAL_API_KEY === 'string'
    ? process.env.GARMIN_PERSONAL_API_KEY.trim()
    : '';
  const apiKey = (typeof body.apiKey === 'string' && body.apiKey.trim()) ||
    (typeof rawHeaderKey === 'string' && rawHeaderKey.trim()) ||
    envKey ||
    '';

  if (!apiKey) {
    return res.status(400).json({
      ok: false,
      error: 'No Garmin personal API key provided. Set GARMIN_PERSONAL_API_KEY on the server, paste your key in the app, or send X-Garmin-Api-Key.'
    });
  }

  const tzOffsetMin = typeof body.tzOffsetMin === 'number' && isFinite(body.tzOffsetMin)
    ? body.tzOffsetMin
    : (req.query && req.query.tzOffsetMin != null ? Number(req.query.tzOffsetMin) : undefined);

  const range = normalizeDateRange(
    body.startDate || (req.query && req.query.startDate),
    body.endDate || (req.query && req.query.endDate)
  );
  const windows = splitDateRange(range.startDate, range.endDate, MAX_GARMIN_WINDOW_DIFF_DAYS);

  try {
    // 1. Exchange Personal API Key for short-lived bearer token
    const tokenRes = await fetchJson(TOKEN_URL, {
      method: 'POST',
      headers: {
        'Authorization': 'ApiKey ' + apiKey,
        'Accept': '*/*'
      }
    });

    if (!tokenRes.ok) {
      return res.status(tokenRes.status === 401 || tokenRes.status === 403 ? 401 : 502).json({
        ok: false,
        error: 'Garmin token exchange failed (HTTP ' + tokenRes.status + '). Check that your Personal API Key is valid.'
      });
    }

    const accessToken = extractBearerToken(tokenRes);
    if (!accessToken) {
      return res.status(502).json({
        ok: false,
        error: 'Garmin token exchange returned no bearer token.'
      });
    }

    const authHeaders = {
      'Authorization': 'Bearer ' + accessToken,
      'Accept': 'application/json'
    };

    // 2. Fetch sleep summaries and activities in Garmin-legal windows (sleep max 31 days).
    const warnings = [];
    const mappedSleep = [];
    const mappedActivities = [];
    const seenSleep = {};
    const seenActs = {};

    async function fetchActivitiesWindow(windowRange) {
      const limit = 50;
      let start = 0;
      const items = [];
      for (let page = 0; page < 20; page++) {
        const activitiesUrl = GARMIN_BASE +
          '/activitylist-service/activities/search/activities?start=' + start +
          '&limit=' + limit +
          '&startDate=' + encodeURIComponent(windowRange.startDate) +
          '&endDate=' + encodeURIComponent(windowRange.endDate);
        const actRes = await fetchJson(activitiesUrl, { method: 'GET', headers: authHeaders });
        if (!actRes.ok || !Array.isArray(actRes.json)) {
          return { ok: actRes.ok, status: actRes.status, items: items };
        }
        actRes.json.forEach(function (act) { items.push(act); });
        if (actRes.json.length < limit) break;
        start += limit;
      }
      return { ok: true, status: 200, items: items };
    }

    for (let w = 0; w < windows.length; w++) {
      const windowRange = windows[w];
      const sleepUrl = GARMIN_BASE +
        '/sleep-service/sleep/dailySleepSummariesByDate?startDate=' +
        encodeURIComponent(windowRange.startDate) +
        '&endDate=' +
        encodeURIComponent(windowRange.endDate);

      const [sleepRes, actPack] = await Promise.all([
        fetchJson(sleepUrl, { method: 'GET', headers: authHeaders }),
        fetchActivitiesWindow(windowRange)
      ]);

      if (sleepRes.ok && sleepRes.json) {
        const rawList = Array.isArray(sleepRes.json)
          ? sleepRes.json
          : (Array.isArray(sleepRes.json.sleepSummaries) ? sleepRes.json.sleepSummaries : [sleepRes.json]);
        rawList.forEach(function (item) {
          const mapped = mapSleepRecord(item, tzOffsetMin);
          if (mapped && !seenSleep[mapped.date]) {
            seenSleep[mapped.date] = true;
            mappedSleep.push(mapped);
          }
        });
      } else if (w === windows.length - 1) {
        const fallbackUrl = GARMIN_BASE + '/sleep-service/sleep/dailySleep?date=' + encodeURIComponent(windowRange.endDate);
        const fbRes = await fetchJson(fallbackUrl, { method: 'GET', headers: authHeaders });
        if (fbRes.ok && fbRes.json) {
          const mapped = mapSleepRecord(fbRes.json, tzOffsetMin);
          if (mapped && !seenSleep[mapped.date]) {
            seenSleep[mapped.date] = true;
            mappedSleep.push(mapped);
          }
        } else {
          warnings.push('Sleep endpoint returned HTTP ' + sleepRes.status);
        }
      } else {
        warnings.push('Sleep endpoint returned HTTP ' + sleepRes.status);
      }

      if (actPack.ok) {
        actPack.items.forEach(function (act) {
          const mapped = mapActivityRecord(act, tzOffsetMin);
          if (!mapped) return;
          const key = mapped.garminId || (mapped.date + '_' + mapped.pattern + '_' + mapped.distance + '_' + mapped.timeSec);
          if (seenActs[key]) return;
          seenActs[key] = true;
          mappedActivities.push(mapped);
        });
      } else {
        warnings.push('Activities endpoint returned HTTP ' + actPack.status);
      }
    }

    return res.status(200).json({
      ok: true,
      pulledAt: new Date().toISOString(),
      range: range,
      windows: windows,
      sleep: mappedSleep,
      activities: mappedActivities,
      warnings: warnings
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: 'Garmin proxy request failed: ' + (err && err.message ? err.message : 'Network error')
    });
  }
};