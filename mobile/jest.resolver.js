// React Native's resolver, plus Reanimated's: it picks the web files of Reanimated and Worklets, which run under Jest
const reactNative = require('@react-native/jest-preset/jest/resolver')
const reanimated = require('react-native-reanimated/jest/resolver')

module.exports = (request, options) =>
	reanimated(request, {
		...options,
		defaultResolver: (r, o) => reactNative(r, { ...o, defaultResolver: options.defaultResolver }),
	})
