import WebView from 'screens/browser/internal/webview'

// Pages a WebView shows, not files nor links to documents, which it would download
export const hasPage = ({ link, type, fileType }) => !fileType && type != 'document' && /^https?:/i.test(link)

// Links to other apps (intent:, market:) are not followed: a page would leave Hoardly on its own
const originWhitelist = ['*']
const onShouldStartLoadWithRequest = ({ url }) => /^(https?|about|data|blob):/i.test(url)

// A Bookmark's page inside its card
export default function ReviewPage({ item, reader, navigation, onError }) {
	return (
		<WebView
			bookmark={item}
			reader={reader}
			navigation={navigation}
			headerBackLeaves
			// When on, the WebView claims every touch and the card's swipe is cancelled
			nestedScrollEnabled={false}
			originWhitelist={originWhitelist}
			onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
			onError={onError}
			mediaPlaybackRequiresUserAction
		/>
	)
}
