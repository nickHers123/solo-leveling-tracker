(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.AiFallback = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var WORD_NUMS = {
    a: 1, an: 1, one: 1,
    two: 2, couple: 2, pair: 2,
    three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8,
    nine: 9, ten: 10, half: 0.5
  };

  // Approximate calories for built-in presets that omit calories
  var FALLBACK_KCAL_BY_KEY = {
    'steak / beef 200g': 460,
    'chicken breast 200g': 330,
    'whole eggs x3': 210,
    'salmon / fish 180g': 360,
    'milk / dairy protein': 180,
    'banana / fruit bowl': 140,
    'lean pork loin 200g': 340,
    'chicken thighs 200g': 420,
    'shrimp / prawns 180g': 180,
    'canned tuna 150g': 170,
    'firm tofu 200g': 220,
    'egg whites x5': 85,
    'whey protein shake (1 scoop)': 130,
    'greek yogurt 200g': 140,
    'cottage cheese 200g': 190,
    'unsweetened soy milk 500ml': 170,
    'chocolate milk 500ml': 360,
    'hk milk tea / yuenyeung': 220,
    'steamed white rice (large bowl)': 320,
    'rolled oats 80g': 300,
    'pasta / udon bowl (250g cooked)': 360,
    'whole-grain toast x2 + peanut butter': 340,
    'choy sum / gai lan (blanched plate)': 50,
    'broccoli & mixed veg bowl': 80,
    'edamame bowl 150g': 185,
    'mixed nuts / almonds 40g': 240,
    'protein bar': 220,
    'beef jerky / bakkwa 60g': 210,
    'trail mix & dried fruit 60g': 280,
    'char siu rice (bbq pork rice)': 720,
    'siu yuk & white-cut chicken rice': 780,
    'hainanese chicken rice': 680,
    'wonton noodle soup (shrimp)': 430,
    'beef brisket noodles (ngau lam)': 620,
    'satay beef instant noodles + egg': 650,
    'dim sum plate (har gow + siu mai x6)': 380
  };

  var FOOD_STOPWORDS = {
    a: 1, an: 1, the: 1, of: 1, with: 1, some: 1, my: 1, had: 1, ate: 1,
    for: 1, breakfast: 1, lunch: 1, dinner: 1, snack: 1, bowl: 1, plate: 1,
    cup: 1, glass: 1, scoop: 1, scoops: 1, piece: 1, pieces: 1, slice: 1, slices: 1,
    serving: 1, servings: 1, large: 1, small: 1, medium: 1, big: 1
  };

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9.+:/\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function tokenize(str) {
    return normalizeText(str)
      .replace(/[-/]/g, ' ')
      .split(/\s+/)
      .map(function (tok) {
        if (tok.length > 3 && tok.endsWith('es') && !tok.endsWith('ies')) return tok.slice(0, -2);
        if (tok.length > 3 && tok.endsWith('s') && !tok.endsWith('ss')) return tok.slice(0, -1);
        return tok;
      })
      .filter(Boolean);
  }

  function expandFoodSynonyms(tokens) {
    var out = tokens.slice();
    var has = function (w) { return out.indexOf(w) !== -1; };
    if (has('egg')) out.push('whole');
    if (has('shake') || has('whey')) out.push('whey', 'protein', 'shake');
    if (has('rice')) out.push('steamed', 'white', 'rice');
    if (has('chicken') && !has('thigh') && !has('hainanese') && !has('cut')) out.push('breast');
    if (has('beef') && !has('jerky') && !has('brisket') && !has('satay')) out.push('steak');
    if (has('oatmeal')) out.push('rolled', 'oat');
    if (has('yogurt') || has('yoghurt')) out.push('greek', 'yogurt');
    if (has('banana') || has('apple') || has('fruit')) out.push('banana', 'fruit');
    if (has('prawn') || has('shrimp')) out.push('shrimp', 'prawn');
    if (has('pb') || has('peanut')) out.push('peanut', 'butter', 'toast');
    if (has('milk') && !has('soy') && !has('chocolate') && !has('tea')) out.push('dairy', 'protein');
    return out;
  }

  function parseFoodQuantity(clause) {
    var raw = String(clause || '').trim();
    var low = raw.toLowerCase();
    var grams = null;
    var ml = null;
    var count = null;
    var unitLabel = '';

    var gMatch = low.match(/(\d+(?:\.\d+)?)\s*(?:g|grams?)\b/);
    if (gMatch) {
      grams = parseFloat(gMatch[1]);
      unitLabel = gMatch[1] + 'g';
    }
    var mlMatch = low.match(/(\d+(?:\.\d+)?)\s*ml\b/);
    if (mlMatch) {
      ml = parseFloat(mlMatch[1]);
      unitLabel = mlMatch[1] + 'ml';
    }

    var xMatch = low.match(/\b(?:x\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*x)\b/);
    if (xMatch) {
      count = parseFloat(xMatch[1] || xMatch[2]);
    }

    if (count == null) {
      var leadNum = low.match(/^\s*(\d+(?:\.\d+)?)\s+(?:(scoops?|bowls?|plates?|cups?|glasses?|slices?|pieces?|servings?)\s+(?:of\s+)?)?/);
      if (leadNum && !(grams != null && low.indexOf(leadNum[1] + 'g') !== -1) && !(ml != null && low.indexOf(leadNum[1] + 'ml') !== -1)) {
        count = parseFloat(leadNum[1]);
        if (leadNum[2]) unitLabel = leadNum[1] + ' ' + leadNum[2];
      }
    }

    if (count == null) {
      var wordMatch = low.match(/^\s*(a|an|one|two|three|four|five|six|seven|eight|nine|ten|half|couple|pair)\b(?:\s+of)?(?:\s+(scoops?|bowls?|plates?|cups?|glasses?|slices?|pieces?|servings?))?/);
      if (wordMatch && WORD_NUMS[wordMatch[1]] != null) {
        count = WORD_NUMS[wordMatch[1]];
        if (wordMatch[2]) unitLabel = wordMatch[1] + ' ' + wordMatch[2];
      }
    }

    return {
      grams: grams,
      ml: ml,
      count: count,
      unitLabel: unitLabel || raw
    };
  }

  function extractBaseUnit(presetName) {
    var low = String(presetName || '').toLowerCase();
    var g = low.match(/(\d+(?:\.\d+)?)\s*g\b/);
    if (g) return { kind: 'g', amount: parseFloat(g[1]) };
    var ml = low.match(/(\d+(?:\.\d+)?)\s*ml\b/);
    if (ml) return { kind: 'ml', amount: parseFloat(ml[1]) };
    var x = low.match(/x\s*(\d+(?:\.\d+)?)\b/);
    if (x) return { kind: 'count', amount: parseFloat(x[1]) };
    var scoop = low.match(/(\d+(?:\.\d+)?)\s*scoop/);
    if (scoop) return { kind: 'count', amount: parseFloat(scoop[1]) };
    return { kind: 'count', amount: 1 };
  }

  function computeFoodRatio(qty, baseUnit) {
    if (qty.grams != null && baseUnit.kind === 'g' && baseUnit.amount > 0) {
      return qty.grams / baseUnit.amount;
    }
    if (qty.ml != null && baseUnit.kind === 'ml' && baseUnit.amount > 0) {
      return qty.ml / baseUnit.amount;
    }
    if (qty.count != null && qty.count > 0) {
      if (baseUnit.kind === 'count' && baseUnit.amount > 0) {
        return qty.count / baseUnit.amount;
      }
      return qty.count;
    }
    return 1;
  }

  function parseFoodTextLocally(text, presets, userMeals) {
    var raw = String(text || '').trim();
    if (!raw) return { source: 'local', items: [] };

    var clauses = raw
      .split(/\s*(?:,|;|\n|\+|&|\band\b)\s*/i)
      .map(function (c) { return c.trim(); })
      .filter(Boolean);

    // Build unified candidate list (user's own meals + presets)
    var candidates = [];
    var seenNames = {};
    (Array.isArray(userMeals) ? userMeals : []).forEach(function (m) {
      if (!m || !m.name) return;
      var k = m.name.trim().toLowerCase();
      if (seenNames[k]) return;
      seenNames[k] = true;
      candidates.push({
        name: m.name.trim(),
        protein: Math.max(0, Number(m.protein) || 0),
        calories: m.calories != null && isFinite(Number(m.calories)) ? Math.round(Number(m.calories)) : null,
        notes: m.notes || '',
        from: 'user_meal'
      });
    });
    (Array.isArray(presets) ? presets : []).forEach(function (p) {
      if (!p || !p.name) return;
      var k = p.name.trim().toLowerCase();
      if (seenNames[k]) return;
      seenNames[k] = true;
      candidates.push({
        name: p.name.trim(),
        protein: Math.max(0, Number(p.protein) || 0),
        calories: p.calories != null && isFinite(Number(p.calories))
          ? Math.round(Number(p.calories))
          : (FALLBACK_KCAL_BY_KEY[k] != null ? FALLBACK_KCAL_BY_KEY[k] : null),
        notes: p.notes || '',
        from: p.custom ? 'custom_preset' : 'preset'
      });
    });

    var items = [];
    clauses.forEach(function (clause) {
      var qty = parseFoodQuantity(clause);
      var cleanedTokens = tokenize(clause).filter(function (t) {
        return !FOOD_STOPWORDS[t] && !/^\d+(?:\.\d+)?(?:g|ml|x)?$/.test(t);
      });
      var expanded = expandFoodSynonyms(cleanedTokens);
      if (!expanded.length) return;

      var best = null;
      var bestScore = 0;

      candidates.forEach(function (cand) {
        var candTokens = tokenize(cand.name);
        var noteTokens = tokenize(cand.notes);
        var score = 0;
        var coreHits = 0;

        expanded.forEach(function (tok) {
          if (candTokens.indexOf(tok) !== -1) {
            score += 3;
            coreHits++;
          } else if (noteTokens.indexOf(tok) !== -1) {
            score += 1;
          }
        });

        // Penalize extra unmatched words slightly so specific presets win
        if (coreHits > 0) {
          score += coreHits / Math.max(1, candTokens.length);
          if (cand.from === 'user_meal') score += 0.35;
          if (cand.from === 'custom_preset') score += 0.25;
        }

        if (score > bestScore) {
          bestScore = score;
          best = cand;
        }
      });

      if (best && bestScore >= 2.5) {
        var baseUnit = extractBaseUnit(best.name);
        var ratio = computeFoodRatio(qty, baseUnit);
        var scaledProtein = Math.max(0, Math.round(best.protein * ratio));
        var baseCal = best.calories != null
          ? best.calories
          : (FALLBACK_KCAL_BY_KEY[best.name.toLowerCase()] != null ? FALLBACK_KCAL_BY_KEY[best.name.toLowerCase()] : null);
        var scaledCal = baseCal != null ? Math.max(0, Math.round(baseCal * ratio)) : null;

        items.push({
          name: best.name,
          protein: scaledProtein,
          calories: scaledCal,
          quantityNote: clause,
          matchedFrom: best.from
        });
      } else {
        // Keep unmatched item so user can still edit protein/calories in confirmation UI
        var fallbackName = clause.replace(/^\s*(?:a|an|\d+(?:\.\d+)?)\s+/i, '').trim() || clause;
        items.push({
          name: fallbackName.charAt(0).toUpperCase() + fallbackName.slice(1),
          protein: 0,
          calories: null,
          quantityNote: clause + ' (unmatched — edit macros)',
          matchedFrom: 'unmatched'
        });
      }
    });

    return { source: 'local', items: items };
  }

  // ---------- EXERCISE LOCAL FALLBACK PARSER ----------
  function parseTimeSecFromClause(str) {
    var mMinSec = str.match(/(?:in|@)?\s*(\d{1,2}):(\d{2}(?:\.\d+)?)\b/);
    if (mMinSec) {
      return parseInt(mMinSec[1], 10) * 60 + parseFloat(mMinSec[2]);
    }
    var mSec = str.match(/(?:in|@)?\s*(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds)\b/i);
    if (mSec) {
      return parseFloat(mSec[1]);
    }
    return null;
  }

  function detectDayHint(low) {
    if (/\btoday\b/.test(low)) return 'today';
    if (/\btomorrow\b/.test(low)) return 'tomorrow';
    var days = [
      { re: /\bmon(?:day)?\b/, key: 'MON' },
      { re: /\btue(?:sday|s)?\b/, key: 'TUE' },
      { re: /\bwed(?:nesday|s)?\b/, key: 'WED' },
      { re: /\bthu(?:rsday|rs|r)?\b/, key: 'THU' },
      { re: /\bfri(?:day)?\b/, key: 'FRI' },
      { re: /\bsat(?:urday)?\b/, key: 'SAT' },
      { re: /\bsun(?:day)?\b/, key: 'SUN' }
    ];
    for (var i = 0; i < days.length; i++) {
      if (days[i].re.test(low)) return days[i].key;
    }
    return null;
  }

  function detectExplicitSessionType(low) {
    if (/\b(rest|rest day|skip|off day|recovery day)\b/.test(low)) return 'REST';
    if (/\b(swim|swam|swimming|pool|freestyle|breaststroke|backstroke|butterfly)\b/.test(low)) return 'SWIM';
    if (/\b(run|ran|running|jog|jogged|track|800m|400m|5k|10k|sprint|sprints)\b/.test(low)) return 'RUN';
    if (/\b(gym|barbell|bench press|squat|deadlift|cable|machine|smith|leg press|lat pulldown)\b/.test(low)) return 'GYM';
    if (/\b(bars|calisthenics|pull[- ]?ups?|chin[- ]?ups?|muscle[- ]?ups?|dips?|hanging leg|toes[- ]?to[- ]?bar|l[- ]?sit)\b/.test(low)) return 'BARS';
    return null;
  }

  function matchExerciseFromPool(clause, exercisePool, hintedPattern) {
    var tokens = tokenize(clause).filter(function (t) {
      return !/^\d+(?:\.\d+)?(?:kg|lb|lbs|m|km|s|sec|x)?$/.test(t) &&
        !/^\d+x\d+$/.test(t) &&
        ['set', 'sets', 'rep', 'reps', 'did', 'logged', 'today', 'for', 'at', 'with', 'in', 'swam', 'ran'].indexOf(t) === -1;
    });

    var low = clause.toLowerCase();
    var extra = [];
    if (/\bpull\s*ups?\b/.test(low)) extra.push('pull', 'up');
    if (/\bpush\s*ups?\b/.test(low)) extra.push('push', 'up');
    if (/\bmuscle\s*ups?\b/.test(low)) extra.push('muscle', 'up');
    if (/\bchin\s*ups?\b/.test(low)) extra.push('chin', 'up');
    if (/\bweighted\b|\+\s*\d/.test(low)) extra.push('weighted');
    if (/\bbench\b/.test(low) && !/\bdip\b|\bstep\b/.test(low)) extra.push('barbell', 'bench', 'press');
    if (/\bswim|swam\b/.test(low) && !/\bbreast|back|fly|butter\b/.test(low)) extra.push('50m', 'freestyle');
    if (/\bbreast\b/.test(low)) extra.push('breaststroke');
    if (/\bran|run\b/.test(low) && /\b800/.test(low)) extra.push('800m', 'interval');
    if (/\bran|run\b/.test(low) && !/\b800|400|200|100\b/.test(low)) extra.push('aerobic', 'run');

    var allTokens = tokens.concat(extra);
    var best = null;
    var bestScore = 0;

    (Array.isArray(exercisePool) ? exercisePool : []).forEach(function (ex) {
      if (!ex || !ex.name) return;
      var exTokens = tokenize(ex.name);
      var score = 0;
      allTokens.forEach(function (t) {
        if (exTokens.indexOf(t) !== -1) score += 3;
      });
      if (hintedPattern && ex.pattern === hintedPattern) score += 2;
      if (score > bestScore) {
        bestScore = score;
        best = ex;
      }
    });

    return bestScore >= 3 ? best : null;
  }

  function parseExerciseTextLocally(text, exercisePool) {
    var raw = String(text || '').trim();
    if (!raw) return { source: 'local', sessionType: null, planChange: null, items: [] };

    var fullLow = raw.toLowerCase();
    var dayHint = detectDayHint(fullLow);
    var isPlanDirective = /\b(change|swap|move|switch|shift|set|make|skip|rest day|instead|do .* today)\b/.test(fullLow);
    var explicitType = detectExplicitSessionType(fullLow);

    var clauses = raw
      .split(/\s*(?:,|;|\n|\band\b)\s*/i)
      .map(function (c) { return c.trim(); })
      .filter(Boolean);

    var items = [];
    var inferredTypes = [];

    clauses.forEach(function (clause) {
      var low = clause.toLowerCase();
      var clauseType = detectExplicitSessionType(low);

      // Skip pure rest/plan-change directives from becoming set logs
      if (/\b(rest day|taking rest|skip today|skip session|off day)\b/.test(low) ||
          (/^(change|swap|switch|move|set|make)\b/.test(low) && !/\d+\s*[x×]\s*\d+/.test(low))) {
        if (clauseType) inferredTypes.push(clauseType);
        return;
      }

      var isSwim = /\b(swim|swam|swimming|freestyle|breaststroke|backstroke|butterfly|pool)\b/.test(low);
      var isRun = /\b(run|ran|running|jog|jogged|sprint|800m|400m|5k|10k|km)\b/.test(low) && !isSwim;
      var hintedPattern = isSwim ? 'swim' : (isRun ? 'run' : null);

      var matched = matchExerciseFromPool(clause, exercisePool, hintedPattern);

      // Parse sets x reps (or sets x distance for swim/run)
      var sets = 1;
      var reps = matched && matched.defaultReps ? matched.defaultReps : 8;
      var distance = matched && matched.defaultDist ? matched.defaultDist : null;
      var unit = matched && matched.defaultUnit ? matched.defaultUnit : (isSwim ? 'm' : 'km');

      var sxr = low.match(/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(km|m)?\b/);
      if (sxr) {
        sets = Math.max(1, Math.min(20, parseInt(sxr[1], 10)));
        var secondVal = parseFloat(sxr[2]);
        if (isSwim || isRun || sxr[3] === 'm' || sxr[3] === 'km' || (matched && matched.isCardio)) {
          distance = secondVal;
          unit = sxr[3] || (secondVal >= 25 ? 'm' : 'km');
        } else {
          reps = Math.max(1, Math.round(secondVal));
        }
      } else {
        var distOnly = low.match(/(\d+(?:\.\d+)?)\s*(km|m)\b/);
        if (distOnly && (isSwim || isRun || (matched && matched.isCardio))) {
          distance = parseFloat(distOnly[1]);
          unit = distOnly[2];
        }
        var setsOnly = low.match(/(\d+)\s*sets?\b/);
        if (setsOnly) sets = Math.max(1, Math.min(20, parseInt(setsOnly[1], 10)));
        var repsOnly = low.match(/(\d+)\s*reps?\b/);
        if (repsOnly) reps = Math.max(1, parseInt(repsOnly[1], 10));
      }

      // Parse load kg (supports +12.5kg, 62.5kg, 60 kg, @ 15kg)
      var loadKg = 0;
      var explicitPlusBw = false;
      var plusKgMatch = low.match(/\+\s*(\d+(?:\.\d+)?)\s*(?:kg)?\b/);
      var kgMatch = low.match(/(?:@\s*)?(\d+(?:\.\d+)?)\s*kg\b/);
      if (plusKgMatch) {
        loadKg = parseFloat(plusKgMatch[1]);
        explicitPlusBw = true;
      } else if (kgMatch) {
        loadKg = parseFloat(kgMatch[1]);
      } else if (matched && matched.defaultWeight != null && !/\bbw\b|\bbodyweight\b/.test(low)) {
        loadKg = Number(matched.defaultWeight) || 0;
      }

      var timeSec = parseTimeSecFromClause(low);
      var isCardio = isSwim || isRun || !!(matched && matched.isCardio);

      var exerciseName = matched
        ? matched.name
        : clause
            .replace(/\d+\s*[x×]\s*\d+(?:\.\d+)?\s*(?:km|m)?/gi, '')
            .replace(/\+?\s*\d+(?:\.\d+)?\s*kg/gi, '')
            .replace(/\b(?:in|@)\s*\d+:\d+(?:\.\d+)?/gi, '')
            .replace(/\s+/g, ' ')
            .trim();
      if (!exerciseName) exerciseName = isSwim ? '50m Freestyle Speed Repeats' : (isRun ? 'Aerobic Run' : clause);

      var itemSessionType = clauseType;
      if (!itemSessionType && matched) {
        if (matched.env === 'POOL') itemSessionType = 'SWIM';
        else if (matched.env === 'RUN') itemSessionType = 'RUN';
        else if (matched.env === 'GYM') itemSessionType = 'GYM';
        else if (matched.env === 'BARS') itemSessionType = 'BARS';
      }
      if (itemSessionType) inferredTypes.push(itemSessionType);

      if (isCardio) {
        items.push({
          exercise: exerciseName,
          sets: sets,
          reps: 1,
          loadKg: 0,
          includeBw: false,
          mode: 'cardio',
          pattern: isSwim ? 'swim' : ((matched && matched.pattern) || 'run'),
          distance: distance || (isSwim ? 50 : 5),
          unit: unit || (isSwim ? 'm' : 'km'),
          timeSec: timeSec,
          notes: clause,
          sessionType: itemSessionType || (isSwim ? 'SWIM' : 'RUN')
        });
      } else {
        items.push({
          exercise: exerciseName,
          sets: sets,
          reps: reps,
          loadKg: loadKg,
          includeBw: explicitPlusBw || !!(matched && matched.includeBw),
          mode: 'strength',
          pattern: (matched && matched.pattern) || 'pull',
          distance: null,
          unit: null,
          timeSec: null,
          notes: clause,
          sessionType: itemSessionType || 'BARS'
        });
      }
    });

    var resolvedSessionType = explicitType || inferredTypes[0] || null;
    var planChange = null;
    if (resolvedSessionType && (isPlanDirective || resolvedSessionType === 'REST' || (items.length === 0 && resolvedSessionType))) {
      planChange = {
        sessionType: resolvedSessionType,
        dayHint: dayHint || 'today'
      };
    }

    return {
      source: 'local',
      sessionType: resolvedSessionType,
      planChange: planChange,
      items: items
    };
  }

  return {
    parseFoodTextLocally: parseFoodTextLocally,
    parseExerciseTextLocally: parseExerciseTextLocally
  };
});