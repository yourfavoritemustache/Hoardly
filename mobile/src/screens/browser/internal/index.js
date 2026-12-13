import { useState } from 'react'
import { Wrap } from './style'
import WebView from './webview'
import Footer from './footer'

function OpenInternal({ route: { params }, navigation }) {
	// Articles and books open in reader view
	const [reader, setReader] = useState(['article', 'book'].includes(params.bookmark.type))

	return (
		<Wrap>
			<WebView {...params} reader={reader} navigation={navigation} />
			<Footer {...params} reader={reader} onReader={() => setReader(!reader)} navigation={navigation} />
		</Wrap>
	)
}

OpenInternal.options = {
	headerShown: false,
}

export default OpenInternal
