import { Wrap } from './style'
import WebView from './webview'
import Footer from './footer'

function OpenInternal({ route: { params }, navigation }) {
	return (
		<Wrap>
			<WebView {...params} navigation={navigation} />
			<Footer {...params} navigation={navigation} />
		</Wrap>
	)
}

OpenInternal.options = {
	headerShown: false,
}

export default OpenInternal
