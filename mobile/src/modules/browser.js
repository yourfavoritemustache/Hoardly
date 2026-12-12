import { createMMKV } from 'react-native-mmkv'

// Stands in for the extension's browser.storage.local, so the root Supabase client keeps its session across restarts
const mmkv = createMMKV({ id: 'supabase' })

export default {
	storage: {
		local: {
			get: async (key) => ({ [key]: mmkv.getString(key) }),
			set: async (items) => Object.entries(items).forEach(([key, value]) => mmkv.set(key, value)),
			remove: async (key) => mmkv.remove(key),
		},
	},
}
