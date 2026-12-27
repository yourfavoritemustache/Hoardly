import { useEffect } from 'react'
import { Linking } from 'react-native'
import { useLinkTo } from '@react-navigation/native'
import NavigationContainer from 'co/navigation/container'
import Stack from 'co/navigation/stack'
import { useSelector, useDispatch } from 'react-redux'
import { userStatus } from 'data/selectors/user'
import { refresh } from 'data/actions/user'

import { authScreens } from 'screens/auth'
import * as Space from 'screens/space'
import * as Browser from 'screens/browser'
import * as Bookmark from 'screens/bookmark'
import * as Bookmarks from 'screens/bookmarks'
import * as Collection from 'screens/collection'
import Create from 'screens/create'
import * as Group from 'screens/group'
import * as Tag from 'screens/tag'
import * as Settings from 'screens/settings'
import Report from 'screens/report'
import * as Shuffle from 'screens/shuffle'
import * as Review from 'screens/review'

//deep links
const linking = {
	prefixes: ['hoardly://'],
	config: {
		screens: {
			settings: 'settings',
			// A Reminder's notification opens its Bookmark (reminders/Reminders.kt)
			'bookmark/edit': { path: 'bookmark/:_id', parse: { _id: Number } },
		},
	},
}

function Routes({ logged }) {
	//runtime deep links
	const linkTo = useLinkTo()
	useEffect(() => {
		Linking.getInitialURL().then((url) => {
			if (url) linkTo(url.replace('hoardly:/', ''))
		})
	}, [linkTo])

	return (
		<Stack.Navigator>
			{logged ? (
				<Stack.Group>
					{/* Space */}
					<Stack.Screen name='space/home' component={Space.Home} options={Space.Home.options} />
					<Stack.Screen name='space/browse' component={Space.Browse} options={Space.Browse.options} />
					<Stack.Screen name='space/search' component={Space.Search} options={Space.Search.options} />

					{/* Browser */}
					<Stack.Screen name='browser/internal' component={Browser.Internal} options={Browser.Internal.options} />

					{/* Bookmark */}
					<Stack.Screen name='bookmark/edit' component={Bookmark.Edit} options={Bookmark.Edit.options} />
					<Stack.Screen name='bookmark/add' component={Bookmark.Add} options={Bookmark.Add.options} />
					<Stack.Screen name='bookmark/cover' component={Bookmark.Cover} options={Bookmark.Cover.options} />
					<Stack.Screen name='bookmark/path' component={Bookmark.Path} options={Bookmark.Path.options} />
					<Stack.Screen name='bookmark/reminder' component={Bookmark.Reminder} options={Bookmark.Reminder.options} />
					<Stack.Screen name='bookmark/tags' component={Bookmark.Tags} options={Bookmark.Tags.options} />

					{/* Bookmarks */}
					<Stack.Screen name='bookmarks/move' component={Bookmarks.Move} options={Bookmarks.Move.options} />
					<Stack.Screen name='bookmarks/tag' component={Bookmarks.Tag} options={Bookmarks.Tag.options} />
					<Stack.Screen name='bookmarks/more' component={Bookmarks.More} options={Bookmarks.More.options} />

					{/* Collection */}
					<Stack.Screen name='collection/edit' component={Collection.Edit} options={Collection.Edit.options} />
					<Stack.Screen name='collection/add' component={Collection.Add} options={Collection.Add.options} />
					<Stack.Screen name='collection/remove' component={Collection.Remove} options={Collection.Remove.options} />
					<Stack.Screen name='collection/cover' component={Collection.Cover} options={Collection.Cover.options} />
					<Stack.Screen name='collection/sort' component={Collection.Sort} options={Collection.Sort.options} />
					<Stack.Screen name='collection/view' component={Collection.View} options={Collection.View.options} />
					<Stack.Screen name='collection/path' component={Collection.Path} options={Collection.Path.options} />

					{/* Create */}
					<Stack.Screen name='create' component={Create} options={Create.options} />

					{/* Group */}
					<Stack.Screen name='group/add' component={Group.Add} options={Group.Add.options} />
					<Stack.Screen name='group/edit' component={Group.Edit} options={Group.Edit.options} />

					{/* Tag */}
					<Stack.Screen name='tag/edit' component={Tag.Edit} options={Tag.Edit.options} />

					{/* Report a problem */}
					<Stack.Screen name='report' component={Report} options={Report.options} />

					{/* Shuffle */}
					<Stack.Screen name='shuffle' component={Shuffle.Options} options={Shuffle.Options.options} />
					<Stack.Screen name='shuffle/play' component={Shuffle.Play} options={Shuffle.Play.options} />

					{/* Review */}
					<Stack.Screen name='review' component={Review.Options} options={Review.Options.options} />
					<Stack.Screen name='review/play' component={Review.Play} options={Review.Play.options} />

					{/* Settings */}
					<Stack.Screen name='settings' component={Settings.Menu} options={Settings.Menu.options} />
					<Stack.Screen name='settings/browser' component={Settings.Browser} options={Settings.Browser.options} />
					<Stack.Screen
						name='settings/appearance'
						component={Settings.Appearance}
						options={Settings.Appearance.options}
					/>
					<Stack.Screen name='settings/language' component={Settings.Language} options={Settings.Language.options} />
					<Stack.Screen
						name='settings/share_extension'
						component={Settings.ShareExtension}
						options={Settings.ShareExtension.options}
					/>
					<Stack.Screen name='settings/import' component={Settings.Import} options={Settings.Import.options} />
					<Stack.Screen name='settings/account' component={Settings.Account} options={Settings.Account.options} />
					<Stack.Screen name='settings/tokens' component={Settings.Tokens} options={Settings.Tokens.options} />
					<Stack.Screen name='settings/defaults' component={Settings.Defaults} options={Settings.Defaults.options} />
					<Stack.Screen
						name='settings/site_rules'
						component={Settings.SiteRules}
						options={Settings.SiteRules.options}
					/>
					<Stack.Screen name='settings/site_rule' component={Settings.SiteRule} options={Settings.SiteRule.options} />
				</Stack.Group>
			) : (
				<Stack.Group>{authScreens()}</Stack.Group>
			)}
		</Stack.Navigator>
	)
}

export default function App() {
	const dispatch = useDispatch()

	//auth
	const logged = useSelector((state) => userStatus(state).authorized == 'yes')
	useEffect(() => {
		dispatch(refresh())
	}, [dispatch])

	return (
		<NavigationContainer linking={linking}>
			<Routes logged={logged} />
		</NavigationContainer>
	)
}
