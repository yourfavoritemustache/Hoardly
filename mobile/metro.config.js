const path = require('path')
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config')

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
	// The app uses the repo root's src/data (shared with the web app)
	watchFolders: [path.resolve(__dirname, '../src')],
	resolver: {
		// Packages always come from mobile/node_modules, never the web app's (React 17, redux 4, ...)
		nodeModulesPaths: [path.resolve(__dirname, 'node_modules')],
		disableHierarchicalLookup: true,
	},
}

module.exports = mergeConfig(getDefaultConfig(__dirname), config)
