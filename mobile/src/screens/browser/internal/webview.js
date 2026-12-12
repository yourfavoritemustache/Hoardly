import { useRef, useState, useEffect } from 'react'
import { useAnimatedStyle } from 'react-native-reanimated'

import { useTheme } from 'styled-components/native'
import { WebView } from 'react-native-webview'
import readerScript from './reader'
import { HorizontalPreloader } from './style'
import useError from './useError'

const transparentStyle = { backgroundColor: 'transparent' }

export default function OpenInternalWebView({ bookmark: { link }, reader, navigation }) {
	const ref = useRef(null)
	const { dark } = useTheme()

	// Reader view rewrites the loaded page; leaving it loads the page again
	const onLoadEnd = () => reader && ref.current?.injectJavaScript(readerScript(dark))
	const mounted = useRef(false)
	useEffect(() => {
		// The first load runs onLoadEnd
		if (!mounted.current) {
			mounted.current = true
			return
		}
		if (reader) ref.current?.injectJavaScript(readerScript(dark))
		else ref.current?.reload()
	}, [reader, dark])

	//back gesture
	const [canGoBack, setCanGoBack] = useState(false)
	useEffect(
		() =>
			navigation.addListener('beforeRemove', (e) => {
				if (!canGoBack) return
				e.preventDefault()
				ref.current?.goBack()
			}),
		[navigation, canGoBack],
	)

	//progress
	const [progress, setProgress] = useState(0)
	const onLoadProgress = ({ nativeEvent }) => {
		setCanGoBack(nativeEvent.canGoBack)
		setProgress(nativeEvent.progress)
	}
	const onError = useError(ref, navigation)
	const progressStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: progress }] }))
	const webViewStyle = progress == 1 ? undefined : transparentStyle

	return (
		<WebView
			ref={ref}

			//source
			source={{ uri: link }}
			setSupportMultipleWindows={false}

			//loading
			onLoadProgress={onLoadProgress}
			onLoadEnd={onLoadEnd}
			onError={onError}
			startInLoadingState={true}
			renderLoading={() => <HorizontalPreloader style={progressStyle} />}
			style={webViewStyle}

			//gestures
			allowsBackForwardNavigationGestures
			pullToRefreshEnabled={true}

			//maybe fix select text issue on some devices?
			nestedScrollEnabled={true}
			overScrollMode='never'

			//media
			autoManageStatusBarEnabled
			allowsFullscreenVideo
			allowsInlineMediaPlayback
			mediaPlaybackRequiresUserAction={false}
		/>
	)
}
