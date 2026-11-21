// Android-only launch: do not add the Google ads native SDK to iOS yet.
module.exports = {
  dependencies: {
    "react-native-google-mobile-ads": { platforms: { ios: null } },
  },
}
