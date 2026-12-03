const { withAndroidManifest } = require("expo/config-plugins")

// Internet access does not require Wi-Fi, and portrait is a UI preference,
// not a device installation requirement.
const optionalFeatures = [
  "android.hardware.screen.portrait",
  "android.hardware.wifi",
]

module.exports = function withOptionalAndroidFeatures(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools"
    const features = manifest["uses-feature"] ?? []

    for (const name of optionalFeatures) {
      let feature = features.find((entry) => entry.$["android:name"] === name)
      if (!feature) {
        feature = { $: { "android:name": name } }
        features.push(feature)
      }

      feature.$["android:required"] = "false"
      // A library manifest may require the feature. The app declaration wins.
      const replacements = new Set(
        (feature.$["tools:replace"] ?? "").split(",").map((value) => value.trim()).filter(Boolean),
      )
      replacements.add("android:required")
      feature.$["tools:replace"] = [...replacements].join(",")
    }

    manifest["uses-feature"] = features
    return config
  })
}
