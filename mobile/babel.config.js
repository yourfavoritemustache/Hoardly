const fs = require('fs')
const path = require('path')
const { parseEnv } = require('util')

// The same .env react-native-config gives Gradle; src/data reads these as process.env.*, like the web build.
// Defaults reach a local `supabase start` from the Android emulator (10.0.2.2 is the host). After changing .env: npm start -- --reset-cache
const envFile = path.join(__dirname, '.env')
const env = fs.existsSync(envFile) ? parseEnv(fs.readFileSync(envFile, 'utf8')) : {}

module.exports = {
	presets: ['module:@react-native/babel-preset'],
	env: {
		production: {
			plugins: ['lodash', 'transform-remove-console', '@babel/transform-react-constant-elements'],
		},
		// Jest runs import() only as require(); Metro bundles it itself
		test: {
			plugins: ['@babel/plugin-transform-dynamic-import'],
		},
	},
	plugins: [
		['babel-plugin-react-compiler', { target: '19' }],
		[
			'transform-define',
			{
				RAINDROP_ENVIRONMENT: 'react-native',
				'process.env.APP_TARGET': 'android',
				// The release PR keeps it in step with the APK's versionName
				'process.env.APP_VERSION': require('./package.json').version,
				'process.env.SUPABASE_URL': env.SUPABASE_URL || 'http://10.0.2.2:54321',
				'process.env.SUPABASE_PUBLISHABLE_KEY':
					env.SUPABASE_PUBLISHABLE_KEY ||
					'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0',
			},
		],
		[
			'module-resolver',
			{
				alias: {
					localforage: 'react-native',
					'redux-persist-webextension-storage': 'react-native',
					'recaptcha-v3': 'react-native',

					// src/data is the repo root's, shared with the web app and extension
					data: '../src/data',
					// root src/data/modules/supabase.js keeps its session in this "browser storage": MMKV here
					'~target/extension/browser': './src/modules/browser',

					assets: './src/assets',
					co: './src/co',
					config: './src/config',
					local: './src/local',
					modules: './src/modules',
					screens: './src/screens',

					t: './src/modules/translate',
				},
			},
		],
		'react-native-worklets/plugin', //reanimated 4+: plugin moved here, should be last
	],
}
