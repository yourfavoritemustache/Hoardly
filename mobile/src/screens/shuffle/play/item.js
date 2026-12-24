import t from 't'
import system from 'screens/browser/system'
import WebView from 'screens/browser/internal/webview'
import { Toolbar } from 'screens/browser/internal/style'
import Cover from 'co/bookmarks/item/view/cover'
import Button from 'co/button'
import { EmptyView, EmptyTitle } from 'co/style/empty'
import { ItemTitle, ItemSubinfo } from 'co/style/item'
import { opensInReader } from 'screens/browser/internal/reader'
import swipeScript, { swipeOf } from './swipe'
import { Content, Info, Over } from './style'

// Pages a WebView shows. Files, and links to documents, which it would download, stay a card.
const hasPage = ({ link, type, fileType }) => !fileType && type != 'document' && /^https?:/i.test(link)

// Links to other apps (intent:, market:) are not followed: a page would leave Hoardly on its own
const originWhitelist = ['*']
const onShouldStartLoadWithRequest = ({ url }) => /^(https?|about|data|blob):/i.test(url)

const renderError = () => (
	<Over opaque>
		<EmptyView>
			<EmptyTitle>{t.s('server')}</EmptyTitle>
		</EmptyView>
	</Over>
)

// renderError tells it; no dialog
const onError = () => {}

// A Bookmark's page over its card (cover and title), which shows until the page draws. Below, its title and buttons:
// dragging there also moves the list, for pages that keep every touch to themselves.
export default function ShuffleItem({ item, active, navigation, onBack, onNext, onPrev }) {
	const onMessage = ({ nativeEvent }) => {
		const swipe = swipeOf(nativeEvent.data)
		if (swipe == 'next') onNext()
		else if (swipe == 'prev') onPrev()
	}

	return (
		<>
			<Content>
				<EmptyView>
					{item.cover ? <Cover src={item.cover} width={240} height={180} /> : null}
					<EmptyTitle numberOfLines={4}>{item.title}</EmptyTitle>
				</EmptyView>

				{active && hasPage(item) ? (
					<Over>
						<WebView
							bookmark={item}
							reader={opensInReader(item)}
							navigation={navigation}
							injectedJavaScriptBeforeContentLoaded={swipeScript}
							onMessage={onMessage}
							originWhitelist={originWhitelist}
							onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
							onError={onError}
							renderError={renderError}
							mediaPlaybackRequiresUserAction
						/>
					</Over>
				) : null}
			</Content>

			<Info>
				<ItemTitle numberOfLines={1}>{item.title}</ItemTitle>
				<ItemSubinfo numberOfLines={1}>{item.domain}</ItemSubinfo>
			</Info>
			<Toolbar>
				<Button icon='arrow-left' color='text.secondary' accessibilityLabel={t.s('back')} onPress={onBack} />
				<Button
					icon='edit'
					accessibilityLabel={t.s('edit')}
					onPress={() => navigation.navigate('bookmark/edit', { _id: item._id })}
				/>
				<Button icon='chrome' accessibilityLabel={t.s('openInBrowser')} onPress={() => system({ bookmark: item })} />
				<Button icon='arrow-down-s' accessibilityLabel={t.s('next')} onPress={onNext} />
			</Toolbar>
		</>
	)
}
