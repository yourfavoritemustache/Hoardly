import { useState } from 'react'
import { useWindowDimensions } from 'react-native'
import {
	useSharedValue,
	useAnimatedStyle,
	interpolate,
	Extrapolation,
	withSpring,
	withTiming,
} from 'react-native-reanimated'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { scheduleOnRN } from 'react-native-worklets'
import t from 't'

import Cover from 'co/bookmarks/item/view/cover'
import CardInfo from './info'
import Page, { hasPage } from './page'
import { CardView, Stamp, StampText } from './style'

// A swipe decides past this share of the screen's width, or when quick enough (points per second)
const decidingShare = 0.3
const flickVelocity = 800
// Over a page only a swipe that starts this close to the card's top or bottom moves the card, about 1.5 cm (160 to an inch);
// the rest is the page's, for its carousels
const edge = 95
const edges = [
	{ top: 0, height: edge },
	{ bottom: 0, height: edge },
]

// One Bookmark's card, with its page loaded inside. Only the top one loads it, so nothing plays out of sight. A Bookmark
// with no page to show (a file), or whose page fails to load, shows its cover and details; a tap there opens it.
// The top card follows the finger sideways, over a page only from its top or bottom edge; let go far or fast enough it flies out and tells `onDecide` whether to keep
// it (right) or not (left), else it springs back.
export default function ReviewCard({ item, top = false, navigation, onDecide, onOpen }) {
	const [failed, setFailed] = useState(false)
	const showsPage = hasPage(item) && !failed

	const { width, height } = useWindowDimensions()
	const x = useSharedValue(0)
	const far = width * decidingShare

	// `hitSlop`: the part of the card it can start from, all of it if undefined
	const pan = (hitSlop, index) =>
		Gesture.Pan()
			.withTestId(`review-card${top ? '' : '-next'}-${index}`)
			.enabled(top)
			.hitSlop(hitSlop)
			.activeOffsetX([-10, 10])
			// Up and down scrolls the page
			.failOffsetY([-10, 10])
			.onUpdate((e) => {
				x.set(e.translationX)
			})
			.onEnd((e, success) => {
				const { translationX, velocityX } = e
				// A quick flick back the other way cancels
				const flicked = Math.abs(velocityX) > flickVelocity
				const right = flicked ? velocityX > 0 : translationX > 0
				const decided = flicked ? velocityX > 0 == translationX > 0 : Math.abs(translationX) > far

				// Not `success`: the system took the touch away, the finger did not let go
				if (!success || !decided) {
					x.set(withSpring(0, { stiffness: 180, damping: 22 }))
					return
				}
				x.set(
					withTiming((right ? 1.5 : -1.5) * width, { duration: 200 }, () => {
						scheduleOnRN(onDecide, right)
					}),
				)
			})

	const pans = (showsPage ? edges : [undefined]).map(pan)

	const tap = Gesture.Tap()
		.enabled(top && !showsPage)
		.onEnd((e, success) => {
			if (success) scheduleOnRN(onOpen)
		})

	const cardStyle = useAnimatedStyle(() => ({
		transform: [{ translateX: x.value }, { rotate: `${(x.value / width) * 15}deg` }],
	}))
	const keepStyle = useAnimatedStyle(() => ({
		opacity: interpolate(x.value, [0, far], [0, 1], Extrapolation.CLAMP),
	}))
	const removeStyle = useAnimatedStyle(() => ({
		opacity: interpolate(x.value, [-far, 0], [1, 0], Extrapolation.CLAMP),
	}))

	return (
		<GestureDetector gesture={Gesture.Race(...pans, tap)}>
			<CardView
				style={cardStyle}
				pointerEvents={top ? 'auto' : 'none'}
				importantForAccessibility={top ? 'auto' : 'no-hide-descendants'}
			>
				{showsPage ? (
					top && <Page item={item} navigation={navigation} onError={() => setFailed(true)} />
				) : (
					<>
						{item.cover ? <Cover src={item.cover} height={Math.round(Math.min(240, height * 0.35))} /> : null}
						<CardInfo item={item} />
					</>
				)}

				<Stamp
					left
					color='green'
					style={keepStyle}
					pointerEvents='none'
					importantForAccessibility='no-hide-descendants'
				>
					<StampText color='green'>{t.s('keep')}</StampText>
				</Stamp>
				<Stamp color='danger' style={removeStyle} pointerEvents='none' importantForAccessibility='no-hide-descendants'>
					<StampText color='danger'>{t.s('remove')}</StampText>
				</Stamp>
			</CardView>
		</GestureDetector>
	)
}
