var GarminMap = require('../garmin-map');

var TOKEN_URL = 'https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token';
var SLEEP_SUMMARIES_URL = 'https://personal.connectapi.garmin.com/sleep-service/sleep/dailySleepSummariesByDate';
var SLEEP_DAILY_URL = 'https://personal.connectapi.garmin.com/sleep-service/sleep/dailySleep';
var ACTIVITIES_URL = 'https://personal.connectapi.garmin.com/activitylist-service/activities/search/activities';

function redact(message, apiKey) {
  var text = String(message || 'Request failed').replace(/\s+/g, ' ').slice(0, 240);
  if (apiKey && apiKey.length > 3) text = text.split(apiKey).join('[redacted]');
  return text;
}

function parseYmd(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return null;
  var parts = String(value).split('-').map(Number);
  var dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (dt.getUTCFullYear() !== parts[0] || dt.getUTCMonth() !== parts[1] - 1 || dt.getUTCDate() !== parts[2]) return null;
  return dt;
}

function eachDate(start, end) {
  var dates = [];
  var cursor = new Date(start.getTime());
  while (cursor.getTime() <= end.getTime() && dates.length <= 31) {
    var y = cursor.getUTCFullYear();
    var m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    var d = String(cursor.getUTCDate()).padStart(2, '0');
    dates.push(y + '-' + m + '-' + d);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body) {
    try { return JSON.parse(req.body); } catch (e) { return null; }
  }
  return {};
}

async function garminFetch(url, token, apiKey) {
  var res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: 'Bearer ' + token
    }
  });
  var text = await res.text();
  var data = null;
  if (text) {
    try { data = JSON.parse(text); } catch (e) { data = null; }
  }
  if (!res.ok) {
    var msg = data && (data.message || data.error || data.reason) || ('Garmin request failed (' + res.status + ')');
    var err = new Error(redact(typeof msg === 'string' ? msg : 'Garmin request failed', apiKey));
    err.status = res.status;
    throw err;
  }
  return data;
}

async function fetchToken(apiKey) {
  var res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      Authorization: 'ApiKey ' + apiKey
    }
  });
  var text = await res.text();
  var data = null;
  if (text) {
    try { data = JSON.parse(text); } catch (e) { data = null; }
  }
  if (!res.ok) {
    var msg = data && (data.message || data.error) || ('Garmin rejected the personal API key (' + res.status + ')');
    var err = new Error(redact(typeof msg === 'string' ? msg : 'Garmin rejected the personal API key', apiKey));
    err.status = res.status === 401 || res.status === 403 ? 401 : 502;
    throw err;
  }
  if (data && typeof data === 'object') {
    var token = data.access_token || data.token || data.accessToken || data.personalAccessToken;
    if (token) return String(token);
  }
  var plain = String(text || '').trim().replace(/^"|"$/g, '');
  if (plain && plain.charAt(0) !== '{' && plain.length < 8000) return plain;
  throw new Error('Garmin token response had no access token');
}

async function fetchSleep(token, apiKey, dates) {
  var start = dates[0];
  var end = dates[dates.length - 1];
  try {
    var summaries = await garminFetch(
      SLEEP_SUMMARIES_URL + '?startDate=' + encodeURIComponent(start) + '&endDate=' + encodeURIComponent(end),
      token,
      apiKey
    );
    return { records: GarminMap.collectSleepRecords(summaries), warning: '' };
  } catch (summaryErr) {
    var records = [];
    var failures = 0;
    for (var i = 0; i < dates.length; i++) {
      try {
        var day = await garminFetch(SLEEP_DAILY_URL + '?date=' + encodeURIComponent(dates[i]), token, apiKey);
        records = records.concat(GarminMap.collectSleepRecords(day));
      } catch (e) {
        failures++;
      }
    }
    if (!records.length && failures === dates.length) throw summaryErr;
    return {
      records: records,
      warning: failures ? 'Some sleep days could not be read.' : ''
    };
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'POST only' });
    return;
  }

  var body = readBody(req);
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Expected a JSON body.' });
    return;
  }

  var apiKey = String(body.apiKey || process.env.GARMIN_PERSONAL_API_KEY || '').trim();
  if (!apiKey) {
    res.status(400).json({ error: 'Missing Garmin personal API key.' });
    return;
  }

  var start = parseYmd(body.startDate);
  var end = parseYmd(body.endDate);
  if (!start || !end || end.getTime() < start.getTime()) {
    res.status(400).json({ error: 'startDate and endDate must be YYYY-MM-DD, with the end on or after the start.' });
    return;
  }
  var span = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  if (span > 31) {
    res.status(400).json({ error: 'Date range is limited to 31 days.' });
    return;
  }

  try {
    var token = await fetchToken(apiKey);
    var dates = eachDate(start, end);
    var sleepResult = await fetchSleep(token, apiKey, dates);
    var activityJson = await garminFetch(
      ACTIVITIES_URL + '?start=0&limit=20&startDate=' + encodeURIComponent(dates[0]) + '&endDate=' + encodeURIComponent(dates[dates.length - 1]),
      token,
      apiKey
    );
    var sleep = sleepResult.records.map(GarminMap.mapSleepRecord).filter(Boolean);
    var activities = GarminMap.collectActivityRecords(activityJson).map(GarminMap.mapActivityRecord).filter(Boolean);
    var payload = { sleep: sleep, activities: activities };
    if (sleepResult.warning) payload.warning = sleepResult.warning;
    res.status(200).json(payload);
  } catch (err) {
    var status = err && err.status && err.status >= 400 && err.status < 500 ? err.status : 502;
    res.status(status).json({ error: redact(err && err.message, apiKey) });
  }
};
