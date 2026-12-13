(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.SyncDecision = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function isTrackerState(obj) {
    return !!(
      obj &&
      typeof obj === 'object' &&
      !Array.isArray(obj) &&
      obj.nutrition &&
      typeof obj.nutrition === 'object' &&
      Array.isArray(obj.workouts) &&
      Array.isArray(obj.benchmarks)
    );
  }

  function decideSync(localState, cloudRow) {
    var cloudState = cloudRow && cloudRow.state;
    if (!cloudRow || !isTrackerState(cloudState)) {
      return {
        action: 'upload',
        reason: 'empty-cloud',
        message: 'Cloud row was empty. Uploaded this device.'
      };
    }
    var localStamp = localState && localState.updatedAt;
    var localMs = localStamp ? Date.parse(localStamp) : NaN;
    var cloudMs = Date.parse((cloudRow && cloudRow.updated_at) || '');
    if (!isFinite(localMs) || !isFinite(cloudMs)) {
      return {
        action: 'choose',
        reason: !isFinite(localMs) ? 'no-local-time' : 'no-cloud-time',
        message: 'Both this device and the cloud have tracker data, and one side has no updated time. Nothing was overwritten. Choose which copy to keep.'
      };
    }
    if (cloudMs > localMs) {
      return {
        action: 'download',
        reason: 'cloud-newer',
        message: 'Cloud copy is newer. Loaded cloud state.'
      };
    }
    if (localMs > cloudMs) {
      return {
        action: 'upload',
        reason: 'local-newer',
        message: 'This device is newer. Uploaded local state.'
      };
    }
    return {
      action: 'insync',
      reason: 'same-time',
      message: 'Cloud and this device have the same updated time.'
    };
  }

  return {
    isTrackerState: isTrackerState,
    decideSync: decideSync
  };
});
