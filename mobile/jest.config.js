const path = require('path')

module.exports = {
	preset: '@react-native/jest-preset',
	roots: ['<rootDir>/src'],
	// The root src/data is outside this folder: its packages must still come from mobile/node_modules, as in metro.config.js
	moduleNameMapper: {
		'^(lodash-es|lodash|redux|redux-saga|reselect|seamless-immutable|redux-persist|@supabase/supabase-js|react-native-mmkv)(/.*)?$':
			path.join(__dirname, 'node_modules/$1$2'),
	},
	// Any other package the root src/data needs (@babel/runtime): from here too, CI installs no root node_modules
	moduleDirectories: ['node_modules', path.join(__dirname, 'node_modules')],
	transformIgnorePatterns: [
		'node_modules/(?!((jest-)?react-native[^/]*|@react-native[^/]*|@react-navigation|lodash-es|humanize-string|decamelize|styled-components|react-redux|redux[^/]*|@redux-saga|reselect|@supabase)/)',
	],
	resolver: '<rootDir>/jest.resolver.js',
	setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
}
