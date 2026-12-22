(function (global, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  global.PhotoFood = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.4.2';
  var MODEL_ID = 'onnx-community/swin-finetuned-food101-ONNX';

  var classifierPromise = null;

  // Approximate per-serving nutrition fallback for all 101 Food-101 classes
  // Used only when a predicted dish does not match the user's local presets/meals/common foods
  var FOOD101_NUTRITION = {
    apple_pie: { protein: 3, calories: 300 },
    baby_back_ribs: { protein: 32, calories: 520 },
    baklava: { protein: 5, calories: 330 },
    beef_carpaccio: { protein: 22, calories: 240 },
    beef_tartare: { protein: 24, calories: 280 },
    beet_salad: { protein: 5, calories: 190 },
    beignets: { protein: 5, calories: 290 },
    bibimbap: { protein: 26, calories: 560 },
    bread_pudding: { protein: 7, calories: 320 },
    breakfast_burrito: { protein: 22, calories: 480 },
    bruschetta: { protein: 5, calories: 180 },
    caesar_salad: { protein: 12, calories: 320 },
    cannoli: { protein: 6, calories: 260 },
    caprese_salad: { protein: 14, calories: 250 },
    carrot_cake: { protein: 5, calories: 380 },
    ceviche: { protein: 24, calories: 190 },
    cheesecake: { protein: 7, calories: 400 },
    cheese_plate: { protein: 20, calories: 360 },
    chicken_curry: { protein: 30, calories: 480 },
    chicken_quesadilla: { protein: 26, calories: 520 },
    chicken_wings: { protein: 26, calories: 420 },
    chocolate_cake: { protein: 5, calories: 390 },
    chocolate_mousse: { protein: 5, calories: 280 },
    churros: { protein: 4, calories: 300 },
    clam_chowder: { protein: 12, calories: 290 },
    club_sandwich: { protein: 26, calories: 540 },
    crab_cakes: { protein: 20, calories: 310 },
    creme_brulee: { protein: 5, calories: 340 },
    croque_madame: { protein: 28, calories: 560 },
    cup_cakes: { protein: 3, calories: 260 },
    deviled_eggs: { protein: 12, calories: 210 },
    donuts: { protein: 4, calories: 270 },
    dumplings: { protein: 16, calories: 260 },
    edamame: { protein: 14, calories: 160 },
    eggs_benedict: { protein: 22, calories: 520 },
    escargots: { protein: 16, calories: 240 },
    falafel: { protein: 13, calories: 330 },
    filet_mignon: { protein: 38, calories: 420 },
    fish_and_chips: { protein: 30, calories: 840 },
    foie_gras: { protein: 11, calories: 460 },
    french_fries: { protein: 4, calories: 320 },
    french_onion_soup: { protein: 12, calories: 280 },
    french_toast: { protein: 12, calories: 360 },
    fried_calamari: { protein: 18, calories: 340 },
    fried_rice: { protein: 18, calories: 620 },
    frozen_yogurt: { protein: 5, calories: 180 },
    garlic_bread: { protein: 5, calories: 220 },
    gnocchi: { protein: 10, calories: 360 },
    greek_salad: { protein: 9, calories: 240 },
    grilled_cheese_sandwich: { protein: 16, calories: 400 },
    grilled_salmon: { protein: 36, calories: 390 },
    guacamole: { protein: 3, calories: 220 },
    gyoza: { protein: 16, calories: 260 },
    hamburger: { protein: 24, calories: 520 },
    hot_and_sour_soup: { protein: 10, calories: 160 },
    hot_dog: { protein: 12, calories: 310 },
    huevos_rancheros: { protein: 18, calories: 420 },
    hummus: { protein: 8, calories: 220 },
    ice_cream: { protein: 4, calories: 210 },
    lasagna: { protein: 24, calories: 480 },
    lobster_bisque: { protein: 14, calories: 310 },
    lobster_roll_sandwich: { protein: 24, calories: 440 },
    macaroni_and_cheese: { protein: 16, calories: 460 },
    macarons: { protein: 3, calories: 180 },
    miso_soup: { protein: 5, calories: 70 },
    mussels: { protein: 24, calories: 220 },
    nachos: { protein: 14, calories: 520 },
    omelette: { protein: 18, calories: 260 },
    onion_rings: { protein: 4, calories: 340 },
    oysters: { protein: 14, calories: 140 },
    pad_thai: { protein: 22, calories: 580 },
    paella: { protein: 28, calories: 540 },
    pancakes: { protein: 9, calories: 350 },
    panna_cotta: { protein: 4, calories: 260 },
    peking_duck: { protein: 28, calories: 460 },
    pho: { protein: 26, calories: 450 },
    pizza: { protein: 12, calories: 285 },
    pork_chop: { protein: 32, calories: 340 },
    poutine: { protein: 16, calories: 640 },
    prime_rib: { protein: 42, calories: 560 },
    pulled_pork_sandwich: { protein: 28, calories: 520 },
    ramen: { protein: 26, calories: 580 },
    ravioli: { protein: 14, calories: 380 },
    red_velvet_cake: { protein: 5, calories: 390 },
    risotto: { protein: 12, calories: 420 },
    samosa: { protein: 6, calories: 260 },
    sashimi: { protein: 26, calories: 210 },
    scallops: { protein: 24, calories: 180 },
    seaweed_salad: { protein: 3, calories: 110 },
    shrimp_and_grits: { protein: 26, calories: 480 },
    spaghetti_bolognese: { protein: 24, calories: 520 },
    spaghetti_carbonara: { protein: 22, calories: 560 },
    spring_rolls: { protein: 6, calories: 220 },
    steak: { protein: 40, calories: 450 },
    strawberry_shortcake: { protein: 4, calories: 320 },
    sushi: { protein: 24, calories: 320 },
    tacos: { protein: 18, calories: 380 },
    takoyaki: { protein: 10, calories: 280 },
    tiramisu: { protein: 6, calories: 360 },
    tuna_tartare: { protein: 26, calories: 220 },
    waffles: { protein: 8, calories: 340 }
  };

  function formatDishLabel(rawLabel) {
    var clean = String(rawLabel || '').trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    if (!clean) return 'Unknown Dish';
    return clean.replace(/\b\w/g, function (ch) { return ch.toUpperCase(); });
  }

  function normalizeFood101Key(rawLabel) {
    return String(rawLabel || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  }

  function mapPredictionToLocalFood(prediction, presets, userMeals, corrections) {
    var rawLabel = prediction && prediction.label ? String(prediction.label) : '';
    var confidence = prediction && isFinite(Number(prediction.score)) ? Number(prediction.score) : 0;
    var dishName = formatDishLabel(rawLabel);
    var key = normalizeFood101Key(rawLabel);

    var matched = null;
    if (typeof global !== 'undefined' && global.AiFallback && typeof global.AiFallback.parseFoodTextLocally === 'function') {
      var localRes = global.AiFallback.parseFoodTextLocally(dishName, presets || [], userMeals || [], corrections || null);
      if (localRes && Array.isArray(localRes.items) && localRes.items.length === 1) {
        var candidate = localRes.items[0];
        if (candidate && candidate.matchedFrom && candidate.matchedFrom !== 'unmatched') {
          matched = candidate;
        }
      }
    }

    var table = FOOD101_NUTRITION[key];
    if (matched && table) {
      var matchedName = String(matched.name || '').toLowerCase();
      var dishLower = dishName.toLowerCase();
      var sameDish = matchedName.indexOf(dishLower) !== -1 || dishLower.indexOf(matchedName) !== -1;
      if (!sameDish) matched = null;
    }
    if (matched) {
      return {
        rawLabel: rawLabel,
        dishName: dishName,
        confidence: confidence,
        name: matched.name,
        protein: Math.max(0, Math.round(Number(matched.protein) || 0)),
        calories: matched.calories != null && isFinite(Number(matched.calories)) ? Math.round(Number(matched.calories)) : null,
        matchedFrom: matched.matchedFrom,
        isEstimate: true
      };
    }

    var fallback = FOOD101_NUTRITION[key] || { protein: 12, calories: 300 };
    return {
      rawLabel: rawLabel,
      dishName: dishName,
      confidence: confidence,
      name: dishName,
      protein: fallback.protein,
      calories: fallback.calories,
      matchedFrom: 'photo_estimate',
      isEstimate: true
    };
  }

  async function loadClassifier(onStatus) {
    if (classifierPromise) return classifierPromise;
    classifierPromise = (async function () {
      if (typeof onStatus === 'function') onStatus('Loading Transformers.js...');
      var mod;
      try {
        mod = await import(TRANSFORMERS_CDN);
      } catch (e) {
        classifierPromise = null;
        throw new Error('Could not load Transformers.js from CDN.');
      }
      if (!mod || typeof mod.pipeline !== 'function') {
        classifierPromise = null;
        throw new Error('Transformers.js pipeline API unavailable.');
      }
      if (mod.env) {
        mod.env.allowLocalModels = false;
      }
      if (typeof onStatus === 'function') onStatus('Loading Food-101 vision model (q8)...');
      try {
        var pipe = await mod.pipeline('image-classification', MODEL_ID, {
          dtype: 'q8'
        });
        return pipe;
      } catch (e) {
        classifierPromise = null;
        throw new Error('Could not load Food-101 ONNX model.');
      }
    })();
    return classifierPromise;
  }

  async function classifyFoodPhoto(imageUrl, opts) {
    var options = opts || {};
    var classifier = await loadClassifier(options.onStatus);
    if (typeof options.onStatus === 'function') options.onStatus('Scanning photo locally...');
    var rawPredictions = await classifier(imageUrl, { top_k: 5 });
    var list = Array.isArray(rawPredictions) ? rawPredictions : [];
    return list.slice(0, 5).map(function (pred) {
      return mapPredictionToLocalFood(
        pred,
        options.presets || [],
        options.userMeals || [],
        options.corrections || null
      );
    });
  }

  return {
    MODEL_ID: MODEL_ID,
    TRANSFORMERS_CDN: TRANSFORMERS_CDN,
    FOOD101_NUTRITION: FOOD101_NUTRITION,
    formatDishLabel: formatDishLabel,
    mapPredictionToLocalFood: mapPredictionToLocalFood,
    classifyFoodPhoto: classifyFoodPhoto
  };
});