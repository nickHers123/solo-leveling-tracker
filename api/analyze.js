'use strict';

const AI_GATEWAY_URL = process.env.AI_GATEWAY_URL || 'https://ai-gateway.vercel.sh/v1/chat/completions';
const DEFAULT_MODEL = process.env.AI_GATEWAY_MODEL || 'google/gemini-2.5-flash';
const VALID_SESSION_TYPES = ['GYM', 'BARS', 'SWIM', 'RUN', 'REST'];
const VALID_PATTERNS = ['push', 'pull', 'legs', 'core', 'swim', 'run', 'hike'];

function readOidcToken(req) {
  const fromEnv = (process.env.VERCEL_OIDC_TOKEN || '').trim();
  if (fromEnv) return fromEnv;
  const headerVal = req && req.headers ? req.headers['x-vercel-oidc-token'] : '';
  if (Array.isArray(headerVal)) return String(headerVal[0] || '').trim();
  return String(headerVal || '').trim();
}

function parseJsonLoose(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try { return JSON.parse(fenced[1].trim()); } catch (err) {}
    }
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try { return JSON.parse(text.slice(start, end + 1)); } catch (err) {}
    }
    return null;
  }
}

function sanitizeFoodItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .map(function (item) {
      if (!item || typeof item !== 'object') return null;
      const name = String(item.name || '').trim();
      if (!name) return null;
      const protein = Math.max(0, Math.min(400, Math.round(Number(item.protein) || 0)));
      const rawCal = item.calories;
      const calories = rawCal === null || rawCal === '' || rawCal === undefined
        ? null
        : (isFinite(Number(rawCal)) && Number(rawCal) >= 0 ? Math.min(6000, Math.round(Number(rawCal))) : null);
      const quantityNote = String(item.quantityNote || item.quantity_note || item.quantity || '').trim();
      return {
        name: name.slice(0, 120),
        protein: protein,
        calories: calories,
        quantityNote: quantityNote.slice(0, 140)
      };
    })
    .filter(Boolean)
    .slice(0, 15);
}

function sanitizeExerciseResult(parsed) {
  const rawSession = String((parsed && parsed.sessionType) || '').toUpperCase().trim();
  const sessionType = VALID_SESSION_TYPES.includes(rawSession) ? rawSession : null;

  let planChange = null;
  if (parsed && parsed.planChange && typeof parsed.planChange === 'object') {
    const pcType = String(parsed.planChange.sessionType || '').toUpperCase().trim();
    if (VALID_SESSION_TYPES.includes(pcType)) {
      const dayHintRaw = String(parsed.planChange.dayHint || '').trim();
      planChange = {
        sessionType: pcType,
        dayHint: dayHintRaw || 'today'
      };
    }
  }

  const rawItems = Array.isArray(parsed && parsed.items) ? parsed.items : [];
  const items = rawItems
    .map(function (item) {
      if (!item || typeof item !== 'object') return null;
      const exercise = String(item.exercise || item.name || '').trim();
      if (!exercise) return null;
      const rawPattern = String(item.pattern || '').toLowerCase().trim();
      const pattern = VALID_PATTERNS.includes(rawPattern) ? rawPattern : 'pull';
      const isCardio = item.mode === 'cardio' || pattern === 'swim' || pattern === 'run' || pattern === 'hike';
      const sets = Math.max(1, Math.min(20, Math.round(Number(item.sets) || 1)));
      const reps = isCardio ? 1 : Math.max(1, Math.min(200, Math.round(Number(item.reps) || 8)));
      const loadKg = isCardio ? 0 : Math.max(0, Math.min(500, Number(item.loadKg != null ? item.loadKg : item.load_kg) || 0));
      const distance = isCardio && isFinite(Number(item.distance)) && Number(item.distance) > 0
        ? Number(item.distance)
        : (isCardio ? (pattern === 'swim' ? 50 : 5) : null);
      const unit = isCardio
        ? (String(item.unit || '').toLowerCase() === 'km' ? 'km' : 'm')
        : null;
      const timeSec = isCardio && isFinite(Number(item.timeSec)) && Number(item.timeSec) > 0
        ? Number(Number(item.timeSec).toFixed(2))
        : null;
      const itemTypeRaw = String(item.sessionType || '').toUpperCase().trim();
      const itemSessionType = VALID_SESSION_TYPES.includes(itemTypeRaw) ? itemTypeRaw : sessionType;

      return {
        exercise: exercise.slice(0, 120),
        sets: sets,
        reps: reps,
        loadKg: Number(loadKg.toFixed(2)),
        includeBw: !!item.includeBw,
        mode: isCardio ? 'cardio' : 'strength',
        pattern: pattern,
        distance: distance,
        unit: unit,
        timeSec: timeSec,
        notes: String(item.notes || '').trim().slice(0, 140),
        sessionType: itemSessionType || null
      };
    })
    .filter(Boolean)
    .slice(0, 12);

  return {
    sessionType: sessionType,
    planChange: planChange,
    items: items
  };
}

