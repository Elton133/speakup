const { withEntitlementsPlist } = require("expo/config-plugins");

/**
 * Free Apple ID ("Personal Team") builds can't be signed with Push
 * Notifications or Sign in with Apple. When IOS_FREE_TEAM=1, drop both so the
 * app can be installed on your own iPhone for testing. Normal and paid-account
 * builds are untouched and keep them.
 *
 * Must be listed FIRST in app.json "plugins": mods run in reverse order, so
 * the first plugin's change is applied last and isn't re-added by others.
 */
module.exports = function withFreeTeam(config) {
  if (process.env.IOS_FREE_TEAM !== "1") return config;
  return withEntitlementsPlist(config, (mod) => {
    delete mod.modResults["aps-environment"];
    delete mod.modResults["com.apple.developer.applesignin"];
    return mod;
  });
};
