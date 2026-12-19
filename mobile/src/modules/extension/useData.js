import { useState, useEffect } from 'react'
import { NativeModules } from 'react-native'
import t from 't'
import toDrafts from './drafts'

//the share's drafts, an Error when there's nothing to save, null while loading
export default function useData() {
	const [drafts, setDrafts] = useState(null)

	useEffect(() => {
		NativeModules.ShareViewController.data()
			.then((intent) => setDrafts(toDrafts(intent) || new Error(t.s('nothingFound'))))
			.catch(setDrafts)
	}, [])

	return drafts
}