function buildPrompts(kind, text, context) {
  const ctx = context && typeof context === 'object' ? context : {};
  if (kind === 'food') {
    const presetHint = Array.isArray(ctx.presetNames) && ctx.presetNames.length
      ? 'Known user food presets (reuse exact names when they match): ' + ctx.presetNames.slice(0, 40).join(', ') + '.'
      : '';
    return {
      system: [
        'You are a nutrition parser for a workout tracker.',
        'Parse the user text into individual food items with realistic protein grams, calories (kcal), and a short quantityNote.',
        presetHint,
        'Return ONLY valid JSON with shape: {"items":[{"name":string,"protein":number,"calories":number,"quantityNote":string}]}.',
        'Round protein and calories to whole numbers. Do not include markdown or extra commentary.'
      ].filter(Boolean).join(' '),
      user: text
    };
  }

  const exHint = Array.isArray(ctx.exerciseNames) && ctx.exerciseNames.length
    ? 'Known exercise catalog names (prefer exact matches when applicable): ' + ctx.exerciseNames.slice(0, 60).join(', ') + '.'
    : '';
  return {
    system: [
      'You are a workout & regimen parser for a Solo Leveling fitness tracker.',
      'Parse the user text into structured exercise items and detect sessionType (one of GYM, BARS, SWIM, RUN, REST, or null if unclear).',
      'If the user is changing or skipping their planned regimen (e.g., "rest day today", "swap wednesday to swim", "doing gym instead"), populate planChange: {"sessionType":"GYM|BARS|SWIM|RUN|REST","dayHint":"today|tomorrow|MON|TUE|WED|THU|FRI|SAT|SUN"}. Otherwise set planChange to null.',
      exHint,
      'For bodyweight+added-load exercises (e.g. "+12.5kg weighted pull-ups"), set includeBw=true and loadKg=12.5.',
      'For swims/runs like "swam 6x50", set mode="cardio", pattern="swim", sets=6, distance=50, unit="m", timeSec=null unless a time was given.',
      'Return ONLY valid JSON with shape: {"sessionType":"GYM"|"BARS"|"SWIM"|"RUN"|"REST"|null,"planChange":null|{"sessionType":string,"dayHint":string},"items":[{"exercise":string,"sets":number,"reps":number,"loadKg":number,"includeBw":boolean,"mode":"strength"|"cardio","pattern":"push"|"pull"|"legs"|"core"|"swim"|"run"|"hike","distance":number|null,"unit":"m"|"km"|null,"timeSec":number|null,"notes":string,"sessionType":"GYM"|"BARS"|"SWIM"|"RUN"|"REST"|null}]}.'
    ].filter(Boolean).join(' '),
    user: text
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: 'Method not allowed. Use POST.' }));
    return;
  }

  const body = typeof req.body === 'string' ? parseJsonLoose(req.body) : (req.body || {});
  const kind = body && (body.kind === 'food' || body.kind === 'exercise') ? body.kind : '';
  const text = body && typeof body.text === 'string' ? body.text.trim() : '';

  if (!kind || !text) {
    res.statusCode = 400;
    res.end(JSON.stringify({ ok: false, error: 'Required JSON body: { kind: "food" | "exercise", text: string }.' }));
    return;
  }

  if (text.length > 1000) {
    res.statusCode = 400;
    res.end(JSON.stringify({ ok: false, error: 'Input text is too long (max 1000 chars).' }));
    return;
  }

  const token = readOidcToken(req);
  if (!token) {
    res.statusCode = 503;
    res.end(JSON.stringify({ ok: false, error: 'VERCEL_OIDC_TOKEN is unavailable in this environment.' }));
    return;
  }

  const prompts = buildPrompts(kind, text, body.context);

  try {
    const gatewayResp = await fetch(AI_GATEWAY_URL, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompts.system },
          { role: 'user', content: prompts.user }
        ]
      })
    });

    const rawText = await gatewayResp.text();
    const gatewayJson = parseJsonLoose(rawText);

    if (!gatewayResp.ok) {
      const errMsg = (gatewayJson && gatewayJson.error && (gatewayJson.error.message || gatewayJson.error)) ||
        ('AI Gateway HTTP ' + gatewayResp.status);
      res.statusCode = 502;
      res.end(JSON.stringify({ ok: false, error: String(errMsg) }));
      return;
    }

    const content = gatewayJson &&
      gatewayJson.choices &&
      gatewayJson.choices[0] &&
      gatewayJson.choices[0].message &&
      gatewayJson.choices[0].message.content;

    const parsed = parseJsonLoose(content);
    if (!parsed || typeof parsed !== 'object') {
      res.statusCode = 502;
      res.end(JSON.stringify({ ok: false, error: 'AI Gateway returned unreadable JSON.' }));
      return;
    }

    if (kind === 'food') {
      const items = sanitizeFoodItems(parsed.items);
      res.statusCode = 200;
      res.end(JSON.stringify({
        ok: true,
        kind: 'food',
        model: DEFAULT_MODEL,
        items: items
      }));
      return;
    }

    const exRes = sanitizeExerciseResult(parsed);
    res.statusCode = 200;
    res.end(JSON.stringify({
      ok: true,
      kind: 'exercise',
      model: DEFAULT_MODEL,
      sessionType: exRes.sessionType,
      planChange: exRes.planChange,
      items: exRes.items
    }));
  } catch (err) {
    res.statusCode = 502;
    res.end(JSON.stringify({
      ok: false,
      error: err && err.message ? err.message : 'AI Gateway request failed.'
    }));
  }
};