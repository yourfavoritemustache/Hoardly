import { useEffect, useState } from 'react'
import { Alert } from 'react-native'
import t from 't'
import { downloadedCount, removeDownloads } from 'modules/offline'
import { usePending } from 'modules/offline/queue'

import Goto from 'co/goto'

// How many Bookmarks are downloaded for offline use; a tap removes them all, after confirming
export default function OfflineItem({ navigation, last }) {
	const [count, setCount] = useState(downloadedCount)
	const pending = usePending()

	useEffect(() => navigation.addListener('focus', () => setCount(downloadedCount())), [navigation])

	const onPress = () =>
		Alert.alert(t.s('offlineRemoveAll'), '', [
			{
				text: t.s('remove'),
				style: 'destructive',
				onPress: () => {
					removeDownloads()
					setCount(downloadedCount())
				},
			},
			{ text: t.s('cancel'), style: 'cancel' },
		])

	return (
		<>
			<Goto
				last={last && !pending}
				icon='download-cloud-2'
				color='asphalt'
				label={t.s('offlineBookmarks')}
				subLabel={t.format('bookmarksCount', count)}
				action={count ? 'delete-bin' : ''}
				onPress={count ? onPress : undefined}
			/>
			{/* Changes made offline, sent once back online */}
			{pending ? (
				<Goto
					last={last}
					icon='upload-cloud-2'
					color='asphalt'
					label={t.s('offlineChanges')}
					subLabel={pending == 1 ? t.s('offlineChangesCountOne') : t.format('offlineChangesCount', pending)}
					action=''
				/>
			) : null}
		</>
	)
}
