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

  // Built-in common & Hong Kong foods (used when no user meal or better preset matches)
  var COMMON_FOODS = [
    { name: 'Pineapple Bun (Bo Lo Bau)', aliases: ['pineapple bun', 'bo lo bau', 'bolo bao', 'bo lo bao'], protein: 6, calories: 360, baseCount: 1, baseGrams: 90 },
    { name: 'Pineapple Bun with Butter (Bo Lo Yau)', aliases: ['pineapple bun with butter', 'bo lo yau', 'bolo yau'], protein: 6, calories: 460, baseCount: 1, baseGrams: 105 },
    { name: 'Big Mac', aliases: ['big mac'], protein: 25, calories: 550, baseCount: 1, baseGrams: 215 },
    { name: 'Cheeseburger / Burger', aliases: ['burger', 'cheeseburger', 'hamburger', 'beef burger'], protein: 24, calories: 520, baseCount: 1, baseGrams: 200 },
    { name: 'Chicken Burger', aliases: ['chicken burger', 'mcchicken'], protein: 22, calories: 480, baseCount: 1, baseGrams: 190 },
    { name: 'French Fries', aliases: ['fries', 'french fries', 'chips'], protein: 4, calories: 320, baseCount: 1, baseGrams: 115 },
    { name: 'Pizza Slice', aliases: ['pizza', 'pizza slice', 'cheese pizza', 'pepperoni pizza'], protein: 12, calories: 285, baseCount: 1, baseGrams: 110 },
    { name: 'Sushi (6 pcs)', aliases: ['sushi', 'nigiri', 'sushi roll', 'maki'], protein: 24, calories: 320, baseCount: 6, baseGrams: 200 },
    { name: 'Ramen', aliases: ['ramen', 'tonkotsu ramen', 'shoyu ramen', 'miso ramen'], protein: 26, calories: 580, baseCount: 1, baseGrams: 500 },
    { name: 'Dumplings (x6)', aliases: ['dumpling', 'dumplings', 'gyoza', 'potsticker', 'potstickers', 'jiaozi'], protein: 16, calories: 260, baseCount: 6, baseGrams: 150 },
    { name: 'Siu Mai (x6)', aliases: ['siu mai', 'shumai', 'shaomai'], protein: 18, calories: 280, baseCount: 6, baseGrams: 150 },
    { name: 'Har Gow (x4)', aliases: ['har gow', 'hargow', 'shrimp dumpling', 'shrimp dumplings'], protein: 12, calories: 180, baseCount: 4, baseGrams: 100 },
    { name: 'Congee', aliases: ['congee', 'jook', 'rice porridge', 'porridge'], protein: 10, calories: 260, baseCount: 1, baseGrams: 350 },
    { name: 'Cheung Fun (Rice Noodle Roll)', aliases: ['cheung fun', 'rice noodle roll', 'rice roll'], protein: 6, calories: 240, baseCount: 1, baseGrams: 180 },
    { name: 'Egg Tart (Dan Tat)', aliases: ['egg tart', 'dan tat', 'custard tart', 'portuguese egg tart'], protein: 4, calories: 220, baseCount: 1, baseGrams: 65 },
    { name: 'Orange Juice', aliases: ['orange juice', 'oj'], protein: 2, calories: 110, baseCount: 1, baseMl: 250 },
    { name: 'Coffee', aliases: ['coffee', 'black coffee', 'americano', 'espresso', 'iced coffee'], protein: 1, calories: 15, baseCount: 1, baseMl: 250 },
    { name: 'Latte / Cappuccino', aliases: ['latte', 'cappuccino', 'flat white', 'iced latte'], protein: 8, calories: 140, baseCount: 1, baseMl: 300 },
    { name: 'Bubble Tea / Boba', aliases: ['bubble tea', 'boba', 'boba tea', 'pearl milk tea'], protein: 2, calories: 350, baseCount: 1, baseMl: 500 },
    { name: 'Ham (2 slices / 60g)', aliases: ['ham', 'sliced ham', 'deli ham'], protein: 12, calories: 90, baseCount: 2, baseGrams: 60 },
    { name: 'Sausage', aliases: ['sausage', 'sausages', 'hot dog', 'frankfurter'], protein: 12, calories: 210, baseCount: 1, baseGrams: 70 },
    { name: 'Berries', aliases: ['berries', 'berry', 'blueberries', 'blueberry', 'strawberries', 'strawberry', 'raspberries', 'raspberry', 'blackberries', 'mixed berries'], protein: 1, calories: 65, baseCount: 1, baseGrams: 100 },
    { name: 'Pork Chop', aliases: ['pork chop', 'pork chops', 'fried pork chop', 'grilled pork chop'], protein: 32, calories: 340, baseCount: 1, baseGrams: 150 },
    { name: 'Pork Chop Rice', aliases: ['pork chop rice', 'baked pork chop rice'], protein: 36, calories: 780, baseCount: 1, baseGrams: 450 },
    { name: 'Fried Rice', aliases: ['fried rice', 'egg fried rice', 'yangzhou fried rice', 'chicken fried rice', 'shrimp fried rice'], protein: 18, calories: 620, baseCount: 1, baseGrams: 350 },
    { name: 'Claypot Rice (Bo Zai Fan)', aliases: ['claypot rice', 'clay pot rice', 'bo zai fan'], protein: 30, calories: 750, baseCount: 1, baseGrams: 450 },
    { name: 'Curry Chicken Rice', aliases: ['curry chicken rice', 'chicken curry rice', 'curry rice'], protein: 32, calories: 760, baseCount: 1, baseGrams: 450 },
    { name: 'Fish Ball Noodles', aliases: ['fish ball noodles', 'fishball noodles', 'fish ball noodle soup', 'fishball noodle soup'], protein: 22, calories: 420, baseCount: 1, baseGrams: 400 },
    { name: 'Beef Noodle Soup', aliases: ['beef noodle soup', 'beef noodles', 'taiwanese beef noodle soup'], protein: 28, calories: 540, baseCount: 1, baseGrams: 450 },
    { name: 'Cart Noodles (Che Zai Min)', aliases: ['cart noodles', 'che zai min'], protein: 24, calories: 550, baseCount: 1, baseGrams: 450 },
    { name: 'Cup Noodles / Instant Noodles', aliases: ['cup noodles', 'cup noodle', 'instant noodles', 'instant noodle', 'noodles'], protein: 9, calories: 350, baseCount: 1, baseGrams: 75 },
    { name: 'Egg White Omelette', aliases: ['egg white omelette', 'egg white omelet', 'egg whites omelette', 'egg whites omelet'], protein: 18, calories: 140, baseCount: 1, baseGrams: 180 },
    { name: 'Omelette', aliases: ['omelette', 'omelet', 'cheese omelette'], protein: 18, calories: 260, baseCount: 1, baseGrams: 180 },
    { name: 'Chicken Sandwich', aliases: ['chicken sandwich', 'grilled chicken sandwich', 'chicken club sandwich'], protein: 24, calories: 420, baseCount: 1, baseGrams: 200 },
    { name: 'Tuna Sandwich', aliases: ['tuna sandwich', 'tuna salad sandwich', 'tuna melt'], protein: 22, calories: 400, baseCount: 1, baseGrams: 190 },
    { name: 'Ham & Cheese Sandwich', aliases: ['ham and cheese sandwich', 'ham & cheese sandwich', 'ham sandwich'], protein: 20, calories: 380, baseCount: 1, baseGrams: 180 },
    { name: 'Sandwich', aliases: ['sandwich', 'egg sandwich', 'club sandwich'], protein: 15, calories: 350, baseCount: 1, baseGrams: 170 },
    { name: 'Mac and Cheese', aliases: ['mac and cheese', 'mac & cheese', 'macaroni and cheese', 'mac n cheese'], protein: 16, calories: 460, baseCount: 1, baseGrams: 250 },
    { name: 'Cheese (Slice / 30g)', aliases: ['cheese', 'cheddar', 'cheddar cheese', 'mozzarella', 'mozzarella cheese', 'swiss cheese', 'parmesan', 'cheese slice'], protein: 7, calories: 110, baseCount: 1, baseGrams: 30 },
    { name: 'Bread / Toast (1 slice)', aliases: ['bread', 'toast', 'white bread', 'whole wheat bread', 'sourdough'], protein: 4, calories: 80, baseCount: 1, baseGrams: 35 },
    { name: 'Bacon (2 strips)', aliases: ['bacon', 'bacon strips'], protein: 6, calories: 90, baseCount: 2, baseGrams: 30 },
    { name: 'Fried Chicken / Wings', aliases: ['fried chicken', 'chicken wings', 'chicken nuggets'], protein: 24, calories: 380, baseCount: 1, baseGrams: 150 },
    { name: 'Avocado', aliases: ['avocado'], protein: 3, calories: 240, baseCount: 1, baseGrams: 150 },
    { name: 'Avocado Toast', aliases: ['avocado toast'], protein: 8, calories: 280, baseCount: 1, baseGrams: 120 },
    { name: 'Fish and Chips', aliases: ['fish and chips', 'fish & chips'], protein: 30, calories: 840, baseCount: 1, baseGrams: 350 },
    { name: 'Sweet Potato', aliases: ['sweet potato', 'potato', 'baked potato'], protein: 3, calories: 160, baseCount: 1, baseGrams: 180 },
    { name: 'Ice Cream', aliases: ['ice cream', 'gelato'], protein: 4, calories: 210, baseCount: 1, baseGrams: 100 },
    { name: 'Mango Pudding', aliases: ['mango pudding', 'hk mango pudding', 'dim sum mango pudding'], protein: 3, calories: 180, baseCount: 1, baseGrams: 150 }
  ];

  // Fixed compound dish phrases that must NOT be split on "and" / "&" / "with"
  var PROTECTED_FOOD_PHRASES = [
    'mac and cheese',
    'mac & cheese',
    'macaroni and cheese',
    'mac n cheese',
    'fish and chips',
    'fish & chips',
    'ham and cheese sandwich',
    'ham & cheese sandwich',
    'ham and cheese toastie',
    'peanut butter and jelly',
    'pb and j',
    'pb & j',
    'sweet and sour pork',
    'sweet and sour chicken',
    'hot and sour soup',
    'salt and pepper squid',
    'salt and pepper tofu',
    'salt and pepper chicken',
    'cookies and cream',
    'pineapple bun with butter',
    'toast with peanut butter',
    'toast with pb',
    'trail mix & dried fruit',
    'trail mix and dried fruit',
    'siu yuk & white-cut chicken rice',
    'siu yuk and white-cut chicken rice',
    'broccoli & mixed veg',
    'broccoli and mixed veg'
  ];

  var FOOD_STOPWORDS = {
    a: 1, an: 1, the: 1, of: 1, with: 1, some: 1, my: 1, had: 1, ate: 1,
    mcdonalds: 1, mcdonald: 1, kfc: 1, fairwood: 1, i: 1,
    for: 1, breakfast: 1, lunch: 1, dinner: 1, snack: 1, bowl: 1, plate: 1,
    cup: 1, glass: 1, scoop: 1, piece: 1, slice: 1, serving: 1, box: 1,
    pack: 1, order: 1, pot: 1, can: 1, bottle: 1, strip: 1, link: 1,
    large: 1, small: 1, medium: 1, big: 1, plain: 1, fresh: 1, hot: 1,
    warm: 1, cold: 1, one: 1, two: 1, three: 1, four: 1, five: 1,
    six: 1, seven: 1, eight: 1, nine: 1, ten: 1, half: 1, couple: 1, pair: 1
  };

  var CONTAINER_UNITS = {
    bowl: 1, bowls: 1, plate: 1, plates: 1, cup: 1, cups: 1,
    glass: 1, glasses: 1, serving: 1, servings: 1, box: 1, boxes: 1,
    pack: 1, packs: 1, order: 1, orders: 1, pot: 1, pots: 1,
    can: 1, cans: 1, bottle: 1, bottles: 1
  };

  // Required qualifiers on certain presets so generic single-word queries don't falsely hit them
  var PRESET_REQUIRED_QUALIFIERS = {
    'cottage cheese': ['cottage'],
    'unsweetened soy milk': ['soy'],
    'chocolate milk': ['chocolate'],
    'hk milk tea': ['tea', 'yuenyeung'],
    'egg whites': ['white'],
    'beef jerky': ['jerky', 'bakkwa'],
    'beef brisket noodles': ['brisket', 'ngau', 'noodle'],
    'satay beef instant noodles': ['satay']
  };

  function normalizeText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/:/g, ' ')
      .replace(/[^a-z0-9.+/\s-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function singularize(tok) {
    if (!tok || tok.length <= 3) return tok;
    if (tok.endsWith('ies') && tok.length > 4) return tok.slice(0, -3) + 'y';
    if (/(?:ch|sh|x|z|s|o)es$/.test(tok)) return tok.slice(0, -2);
    if (tok.endsWith('s') && !tok.endsWith('ss') && !tok.endsWith('us') && !tok.endsWith('is')) {
      return tok.slice(0, -1);
    }
    return tok;
  }

  function tokenize(str) {
    return normalizeText(str)
      .replace(/[-/]/g, ' ')
      .split(/\s+/)
      .map(singularize)
      .filter(Boolean);
  }

  function cleanFoodTokens(str) {
    return tokenize(str).filter(function (t) {
      return !FOOD_STOPWORDS[t] && !/^\d+(?:\.\d+)?(?:g|ml|x)?$/.test(t);
    });
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function expandFoodSynonyms(tokens) {
    var extra = [];
    var has = function (w) { return tokens.indexOf(w) !== -1; };
    var len = tokens.length;

    // Only expand generic ingredients when the user actually asked for the plain ingredient
    if (has('egg') && len === 1) {
      extra.push('whole');
    }
    if ((has('shake') || has('whey')) && !has('milkshake')) {
      extra.push('whey', 'protein', 'shake');
    }
    if (has('rice') && tokens.every(function (t) { return t === 'rice' || t === 'white' || t === 'steamed'; })) {
      extra.push('steamed', 'white');
    }
    if (has('chicken') && len === 1) {
      extra.push('breast');
    }
    if (has('beef') && len === 1) {
      extra.push('steak');
    }
    if (has('oatmeal') || (has('oat') && len <= 2)) {
      extra.push('rolled', 'oat');
    }
    if (has('yogurt') || has('yoghurt')) {
      extra.push('greek', 'yogurt');
    }
    if (has('banana') || has('apple') || has('fruit')) {
      extra.push('banana', 'fruit');
    }
    if (has('prawn') || has('shrimp')) {
      extra.push('shrimp', 'prawn');
    }
    if (has('pb') || (has('peanut') && has('butter'))) {
      extra.push('peanut', 'butter', 'toast');
    }
    if (has('milk') && len === 1) {
      extra.push('dairy', 'protein');
    }
    if (has('chicken') && has('rice') && len === 2) {
      extra.push('hainanese');
    }
    return extra;
  }

  function parseFoodQuantity(clause) {
    var raw = String(clause || '').trim();
    var low = raw.toLowerCase();
    var grams = null;
    var ml = null;
    var count = null;
    var isContainerUnit = false;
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
      var fracMatch = low.match(/^\s*(\d+)\s*\/\s*(\d+)\s+(?:(scoops?|bowls?|plates?|cups?|glasses?|slices?|pieces?|servings?|boxes?|packs?)\s+(?:of\s+)?)?/);
      if (fracMatch && parseFloat(fracMatch[2]) > 0) {
        count = parseFloat(fracMatch[1]) / parseFloat(fracMatch[2]);
        if (fracMatch[3]) {
          unitLabel = fracMatch[1] + '/' + fracMatch[2] + ' ' + fracMatch[3];
          isContainerUnit = !!CONTAINER_UNITS[fracMatch[3]];
        }
      }
    }

    if (count == null) {
      var trailNum = low.match(/(\d+(?:\.\d+)?)\s*(slices?|pieces?|pcs)\b/);
      if (trailNum) {
        count = parseFloat(trailNum[1]);
        unitLabel = trailNum[1] + ' ' + trailNum[2];
      }
    }

    if (count == null) {
      var leadNum = low.match(/^\s*(\d+(?:\.\d+)?)\s+(?:(scoops?|bowls?|plates?|cups?|glasses?|slices?|pieces?|servings?|boxes?|packs?|orders?|pots?|cans?|bottles?|strips?|links?)\s+(?:of\s+)?)?/);
      if (leadNum && !(grams != null && low.indexOf(leadNum[1] + 'g') !== -1) && !(ml != null && low.indexOf(leadNum[1] + 'ml') !== -1)) {
        count = parseFloat(leadNum[1]);
        if (leadNum[2]) {
          unitLabel = leadNum[1] + ' ' + leadNum[2];
          isContainerUnit = !!CONTAINER_UNITS[leadNum[2]];
        }
      }
    }

    if (count == null) {
      var wordMatch = low.match(/^\s*(a|an|one|two|three|four|five|six|seven|eight|nine|ten|half|couple|pair)\b(?:\s+of)?(?:\s+(?:a|an)\b)?(?:\s+(scoops?|bowls?|plates?|cups?|glasses?|slices?|pieces?|servings?|boxes?|packs?|orders?|pots?|cans?|bottles?|strips?|links?))?/);
      if (wordMatch && WORD_NUMS[wordMatch[1]] != null) {
        count = WORD_NUMS[wordMatch[1]];
        if (wordMatch[2]) {
          unitLabel = wordMatch[1] + ' ' + wordMatch[2];
          isContainerUnit = !!CONTAINER_UNITS[wordMatch[2]];
        }
      }
    }

    return {
      grams: grams,
      ml: ml,
      count: count,
      isContainerUnit: isContainerUnit,
      unitLabel: unitLabel || raw
    };
  }

  function extractBaseUnit(cand) {
    if (cand.baseGrams || cand.baseMl || cand.baseCount) {
      return {
        grams: cand.baseGrams || null,
        ml: cand.baseMl || null,
        count: cand.baseCount || 1
      };
    }
    var low = String(cand.name || '').toLowerCase();
    var grams = null;
    var ml = null;
    var count = 1;
    var g = low.match(/(\d+(?:\.\d+)?)\s*g\b/);
    if (g) grams = parseFloat(g[1]);
    var m = low.match(/(\d+(?:\.\d+)?)\s*ml\b/);
    if (m) ml = parseFloat(m[1]);
    var x = low.match(/x\s*(\d+(?:\.\d+)?)\b/);
    if (x) count = parseFloat(x[1]);
    else {
      var scoop = low.match(/(\d+(?:\.\d+)?)\s*scoop/);
      if (scoop) count = parseFloat(scoop[1]);
    }
    return { grams: grams, ml: ml, count: count };
  }

  function computeFoodRatio(qty, baseUnit, clauseLow, candNameLow) {
    if (qty.grams != null && baseUnit.grams && baseUnit.grams > 0) {
      return qty.grams / baseUnit.grams;
    }
    if (qty.ml != null && baseUnit.ml && baseUnit.ml > 0) {
      return qty.ml / baseUnit.ml;
    }
    if (qty.count != null && qty.count > 0) {
      if (qty.isContainerUnit) {
        return qty.count;
      }
      if (baseUnit.count && baseUnit.count > 0) {
        return qty.count / baseUnit.count;
      }
      return qty.count;
    }
    // Singular "egg" (e.g. "cup noodles with egg") should scale Whole Eggs x3 to 1 egg
    if (baseUnit.count > 1 && /\begg\b/.test(clauseLow) && !/\beggs\b/.test(clauseLow) && /\bwhole eggs\b/.test(candNameLow)) {
      return 1 / baseUnit.count;
    }
    return 1;
  }

  function buildFoodCandidates(presets, userMeals) {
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
        aliases: [],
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
        aliases: [],
        from: p.custom ? 'custom_preset' : 'preset'
      });
    });

    COMMON_FOODS.forEach(function (cf) {
      var k = cf.name.toLowerCase();
      if (seenNames[k]) return;
      seenNames[k] = true;
      candidates.push({
        name: cf.name,
        protein: cf.protein,
        calories: cf.calories,
        notes: '',
        aliases: cf.aliases || [],
        baseGrams: cf.baseGrams || null,
        baseMl: cf.baseMl || null,
        baseCount: cf.baseCount || 1,
        from: 'estimate'
      });
    });

    return candidates;
  }

  function violatesPresetQualifier(candNameLow, rawTokens) {
    var keys = Object.keys(PRESET_REQUIRED_QUALIFIERS);
    for (var i = 0; i < keys.length; i++) {
      if (candNameLow.indexOf(keys[i]) !== -1) {
        var req = PRESET_REQUIRED_QUALIFIERS[keys[i]];
        var matched = req.some(function (q) { return rawTokens.indexOf(q) !== -1; });
        if (!matched) return true;
      }
    }
    return false;
  }

  function scoreFoodCandidate(clauseLow, coreTokens, extraTokens, cand) {
    var candNameLow = normalizeText(cand.name);
    if (cand.from === 'preset' && violatesPresetQualifier(candNameLow, coreTokens)) {
      return { score: 0, coverage: 0 };
    }

    var candTokens = cleanFoodTokens(cand.name);
    var noteTokens = cleanFoodTokens(cand.notes);
    var allAliases = (cand.aliases || []).map(normalizeText);

    // Strip leading quantity/articles from clauseLow for phrase checks
    var strippedClause = normalizeText(clauseLow)
      .replace(/^\s*(?:\d+(?:\.\d+)?(?:\s*\/\s*\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|half|couple|pair)\s+(?:of\s+)?(?:(?:scoops?|bowls?|plates?|cups?|glasses?|slices?|pieces?|servings?|boxes?|packs?|orders?|pots?|cans?|bottles?|strips?|links?)\s+(?:of\s+)?)?/i, '')
      .replace(/\b\d+(?:\.\d+)?\s*(?:g|grams?|ml)\b/gi, '')
      .replace(/\b(?:x\s*\d+|\d+\s*x)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    var phraseBonus = 0;
    if (strippedClause) {
      if (candNameLow === strippedClause) {
        phraseBonus = 10;
      } else {
        var segments = candNameLow.split(/[/()+]/).map(function (s) { return s.trim(); }).filter(Boolean);
        for (var s = 0; s < segments.length; s++) {
          if (segments[s] === strippedClause) {
            phraseBonus = Math.max(phraseBonus, 9);
          } else if (strippedClause.length >= 4 && segments[s].indexOf(strippedClause) !== -1 && coreTokens.length >= 2) {
            phraseBonus = Math.max(phraseBonus, 6);
          }
        }
        for (var a = 0; a < allAliases.length; a++) {
          var al = allAliases[a];
          if (al === strippedClause) {
            phraseBonus = Math.max(phraseBonus, 9.5);
          } else if (al.length >= 4 && strippedClause.indexOf(al) !== -1) {
            var alTokCount = cleanFoodTokens(al).length;
            if (alTokCount >= coreTokens.length) {
              phraseBonus = Math.max(phraseBonus, 8);
            } else if (alTokCount >= 2) {
              phraseBonus = Math.max(phraseBonus, 4);
            }
          } else if (strippedClause.length >= 4 && al.indexOf(strippedClause) !== -1 && coreTokens.length >= 2) {
            phraseBonus = Math.max(phraseBonus, 5);
          }
        }
      }
    }

    var directHits = 0;
    var aliasTokenHits = 0;
    var noteHits = 0;
    var aliasTokenUnion = {};
    allAliases.forEach(function (al) {
      cleanFoodTokens(al).forEach(function (t) { aliasTokenUnion[t] = true; });
    });

    coreTokens.forEach(function (tok) {
      if (candTokens.indexOf(tok) !== -1) {
        directHits++;
      } else if (aliasTokenUnion[tok]) {
        aliasTokenHits++;
      } else if (noteTokens.indexOf(tok) !== -1) {
        noteHits++;
      }
    });

    // Count synonym expansion hits (e.g. "oatmeal" -> "rolled", "oat")
    var extraHits = 0;
    extraTokens.forEach(function (tok) {
      if (candTokens.indexOf(tok) !== -1) {
        extraHits++;
      }
    });

    var effectiveDirect = directHits + aliasTokenHits;
    var queryCoverage = coreTokens.length > 0 ? effectiveDirect / coreTokens.length : 0;

    // Anti-collapse guard: for multi-word queries, a candidate that only hits 1 word
    // (e.g. "rice" in "fried rice", "egg" in "egg tart", "chicken" in "chicken sandwich",
    // "fish" in "fish ball noodles") must NOT match unless it had a strong full-phrase match.
    if (coreTokens.length >= 2 && effectiveDirect < 2 && phraseBonus < 5) {
      return { score: 0, coverage: 0 };
    }

    if (effectiveDirect === 0 && extraHits === 0 && noteHits === 0 && phraseBonus === 0) {
      return { score: 0, coverage: 0 };
    }

    var score = phraseBonus;
    score += directHits * 3.5;
    score += aliasTokenHits * 3.0;
    score += noteHits * 0.75;
    score += extraHits * 2.2;

    if (coreTokens.length === 1 && effectiveDirect === 0 && extraHits > 0) {
      queryCoverage = 1;
    }

    score += queryCoverage * 3.0;
    if (effectiveDirect + extraHits > 0) {
      score += (Math.min(candTokens.length, effectiveDirect + extraHits) / Math.max(1, candTokens.length)) * 1.5;
    }

    // Precedence bonuses: user_meal > custom_preset > preset > built-in estimate
    if (cand.from === 'user_meal' && (effectiveDirect > 0 || extraHits > 0 || phraseBonus > 0)) {
      score += 2.0;
    } else if (cand.from === 'custom_preset' && (effectiveDirect > 0 || extraHits > 0 || phraseBonus > 0)) {
      score += 1.0;
    } else if (cand.from === 'preset' && (effectiveDirect > 0 || extraHits > 0 || phraseBonus > 0)) {
      score += 0.6;
    }

    return { score: score, coverage: queryCoverage };
  }

  function findBestFoodMatch(clause, candidates) {
    var coreTokens = cleanFoodTokens(clause);
    if (!coreTokens.length) return { best: null, score: 0, coverage: 0 };
    var extraTokens = expandFoodSynonyms(coreTokens);
    var clauseLow = clause.toLowerCase();

    var best = null;
    var bestScore = 0;
    var bestCoverage = 0;
    candidates.forEach(function (cand) {
      var res = scoreFoodCandidate(clauseLow, coreTokens, extraTokens, cand);
      if (res.score > bestScore) {
        bestScore = res.score;
        bestCoverage = res.coverage;
        best = cand;
      }
    });
    return { best: best, score: bestScore, coverage: bestCoverage };
  }

  function splitFoodClauses(raw, userMeals) {
    var protectedList = PROTECTED_FOOD_PHRASES.slice();
    (Array.isArray(userMeals) ? userMeals : []).forEach(function (m) {
      if (m && m.name && /\b(and|with)\b|&|\+/i.test(m.name)) {
        protectedList.push(m.name.trim().toLowerCase());
      }
    });
    // Longest first so specific phrases mask before shorter ones
    protectedList.sort(function (a, b) { return b.length - a.length; });

    var masked = raw;
    var placeholders = [];
    protectedList.forEach(function (phrase) {
      var re = new RegExp('\\b' + escapeRegExp(phrase) + '\\b', 'gi');
      masked = masked.replace(re, function (m) {
        var idx = placeholders.length;
        placeholders.push(m);
        return '__PHRASE_' + idx + '__';
      });
    });

    var parts = masked
      .split(/\s*(?:,|;|\n|\+|&|\band\b)\s*/i)
      .map(function (c) {
        return c.replace(/__PHRASE_(\d+)__/g, function (_, idx) {
          return placeholders[parseInt(idx, 10)] || '';
        }).trim();
      })
      .filter(Boolean);

    return parts;
  }

  function normalizeCorrectionKey(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/^yesterday(?:\s*[:,\-–—]\s*|\s+)/i, '')
      .replace(/[^a-z0-9.+\/\s-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripLeadingDatePrefix(raw) {
    var s = String(raw || '').trim();
    if (/^yesterday$/i.test(s)) {
      return { text: '', dateOffsetDays: -1, dateHint: 'yesterday' };
    }
    var m = s.match(/^yesterday(?:\s*[:,\-–—]\s*|\s+)(.+)$/i);
    if (m) {
      return { text: m[1].trim(), dateOffsetDays: -1, dateHint: 'yesterday' };
    }
    return { text: s, dateOffsetDays: 0, dateHint: null };
  }

  function formatCountAdjustedFoodName(baseName, qty, baseUnit) {
    var name = String(baseName || '');
    if (!qty || qty.count == null || qty.grams != null || qty.ml != null || qty.isContainerUnit) {
      return name;
    }
    var n = Number(qty.count);
    if (!isFinite(n) || n <= 0) return name;
    var countStr = (Math.abs(n - Math.round(n)) < 1e-6) ? String(Math.round(n)) : String(Number(n.toFixed(1)));

    // e.g. "Whole Eggs x3" -> "Whole Eggs x2", "Dumplings (x6)" -> "Dumplings (x2)"
    // Only rewrite a serving count at the end, or a trailing "(x6)".
    // Do not rewrite an "x6" that is part of the dish name, e.g. "Siu Mai x6" inside parentheses.
    if (/\bx\s*\d+(?:\.\d+)?\s*$/i.test(name) || /\(x\s*\d+(?:\.\d+)?\)\s*$/i.test(name)) {
      return name.replace(/\bx\s*\d+(?:\.\d+)?/i, 'x' + countStr);
    }

    // e.g. "Bread / Toast (1 slice)" -> "Bread / Toast (2 slices)", "Bacon (2 strips)" -> "Bacon (1 strip)"
    var unitRe = /\b(\d+(?:\.\d+)?)\s*(slices?|strips?|pcs?|pieces?|scoops?|eggs?)\b/i;
    if (unitRe.test(name)) {
      return name.replace(unitRe, function (_, _num, u) {
        var ul = u.toLowerCase();
        var unitOut = u;
        if (ul === 'slice' || ul === 'slices') unitOut = n === 1 ? 'slice' : 'slices';
        else if (ul === 'strip' || ul === 'strips') unitOut = n === 1 ? 'strip' : 'strips';
        else if (ul === 'piece' || ul === 'pieces') unitOut = n === 1 ? 'piece' : 'pieces';
        else if (ul === 'scoop' || ul === 'scoops') unitOut = n === 1 ? 'scoop' : 'scoops';
        else if (ul === 'egg' || ul === 'eggs') unitOut = n === 1 ? 'egg' : 'eggs';
        else if (ul === 'pc' || ul === 'pcs') unitOut = n === 1 ? 'pc' : 'pcs';
        return countStr + ' ' + unitOut;
      });
    }

    return name;
  }

  function lookupFoodCorrection(clause, corrections) {
    if (!corrections || typeof corrections !== 'object') return null;
    var key = normalizeCorrectionKey(clause);
    if (key && corrections[key]) {
      return { entry: corrections[key], ratio: 1 };
    }
    // Try stripped leading quantity if exact phrase was not stored
    var qty = parseFoodQuantity(clause);
    if (qty && qty.count != null && qty.grams == null && qty.ml == null) {
      var stripped = normalizeCorrectionKey(
        String(clause || '').replace(/^\s*(?:\d+(?:\.\d+)?|a|an|one|two|three|four|five|six|seven|eight|nine|ten|half|couple|pair)\s+/i, '')
      );
      if (stripped && corrections[stripped]) {
        return { entry: corrections[stripped], ratio: qty.count };
      }
    }
    return null;
  }

  function parseFoodTextLocally(text, presets, userMeals, corrections) {
    var dateInfo = stripLeadingDatePrefix(text);
    var raw = dateInfo.text;
    if (!raw) return { source: 'local', items: [], dateOffsetDays: dateInfo.dateOffsetDays, dateHint: dateInfo.dateHint };

    var candidates = buildFoodCandidates(presets, userMeals);
    var initialClauses = splitFoodClauses(raw, userMeals);

    // Handle "with" / "w/" splitting when the combined phrase is not itself a single dish covering both sides
    var finalClauses = [];
    initialClauses.forEach(function (clause) {
      if (/\b(?:with|w\/)\b/i.test(clause)) {
        var wholeMatch = findBestFoodMatch(clause, candidates);
        var keepWhole = false;
        if (/\btoast\b/i.test(clause) && /\bpeanut\b/i.test(clause) && /\bbutter\b/i.test(clause)) {
          keepWhole = true;
        }
        if (!keepWhole && wholeMatch.best) {
          var candHasWith = /\bwith\b/i.test(wholeMatch.best.name) ||
            (wholeMatch.best.aliases || []).some(function (a) { return /\bwith\b/i.test(a); });
          if (wholeMatch.best.from === 'user_meal' && wholeMatch.coverage >= 0.75 && wholeMatch.score >= 8) {
            keepWhole = true;
          } else if (candHasWith && wholeMatch.coverage >= 0.9 && wholeMatch.score >= 12) {
            keepWhole = true;
          }
        }
        if (!keepWhole) {
          var sub = clause.split(/\s*(?:\bwith\b|\bw\/)\s*/i).map(function (s) { return s.trim(); }).filter(Boolean);
          if (sub.length > 1) {
            sub.forEach(function (s) { finalClauses.push(s); });
            return;
          }
        }
      }
      finalClauses.push(clause);
    });

    var items = [];
    finalClauses.forEach(function (clause) {
      var qty = parseFoodQuantity(clause);
      var coreTokens = cleanFoodTokens(clause);
      if (!coreTokens.length) return;

      // 1. Check user's learned corrections first
      var learned = lookupFoodCorrection(clause, corrections);
      if (learned && learned.entry) {
        var ce = learned.entry;
        var cRatio = learned.ratio || 1;
        var cName = cRatio !== 1 ? formatCountAdjustedFoodName(ce.name, qty, { count: 1 }) : ce.name;
        var cProtein = Math.max(0, Math.round((Number(ce.protein) || 0) * cRatio));
        var cCal = ce.calories != null && isFinite(Number(ce.calories))
          ? Math.max(0, Math.round(Number(ce.calories) * cRatio))
          : null;
        items.push({
          name: cName,
          protein: cProtein,
          calories: cCal,
          quantityNote: clause + ' (learned)',
          matchedFrom: 'learned',
          rawClause: clause,
          isEstimate: false
        });
        return;
      }

      var match = findBestFoodMatch(clause, candidates);
      if (match.best && match.score >= 5.0) {
        var best = match.best;
        var baseUnit = extractBaseUnit(best);
        var ratio = computeFoodRatio(qty, baseUnit, clause.toLowerCase(), best.name.toLowerCase());
        var scaledProtein = Math.max(0, Math.round(best.protein * ratio));
        var baseCal = best.calories != null
          ? best.calories
          : (FALLBACK_KCAL_BY_KEY[best.name.toLowerCase()] != null ? FALLBACK_KCAL_BY_KEY[best.name.toLowerCase()] : null);
        var scaledCal = baseCal != null ? Math.max(0, Math.round(baseCal * ratio)) : null;
        var displayName = formatCountAdjustedFoodName(best.name, qty, baseUnit);

        items.push({
          name: displayName,
          protein: scaledProtein,
          calories: scaledCal,
          quantityNote: best.from === 'estimate' ? (clause + ' (est.)') : clause,
          matchedFrom: best.from,
          rawClause: clause,
          isEstimate: best.from === 'estimate'
        });
      } else {
        var fallbackName = clause.replace(/^\s*(?:a|an|\d+(?:\.\d+)?)\s+/i, '').trim() || clause;
        items.push({
          name: fallbackName.charAt(0).toUpperCase() + fallbackName.slice(1),
          protein: 0,
          calories: null,
          quantityNote: clause + ' (unmatched — edit macros)',
          matchedFrom: 'unmatched',
          rawClause: clause,
          isEstimate: false
        });
      }
    });

    return {
      source: 'local',
      items: items,
      dateOffsetDays: dateInfo.dateOffsetDays,
      dateHint: dateInfo.dateHint
    };
  }

  // ---------- EXERCISE LOCAL FALLBACK PARSER ----------

  // Specialized variation modifiers in exercise names; penalized unless the user actually said them
  var EXERCISE_VARIATION_MODIFIERS = {
    one: 1, arm: 1, single: 1, leg: 1, bulgarian: 1, split: 1, pistol: 1,
    cossack: 1, goblet: 1, archer: 1, typewriter: 1, pike: 1, diamond: 1,
    pseudo: 1, planche: 1, deficit: 1, slow: 1, eccentric: 1, weighted: 1,
    explosive: 1, korean: 1, straight: 1, incline: 1, decline: 1, close: 1,
    wide: 1, chest: 1, copenhagen: 1, side: 1, reverse: 1, elevated: 1,
    tuck: 1, adv: 1, front: 1, lever: 1, chair: 1, couch: 1, smith: 1,
    hack: 1, trap: 1, preacher: 1, kneeling: 1, seated: 1, lying: 1,
    prone: 1, inverted: 1, towel: 1, door: 1, slider: 1, wall: 1,
    box: 1, jump: 1, park: 1, low: 1, db: 1, pack: 1, belt: 1,
    adductor: 1, hip: 1, dragon: 1, flag: 1, hollow: 1, vacuum: 1
  };

  function normalizeExerciseClause(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\bpush[\s-]?ups?\b/g, 'push up')
      .replace(/\bpull[\s-]?ups?\b/g, 'pull up')
      .replace(/\bchin[\s-]?ups?\b/g, 'chin up')
      .replace(/\bmuscle[\s-]?ups?\b/g, 'muscle up')
      .replace(/\bstep[\s-]?ups?\b/g, 'step up')
      .replace(/\bjump[\s-]?ropes?\b/g, 'jump rope')
      .replace(/\bsit[\s-]?ups?\b/g, 'sit up')
      .replace(/\bv[\s-]?ups?\b/g, 'v up');
  }

  function parseTimeSecFromClause(str) {
    var mMinSec = str.match(/(?:in|@|for)?\s*(\d{1,2}):(\d{2}(?:\.\d+)?)\b/);
    if (mMinSec) {
      return parseInt(mMinSec[1], 10) * 60 + parseFloat(mMinSec[2]);
    }
    var mHr = str.match(/(?:in|@|for)?\s*(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours)\b/i);
    if (mHr) {
      return Math.round(parseFloat(mHr[1]) * 3600);
    }
    var mMin = str.match(/(?:in|@|for)?\s*(\d+(?:\.\d+)?)\s*(?:min|mins|minute|minutes)\b/i);
    if (mMin) {
      return Math.round(parseFloat(mMin[1]) * 60);
    }
    var mSec = str.match(/(?:in|@|for)?\s*(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds)\b/i);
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

  function mapSessionWordToType(word) {
    var w = String(word || '').toLowerCase();
    if (/^(rest|skip|off|recovery)/.test(w)) return 'REST';
    if (/^(swim|swam|swimming|pool|freestyle|breaststroke|backstroke|butterfly)/.test(w)) return 'SWIM';
    if (/^(run|ran|running|jog|jogged|track|sprint|hike|hiking|bike|cycling|walk|walking|cardio)/.test(w)) return 'RUN';
    if (/^(gym|barbell|bench|squat|deadlift|rdl|cable|machine|smith|leg press|lat pulldown)/.test(w)) return 'GYM';
    if (/^(bars|calisthenics|pull|chin|muscle|dip|push|hanging|toes|l-sit)/.test(w)) return 'BARS';
    return null;
  }

  function detectExplicitSessionType(low) {
    // Prioritize target type in "swap/change X to Y" or "did Y instead"
    var toMatch = low.match(/\b(?:to|into)\s+(rest(?:\s+day)?|swim(?:ming)?|run(?:ning)?|gym|bars|calisthenics)\b/);
    if (toMatch) {
      var mappedTo = mapSessionWordToType(toMatch[1]);
      if (mappedTo) return mappedTo;
    }
    var insteadMatch = low.match(/\b(rest(?:\s+day)?|swim(?:ming)?|run(?:ning)?|gym|bars|calisthenics)\b[^,;]*\binstead\b/);
    if (insteadMatch) {
      var mappedInstead = mapSessionWordToType(insteadMatch[1]);
      if (mappedInstead) return mappedInstead;
    }

    if (/\b(rest|rest day|skip|off day|recovery day)\b/.test(low)) return 'REST';
    if (/\b(swim|swam|swimming|pool|freestyle|breaststroke|backstroke|butterfly)\b/.test(low)) return 'SWIM';
    if (/\b(run|ran|running|jog|jogged|track|800m|400m|5k|10k|sprint|sprints|hike|hiked|hiking|bike|biked|biking|cycle|cycled|cycling|walk|walked|walking|jump\s*rope|skipping)\b/.test(low)) return 'RUN';
    if (/\b(gym|barbell|bench press|bench|squat|squats|deadlift|deadlifts|rdl|rdls|cable|machine|smith|leg press|lat pulldown|ohp)\b/.test(low)) return 'GYM';
    if (/\b(bars|calisthenics|pull[- ]?ups?|chin[- ]?ups?|muscle[- ]?ups?|dips?|hanging leg|toes[- ]?to[- ]?bar|l[- ]?sit)\b/.test(low)) return 'BARS';
    return null;
  }

  function detectStandaloneActivity(low) {
    if (/\b(hike|hiked|hiking|trail hike)\b/.test(low)) {
      return { exercise: 'Hike', mode: 'cardio', pattern: 'cardio', sessionType: 'RUN', defaultDist: null, defaultUnit: 'km' };
    }
    if (/\b(bike|biked|biking|cycle|cycled|cycling|spin class|stationary bike)\b/.test(low)) {
      return { exercise: 'Cycling', mode: 'cardio', pattern: 'cardio', sessionType: 'RUN', defaultDist: null, defaultUnit: 'km' };
    }
    if (/\b(jump\s*rope|jumprope|skip\s*rope|rope\s*skipping|skipping)\b/.test(low)) {
      return { exercise: 'Jump Rope', mode: 'cardio', pattern: 'cardio', sessionType: 'RUN', defaultDist: null, defaultUnit: null };
    }
    if (/\b(walk|walked|walking)\b/.test(low) || (/\bsteps\b/.test(low) && !/\bstep[\s-]?ups?\b/.test(low))) {
      return { exercise: 'Walk', mode: 'cardio', pattern: 'cardio', sessionType: 'RUN', defaultDist: null, defaultUnit: 'km' };
    }
    if (/\bburpees?\b/.test(low)) {
      return { exercise: 'Burpees', mode: 'strength', pattern: 'cardio', sessionType: 'BARS', includeBw: true };
    }
    if (/\bplanks?\b/.test(low) && !/\b(side|copenhagen|hip\s*dips?)\b/.test(low)) {
      return { exercise: 'Plank', mode: 'strength', pattern: 'core', sessionType: 'BARS', includeBw: true };
    }
    if (/\blunges?\b/.test(low) && !/\b(reverse|deficit|walking)\b/.test(low)) {
      return { exercise: 'Lunges', mode: 'strength', pattern: 'legs', sessionType: 'BARS', includeBw: true };
    }
    return null;
  }

  function isPlainMovementWithoutPoolExact(normLow, userTokens) {
    // Plain push-ups (when user didn't specify one-arm, archer, pike, diamond, deficit, planche, weighted, low-bar)
    if (/\bpush up\b/.test(normLow)) {
      var hasPushMod = userTokens.some(function (t) {
        return ['one', 'arm', 'wide', 'deficit', 'slow', 'eccentric', 'pike', 'elevated', 'archer', 'diamond', 'pseudo', 'planche', 'weighted', 'low', 'incline', 'decline', 'bar'].indexOf(t) !== -1;
      });
      if (!hasPushMod) {
        return { exercise: 'Push-Ups', pattern: 'push', includeBw: true, sessionType: 'BARS' };
      }
    }
    // Plain dips (when user didn't specify weighted, belt, pack, korean, straight, chair, couch, bench, explosive)
    if (/\bdips?\b/.test(normLow) && !/\bhip\b/.test(normLow)) {
      var hasDipMod = userTokens.some(function (t) {
        return ['weighted', 'belt', 'pack', 'korean', 'straight', 'chair', 'couch', 'bench', 'explosive'].indexOf(t) !== -1;
      }) || /\+\s*\d/.test(normLow) || /\d+(?:\.\d+)?\s*kg\b/.test(normLow);
      if (!hasDipMod) {
        return { exercise: 'Dips', pattern: 'push', includeBw: true, sessionType: 'BARS' };
      }
    }
    return null;
  }

  function isBodyweightMove(normLow, matched) {
    if (matched && matched.includeBw) return true;
    return /\b(pull up|chin up|dip|push up|muscle up|plank|burpee|pistol|l sit|hanging leg|toes to bar|dragon flag|hollow)\b/.test(normLow);
  }

  function hasExplicitWeightedKeyword(low) {
    return /\b(weighted|pack|belt|vest|backpack)\b/.test(low) ||
      /\+\s*\d+(?:\.\d+)?\s*(?:kg)?\b/.test(low);
  }

  function matchExerciseFromPool(clause, exercisePool, hintedPattern) {
    var normLow = normalizeExerciseClause(clause);
    var tokens = tokenize(normLow).filter(function (t) {
      return !/^\d+(?:\.\d+)?(?:kg|lb|lbs|m|km|s|sec|min|x)?$/.test(t) &&
        !/^\d+[x×]\d+[a-z]*$/.test(t) &&
        ['set', 'sets', 'rep', 'reps', 'of', 'did', 'logged', 'today', 'yesterday', 'for', 'at', 'with', 'in', 'swam', 'ran', 'the', 'a', 'an', 'my', 'i'].indexOf(t) === -1;
    });

    // Keep numeric distance tokens (like 800m, 400m, 1000m, 50m, 5k, 10k) for swim/run matching
    var distMatches = normLow.match(/\b\d+(?:\.\d+)?\s*(?:m|km|k)\b/g) || [];
    var distTokens = distMatches.map(function (d) { return d.replace(/\s+/g, ''); });
    var sxrDist = normLow.match(/\b\d+\s*[x×]\s*(\d+)\b/);
    if (sxrDist && (hintedPattern === 'swim' || hintedPattern === 'run')) {
      distTokens.push(sxrDist[1] + 'm');
    }

    var extra = [];
    var userExplicitWeighted = hasExplicitWeightedKeyword(normLow);
    if (userExplicitWeighted) extra.push('weighted');

    if (/\bbench\b/.test(normLow) && !/\bdip\b|\bstep\b|\bdragon\b/.test(normLow)) {
      extra.push('barbell', 'bench', 'press');
    }
    if (/\bohp\b/.test(normLow)) {
      extra.push('standing', 'barbell', 'overhead', 'press');
    }
    if (/\brdl\b/.test(normLow) && !/\bsingle\b|\bdb\b|\bdumbbell\b/.test(normLow)) {
      extra.push('barbell', 'romanian', 'deadlift');
    }
    if (/\bsquat\b/.test(normLow) && !/\bbulgarian\b|\bsplit\b|\bpistol\b|\bcossack\b|\bgoblet\b|\bfront\b|\bjump\b|\bhack\b/.test(normLow)) {
      extra.push('barbell', 'back', 'squat');
    }
    if (/\bdeadlift\b/.test(normLow) && !/\bromanian\b|\brdl\b|\bsingle\b|\btrap\b/.test(normLow)) {
      extra.push('barbell', 'deadlift');
    }
    if (/\bpull up\b/.test(normLow) && !userExplicitWeighted && !/\bchest\b|\barcher\b|\btypewriter\b|\bexplosive\b/.test(normLow)) {
      extra.push('bodyweight');
    }
    if (/\bswim|swam|swimming\b/.test(normLow)) {
      var hasSpecificDist = distTokens.length > 0 && distTokens.indexOf('50m') === -1;
      if (!hasSpecificDist && !/\bbreast|back|fly|butter|im|kick|buoy|aerobic\b/.test(normLow)) {
        extra.push('50m', 'freestyle');
      }
      if (/\b1000m\b/.test(normLow)) {
        extra.push('1000m', 'aerobic', 'swim');
      }
    }
    if (/\bbreast\b/.test(normLow)) extra.push('breaststroke');
    if (/\bran|run|running|jog\b/.test(normLow) && /\b800\b/.test(normLow)) extra.push('800m', 'interval');
    if (/\bran|run|running|jog\b/.test(normLow) && !/\b800|400|200|100|1000|1500|10k|4k|6k|5k|3k|hill|fartlek\b/.test(normLow)) {
      extra.push('aerobic', 'run');
    }

    var userSet = {};
    tokens.concat(distTokens).forEach(function (t) { userSet[t] = true; });

    var best = null;
    var bestScore = 0;

    (Array.isArray(exercisePool) ? exercisePool : []).forEach(function (ex) {
      if (!ex || !ex.name) return;
      var exNorm = normalizeExerciseClause(ex.name);
      var exTokens = tokenize(exNorm);
      // Primary segment before "/" avoids penalizing alternate names like "Barbell Back Squat / Hack Squat"
      var primaryTokens = tokenize(exNorm.split('/')[0]);
      var score = 0;
      var directHits = 0;

      tokens.concat(distTokens).forEach(function (t) {
        if (exTokens.indexOf(t) !== -1) {
          score += 3.5;
          directHits++;
        }
      });

      extra.forEach(function (t) {
        if (exTokens.indexOf(t) !== -1) {
          score += 2.0;
        }
      });

      if (directHits === 0 && score < 4) return;

      if (hintedPattern && ex.pattern === hintedPattern) score += 2.0;

      // Penalize unrequested specialized variation modifiers in the candidate's primary name
      var modPenalty = 0;
      primaryTokens.forEach(function (et) {
        if (EXERCISE_VARIATION_MODIFIERS[et] && !userSet[et]) {
          if (et === 'weighted' && userExplicitWeighted) return;
          modPenalty += 1.4;
        }
      });
      score -= modPenalty;

      // Slight preference for shorter / cleaner canonical exercise names
      score += directHits / Math.max(1, exTokens.length);

      if (score > bestScore) {
        bestScore = score;
        best = ex;
      }
    });

    return bestScore >= 3.0 ? best : null;
  }

  function isPurePlanChangeClause(low) {
    var hasQuant = /\d+\s*[x×]\s*\d+/.test(low) ||
      /\d+\s*sets?\b/.test(low) ||
      /\d+\s*reps?\b/.test(low) ||
      /\d+(?:\.\d+)?\s*(?:kg|km|m|min|mins|sec|secs|s|steps)\b/.test(low) ||
      /\d{1,2}:\d{2}\b/.test(low);
    if (hasQuant) return false;

    if (/\b(rest day|taking rest|skip today|skip session|off day|recovery day|no workout)\b/.test(low)) {
      return true;
    }

    var hasDirectiveVerb = /\b(change|swap|switch|switched|move|moved|shift|set|make|instead|replace|did\s+(?:gym|bars|swim|swimming|run|running|rest)\s+instead|do\s+(?:gym|bars|swim|swimming|run|running|rest)\s+(?:today|tomorrow|instead))\b/.test(low);
    if (hasDirectiveVerb) {
      var hasSpecificMove = /\b(push[- ]?ups?|pull[- ]?ups?|chin[- ]?ups?|dips?|bench|squats?|deadlifts?|rdls?|curls?|rows?|plank|burpees?|lunges?|press|flyes?|raises?|hike|bike|walk|jump\s*rope)\b/.test(low);
      if (!hasSpecificMove) return true;
    }

    return false;
  }

  function extractDistanceMetersFromText(str) {
    var m = String(str || '').match(/\b(\d+(?:\.\d+)?)\s*(km|k|m)\b(?!\s*\/)/i);
    if (!m) return null;
    var val = parseFloat(m[1]);
    if (!isFinite(val) || val <= 0) return null;
    var rawUnit = m[2].toLowerCase();
    var unit = rawUnit === 'm' ? 'm' : 'km';
    return {
      value: val,
      unit: unit,
      meters: unit === 'km' ? val * 1000 : val
    };
  }

  function stripDistanceFromExerciseName(name) {
    return String(name || '')
      .replace(/\b\d+(?:\.\d+)?\s*(?:km|k|m)\b(?!\s*\/)/gi, '')
      .replace(/\s+/g, ' ')
      .replace(/^[\s\-–—:/]+|[\s\-–—:/]+$/g, '')
      .trim();
  }

  function isGenericRunClause(clause) {
    var cleaned = String(clause || '')
      .toLowerCase()
      .replace(/\d+\s*[x×]\s*\d+(?:\.\d+)?\s*(?:km|k|m|s|sec|secs|seconds|min|mins|minutes)?\b/gi, '')
      .replace(/\b\d+(?:\.\d+)?\s*(?:km|k|m)\b(?!\s*\/)/gi, '')
      .replace(/\b(?:in|@|for)?\s*\d{1,2}:\d{2}(?:\.\d+)?\b/gi, '')
      .replace(/\b(?:in|@|for)?\s*\d+(?:\.\d+)?\s*(?:hr|hrs|hour|hours|min|mins|minute|minutes|s|sec|secs|seconds)\b/gi, '')
      .replace(/\b(?:run|ran|running|jog|jogged|jogging|did|logged|today|yesterday|for|at|in|a|an|the|my|i)\b/gi, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    return !cleaned;
  }

  function parseExerciseTextLocally(text, exercisePool) {
    var raw = String(text || '').trim();
    if (!raw) return { source: 'local', sessionType: null, planChange: null, items: [] };

    var fullLow = raw.toLowerCase();
    var dayHint = detectDayHint(fullLow);
    var isPlanDirective = /\b(change|swap|move|switch|switched|shift|set|make|skip|rest day|instead|do .* today)\b/.test(fullLow);
    var explicitType = detectExplicitSessionType(fullLow);

    var clauses = raw
      .split(/\s*(?:,|;|\n|\band\b)\s*/i)
      .map(function (c) { return c.trim(); })
      .filter(Boolean);

    var items = [];
    var inferredTypes = [];

    clauses.forEach(function (clause) {
      var low = clause.toLowerCase();
      var normLow = normalizeExerciseClause(clause);
      var clauseType = detectExplicitSessionType(low);

      // Skip pure rest / plan-change directives from becoming fake exercise sets
      if (isPurePlanChangeClause(low)) {
        if (clauseType) inferredTypes.push(clauseType);
        return;
      }

      var standalone = detectStandaloneActivity(low);
      var isSwim = !standalone && /\b(swim|swam|swimming|freestyle|breaststroke|backstroke|butterfly|pool)\b/.test(low);
      var isRun = !standalone && /\b(run|ran|running|jog|jogged|sprint|800m|400m|5k|10k|km)\b/.test(low) && !isSwim;
      var hintedPattern = isSwim ? 'swim' : (isRun ? 'run' : null);

      var userTokens = tokenize(normLow);
      var plainFallback = !standalone ? isPlainMovementWithoutPoolExact(normLow, userTokens) : null;
      var matched = null;

      if (!standalone) {
        matched = matchExerciseFromPool(clause, exercisePool, hintedPattern);
        // If user asked for plain "push ups" or "dips" and the pool only had a specialized variation
        // (e.g. One-Arm Wide Push-Ups), use the plain movement instead.
        if (plainFallback && matched) {
          var mTokens = tokenize(normalizeExerciseClause(matched.name).split('/')[0]);
          var hasUnrequestedMod = mTokens.some(function (mt) {
            return EXERCISE_VARIATION_MODIFIERS[mt] && userTokens.indexOf(mt) === -1;
          });
          if (hasUnrequestedMod) {
            matched = null;
          }
        }
      }

      // Parse sets, reps, distance, and time
      var sets = 1;
      var reps = matched && matched.defaultReps ? matched.defaultReps : 8;
      var distance = matched && matched.defaultDist ? matched.defaultDist : (standalone && standalone.defaultDist ? standalone.defaultDist : null);
      var unit = matched && matched.defaultUnit ? matched.defaultUnit : (standalone && standalone.defaultUnit ? standalone.defaultUnit : (isSwim ? 'm' : 'km'));
      var userNamedDistance = false;
      var timeSec = null;
      var isTimedSet = false;

      var sxr = low.match(/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(km|m|s|sec|secs|seconds|min|mins|minutes)?\b/);
      var setsOf = !sxr ? low.match(/(\d+)\s*sets?\s*(?:of|x|×)\s*(\d+(?:\.\d+)?)\s*(km|m|s|sec|secs|seconds|min|mins|minutes|reps?)?\b/) : null;
      var pairMatch = sxr || setsOf;

      if (pairMatch) {
        sets = Math.max(1, Math.min(20, parseInt(pairMatch[1], 10)));
        var secondVal = parseFloat(pairMatch[2]);
        var secondUnit = (pairMatch[3] || '').toLowerCase();

        if (/^(?:s|sec|secs|seconds)$/.test(secondUnit)) {
          timeSec = secondVal;
          reps = 1;
          isTimedSet = true;
        } else if (/^(?:min|mins|minutes)$/.test(secondUnit)) {
          timeSec = Math.round(secondVal * 60);
          reps = 1;
          isTimedSet = true;
        } else if (isSwim || isRun || secondUnit === 'm' || secondUnit === 'km' || (matched && matched.isCardio) || (standalone && standalone.mode === 'cardio')) {
          distance = secondVal;
          unit = (secondUnit === 'm' || secondUnit === 'km') ? secondUnit : (secondVal >= 25 ? 'm' : 'km');
          userNamedDistance = true;
        } else {
          reps = Math.max(1, Math.round(secondVal));
        }
      } else {
        var stepsMatch = low.match(/(\d+(?:,\d+)*(?:\.\d+)?)\s*steps?\b/);
        if (stepsMatch && standalone && standalone.exercise === 'Walk') {
          distance = parseFloat(stepsMatch[1].replace(/,/g, ''));
          unit = 'steps';
          userNamedDistance = true;
        }
        var distOnly = low.match(/(\d+(?:\.\d+)?)\s*(km|m)\b/);
        var kOnly = low.match(/(\d+(?:\.\d+)?)\s*k\b/);
        if (distOnly && (isSwim || isRun || (matched && matched.isCardio) || (standalone && standalone.mode === 'cardio'))) {
          distance = parseFloat(distOnly[1]);
          unit = distOnly[2];
          userNamedDistance = true;
        } else if (kOnly && (isRun || (matched && matched.isCardio) || (standalone && standalone.mode === 'cardio'))) {
          distance = parseFloat(kOnly[1]);
          unit = 'km';
          userNamedDistance = true;
        }
        var setsOnly = low.match(/(\d+)\s*sets?\b/);
        if (setsOnly) sets = Math.max(1, Math.min(20, parseInt(setsOnly[1], 10)));
        var repsOnly = low.match(/(\d+)\s*reps?\b/);
        if (repsOnly) reps = Math.max(1, parseInt(repsOnly[1], 10));
      }

      if (timeSec == null) {
        timeSec = parseTimeSecFromClause(low);
        if (timeSec != null && standalone && standalone.exercise === 'Plank' && !pairMatch) {
          reps = 1;
          isTimedSet = true;
        }
      }

      // Parse load kg (supports +12.5kg, 62.5kg, 60 kg, @ 15kg)
      var loadKg = 0;
      var explicitPlusBw = false;
      var plusKgMatch = low.match(/\+\s*(\d+(?:\.\d+)?)\s*(?:kg)?\b/);
      var kgMatch = low.match(/(?:@\s*)?(\d+(?:\.\d+)?)\s*kg\b/);
      var bwMove = isBodyweightMove(normLow, matched);

      if (plusKgMatch) {
        loadKg = parseFloat(plusKgMatch[1]);
        explicitPlusBw = true;
      } else if (kgMatch) {
        loadKg = parseFloat(kgMatch[1]);
      } else if (matched && matched.defaultWeight != null && !/\bbw\b|\bbodyweight\b/.test(low)) {
        // Do NOT auto-fill default pack/added weight for bodyweight moves unless user said weighted
        if (!bwMove || /\b(weighted|pack|belt|vest)\b/.test(low)) {
          loadKg = Number(matched.defaultWeight) || 0;
        }
      }

      var isCardio = isSwim || isRun || !!(matched && matched.isCardio) || !!(standalone && standalone.mode === 'cardio');

      var exerciseName;
      if (standalone) {
        exerciseName = standalone.exercise;
      } else if (matched) {
        exerciseName = matched.name;
        if (userNamedDistance && distance != null && (unit === 'm' || unit === 'km')) {
          var userDistMeters = unit === 'km' ? distance * 1000 : distance;
          var nameDist = extractDistanceMetersFromText(matched.name);
          if (nameDist && Math.abs(nameDist.meters - userDistMeters) > 1e-6) {
            if (isRun && isGenericRunClause(clause)) {
              exerciseName = 'Aerobic Run';
            } else {
              var strippedName = stripDistanceFromExerciseName(matched.name);
              exerciseName = strippedName || (isSwim ? 'Swim' : (isRun ? 'Aerobic Run' : matched.name));
            }
          }
        }
      } else if (plainFallback) {
        exerciseName = plainFallback.exercise;
      } else {
        exerciseName = clause
          .replace(/\d+\s*[x×]\s*\d+(?:\.\d+)?\s*(?:km|m|s|sec|secs|seconds|min|mins)?/gi, '')
          .replace(/\d+\s*sets?\s*(?:of\s*\d+)?/gi, '')
          .replace(/\d+\s*reps?/gi, '')
          .replace(/\+?\s*\d+(?:\.\d+)?\s*kg/gi, '')
          .replace(/\b(?:in|@)\s*\d+:\d+(?:\.\d+)?/gi, '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!exerciseName || (isRun && /^(ran|run|running|jog|jogged)\b/i.test(exerciseName))) {
          exerciseName = isSwim ? '50m Freestyle Speed Repeats' : (isRun ? 'Aerobic Run' : (exerciseName || clause));
        }
      }

      var itemSessionType = null;
      if (standalone) {
        itemSessionType = standalone.sessionType;
      } else if (matched) {
        if (matched.env === 'POOL') itemSessionType = 'SWIM';
        else if (matched.env === 'RUN') itemSessionType = 'RUN';
        else if (matched.env === 'GYM') itemSessionType = 'GYM';
        else if (matched.env === 'BARS') itemSessionType = 'BARS';
        else if (matched.env === 'HOME') itemSessionType = 'BARS';
      } else if (plainFallback) {
        itemSessionType = plainFallback.sessionType;
      }
      if (!itemSessionType) itemSessionType = clauseType;
      if (itemSessionType) inferredTypes.push(itemSessionType);

      if (isCardio) {
        items.push({
          exercise: exerciseName,
          sets: sets,
          reps: 1,
          loadKg: 0,
          includeBw: false,
          mode: 'cardio',
          pattern: isSwim ? 'swim' : (standalone ? standalone.pattern : ((matched && matched.pattern) || 'run')),
          distance: distance != null ? distance : (isSwim ? 50 : (isRun ? 5 : null)),
          unit: distance != null ? unit : (isSwim ? 'm' : (isRun ? 'km' : null)),
          timeSec: timeSec,
          notes: clause,
          sessionType: itemSessionType || (isSwim ? 'SWIM' : 'RUN')
        });
      } else {
        items.push({
          exercise: exerciseName,
          sets: sets,
          reps: isTimedSet ? 1 : reps,
          loadKg: loadKg,
          includeBw: explicitPlusBw || !!(matched && matched.includeBw) || !!(standalone && standalone.includeBw) || !!(plainFallback && plainFallback.includeBw),
          mode: 'strength',
          pattern: standalone ? standalone.pattern : (plainFallback ? plainFallback.pattern : ((matched && matched.pattern) || 'pull')),
          distance: null,
          unit: null,
          timeSec: isTimedSet ? timeSec : null,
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
    parseExerciseTextLocally: parseExerciseTextLocally,
    normalizeCorrectionKey: normalizeCorrectionKey
  };
});