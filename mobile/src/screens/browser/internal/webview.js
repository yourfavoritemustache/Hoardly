import { useRef, useState, useEffect } from 'react'
import { useAnimatedStyle } from 'react-native-reanimated'

import { useTheme } from 'styled-components/native'
import { WebView } from 'react-native-webview'
import readerScript from './reader'
import { HorizontalPreloader } from './style'
import useError from './useError'

const transparentStyle = { backgroundColor: 'transparent' }

// Going back first goes through the page's own history. With `headerBackLeaves` only the back gesture does: the header's
// arrow, a POP, always leaves the screen.
export default function OpenInternalWebView({
	bookmark: { link },
	reader,
	navigation,
	headerBackLeaves = false,
	...etc
}) {
	const ref = useRef(null)
	const { dark } = useTheme()

	// Reader view rewrites the loaded page; leaving it loads the page again
	const applyReader = () => ref.current?.injectJavaScript(readerScript(dark))
	const onLoadEnd = () => reader && applyReader()
	const mounted = useRef(false)
	useEffect(() => {
		// The first load runs onLoadEnd
		if (!mounted.current) {
			mounted.current = true
			return
		}
		if (reader) applyReader()
		else ref.current?.reload()
		// Only a toggle, not a theme change, rewrites or reloads the page
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [reader])

	//back gesture
	const [canGoBack, setCanGoBack] = useState(false)
	useEffect(
		() =>
			navigation.addListener('beforeRemove', (e) => {
				if (!canGoBack || (headerBackLeaves && e.data.action.type == 'POP')) return
				e.preventDefault()
				ref.current?.goBack()
			}),
		[navigation, canGoBack, headerBackLeaves],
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

			{...etc}
		/>
	)
}
