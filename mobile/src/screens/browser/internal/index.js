import { useState } from 'react'
import { Wrap } from './style'
import WebView from './webview'
import Footer from './footer'
import { opensInReader } from './reader'

function OpenInternal({ route: { params }, navigation }) {
	const [reader, setReader] = useState(opensInReader(params.bookmark))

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
