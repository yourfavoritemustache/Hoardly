import t from 't'
import Header from 'co/navigation/header'
import Fab from '../fab'
import Collections from 'co/collections/items'
import FiltersTags from './filters_tags'

function HomeScreen({ navigation }) {
	const onItemPress = async (item) => {
		navigation.navigate('space/browse', { spaceId: item._id })
	}

	return (
		<>
			<FiltersTags navigation={navigation}>
				{(customRows, customRowRenderer, customRowKeyExtractor) => (
					<Collections
						SearchComponent={<></>}
						searchOffset={false}
						showEmptyState={true}
						showOffline={true}
						expandEmpty={true}

						onItemPress={onItemPress}

						customRows={customRows}
						customRowRenderer={customRowRenderer}
						customRowKeyExtractor={customRowKeyExtractor}
					/>
				)}
			</FiltersTags>

			<Fab navigation={navigation} />
		</>
	)
}

HomeScreen.options = ({ navigation }) => ({
	title: 'Hoardly',
	headerTitleAlign: 'left',
	headerStyle: {
		elevation: 0,
		shadowOpacity: 0,
	},
	headerRight: () => (
		<>
			<Header.Button icon='stack' accessibilityLabel={t.s('review')} onPress={() => navigation.navigate('review')} />

			<Header.Button
				icon='shuffle'
				accessibilityLabel={t.s('shuffle')}
				onPress={() => navigation.navigate('shuffle')}
			/>

			<Header.Button
				icon='search'
				// "Search"
				accessibilityLabel={t.s('defaultCollection-0')}
				onPress={() => navigation.navigate('space/search', { spaceId: 0 })}
			/>

			<Header.Button
				icon='settings-2'
				accessibilityLabel={t.s('settings')}
				onPress={() => navigation.navigate('settings')}
			/>
		</>
	),
})

export default HomeScreen
