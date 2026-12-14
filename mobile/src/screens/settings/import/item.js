import t from 't'
import Goto from 'co/goto'

export default function ImportItem({ last, navigation }) {
	return (
		<Goto
			last={last}
			label={t.s('importBookmarks')}
			icon='download-2'
			color='asphalt'
			onPress={() => navigation.navigate('settings/import')}
		/>
	)
}
