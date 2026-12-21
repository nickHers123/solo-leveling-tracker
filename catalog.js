(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.TrackerCatalog = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function clone(value) {
    return JSON.parse(JSON.stringify(value == null ? null : value));
  }

  function asArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function asObject(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }

  function normalizeCatalogState(state) {
    var next = state && typeof state === 'object' ? state : {};
    if (!Array.isArray(next.customFuelPresets)) next.customFuelPresets = [];
    if (!Array.isArray(next.customExercises)) next.customExercises = [];
    if (!Array.isArray(next.hiddenFuelPresetKeys)) next.hiddenFuelPresetKeys = [];
    if (!Array.isArray(next.hiddenExerciseIds)) next.hiddenExerciseIds = [];
    if (!next.fuelPresetOverrides || typeof next.fuelPresetOverrides !== 'object' || Array.isArray(next.fuelPresetOverrides)) {
      next.fuelPresetOverrides = {};
    }
    if (!next.exerciseOverrides || typeof next.exerciseOverrides !== 'object' || Array.isArray(next.exerciseOverrides)) {
      next.exerciseOverrides = {};
    }
    return next;
  }

  function resolveFuelPresets(builtins, state) {
    var src = normalizeCatalogState(state || {});
    var hidden = {};
    asArray(src.hiddenFuelPresetKeys).forEach(function (key) { hidden[key] = true; });
    var overrides = asObject(src.fuelPresetOverrides);
    var out = [];
    asArray(builtins).forEach(function (preset) {
      var key = preset && preset.name;
      if (!key || hidden[key]) return;
      var ov = asObject(overrides[key]);
      out.push({
        id: 'fuel_builtin_' + key,
        builtin: true,
        custom: false,
        builtinKey: key,
        name: ov.name || preset.name,
        protein: ov.protein != null ? ov.protein : preset.protein,
        calories: ov.calories != null ? ov.calories : (preset.calories != null ? preset.calories : null),
        notes: ov.notes != null ? ov.notes : (preset.notes || ''),
        isSurplus: ov.isSurplus != null ? !!ov.isSurplus : !!preset.isSurplus
      });
    });
    asArray(src.customFuelPresets).forEach(function (preset) {
      if (!preset || !preset.id) return;
      out.push({
        id: preset.id,
        builtin: false,
        custom: true,
        builtinKey: '',
        name: preset.name,
        protein: preset.protein,
        calories: preset.calories != null ? preset.calories : null,
        notes: preset.notes || '',
        isSurplus: !!preset.isSurplus
      });
    });
    return out;
  }

  function resolveExercises(builtins, state) {
    var src = normalizeCatalogState(state || {});
    var hidden = {};
    asArray(src.hiddenExerciseIds).forEach(function (id) { hidden[id] = true; });
    var overrides = asObject(src.exerciseOverrides);
    var out = [];
    asArray(builtins).forEach(function (ex) {
      if (!ex || !ex.id || hidden[ex.id]) return;
      var ov = asObject(overrides[ex.id]);
      var merged = {};
      Object.keys(ex).forEach(function (k) { merged[k] = clone(ex[k]); });
      Object.keys(ov).forEach(function (k) { merged[k] = clone(ov[k]); });
      merged.id = ex.id;
      merged.builtin = true;
      merged.custom = false;
      out.push(merged);
    });
    asArray(src.customExercises).forEach(function (ex) {
      if (!ex || !ex.id) return;
      var copy = clone(ex);
      copy.builtin = false;
      copy.custom = true;
      out.push(copy);
    });
    return out;
  }

  function listHiddenBuiltins(fuelBuiltins, exerciseBuiltins, state) {
    var src = normalizeCatalogState(state || {});
    var hiddenFuel = {};
    asArray(src.hiddenFuelPresetKeys).forEach(function (key) { hiddenFuel[key] = true; });
    var hiddenEx = {};
    asArray(src.hiddenExerciseIds).forEach(function (id) { hiddenEx[id] = true; });
    var overridesFuel = asObject(src.fuelPresetOverrides);
    var overridesEx = asObject(src.exerciseOverrides);
    return {
      foods: asArray(fuelBuiltins).filter(function (p) { return p && hiddenFuel[p.name]; }).map(function (p) {
        var ov = asObject(overridesFuel[p.name]);
        return { key: p.name, name: ov.name || p.name };
      }),
      exercises: asArray(exerciseBuiltins).filter(function (ex) { return ex && hiddenEx[ex.id]; }).map(function (ex) {
        var ov = asObject(overridesEx[ex.id]);
        return { id: ex.id, name: ov.name || ex.name, env: ex.env };
      })
    };
  }

  function saveCustomFuelPreset(state, preset) {
    var src = normalizeCatalogState(state);
    var list = src.customFuelPresets;
    var idx = list.findIndex(function (p) { return p.id === preset.id; });
    if (idx === -1) list.push(clone(preset));
    else list[idx] = Object.assign({}, list[idx], clone(preset));
    return src;
  }

  function deleteCustomFuelPreset(state, id) {
    var src = normalizeCatalogState(state);
    src.customFuelPresets = src.customFuelPresets.filter(function (p) { return p.id !== id; });
    return src;
  }

  function saveCustomExercise(state, exercise) {
    var src = normalizeCatalogState(state);
    var list = src.customExercises;
    var idx = list.findIndex(function (ex) { return ex.id === exercise.id; });
    if (idx === -1) list.push(clone(exercise));
    else list[idx] = Object.assign({}, list[idx], clone(exercise));
    return src;
  }

  function deleteCustomExercise(state, id) {
    var src = normalizeCatalogState(state);
    src.customExercises = src.customExercises.filter(function (ex) { return ex.id !== id; });
    return src;
  }

  function saveBuiltinFuelOverride(state, builtinKey, patch) {
    var src = normalizeCatalogState(state);
    src.fuelPresetOverrides[builtinKey] = Object.assign({}, asObject(src.fuelPresetOverrides[builtinKey]), clone(patch || {}));
    return src;
  }

  function saveBuiltinExerciseOverride(state, id, patch) {
    var src = normalizeCatalogState(state);
    src.exerciseOverrides[id] = Object.assign({}, asObject(src.exerciseOverrides[id]), clone(patch || {}));
    return src;
  }

  function hideBuiltinFuel(state, builtinKey) {
    var src = normalizeCatalogState(state);
    if (src.hiddenFuelPresetKeys.indexOf(builtinKey) === -1) src.hiddenFuelPresetKeys.push(builtinKey);
    return src;
  }

  function restoreBuiltinFuel(state, builtinKey) {
    var src = normalizeCatalogState(state);
    src.hiddenFuelPresetKeys = src.hiddenFuelPresetKeys.filter(function (key) { return key !== builtinKey; });
    return src;
  }

  function hideBuiltinExercise(state, id) {
    var src = normalizeCatalogState(state);
    if (src.hiddenExerciseIds.indexOf(id) === -1) src.hiddenExerciseIds.push(id);
    return src;
  }

  function restoreBuiltinExercise(state, id) {
    var src = normalizeCatalogState(state);
    src.hiddenExerciseIds = src.hiddenExerciseIds.filter(function (item) { return item !== id; });
    return src;
  }

  return {
    normalizeCatalogState: normalizeCatalogState,
    resolveFuelPresets: resolveFuelPresets,
    resolveExercises: resolveExercises,
    listHiddenBuiltins: listHiddenBuiltins,
    saveCustomFuelPreset: saveCustomFuelPreset,
    deleteCustomFuelPreset: deleteCustomFuelPreset,
    saveCustomExercise: saveCustomExercise,
    deleteCustomExercise: deleteCustomExercise,
    saveBuiltinFuelOverride: saveBuiltinFuelOverride,
    saveBuiltinExerciseOverride: saveBuiltinExerciseOverride,
    hideBuiltinFuel: hideBuiltinFuel,
    restoreBuiltinFuel: restoreBuiltinFuel,
    hideBuiltinExercise: hideBuiltinExercise,
    restoreBuiltinExercise: restoreBuiltinExercise
  };
});
