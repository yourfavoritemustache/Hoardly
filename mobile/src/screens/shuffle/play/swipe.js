// Runs inside the page, which gets every touch on it: tells the app when a swipe goes past the page's end ("next") or
// its start ("prev"). A swipe that began where the page, or a scrolling part of it under the finger, could still
// scroll that way only scrolls. Swipes in a frame from another site (an embedded video) are not seen.
const swipeScript = `(function () {
	if (window.hoardlySwipe) return
	window.hoardlySwipe = true
	var minimum = 80
	var start = null

	function canScroll(node, down) {
		var root = document.scrollingElement || document.documentElement
		for (var e = node; e; e = e == root ? null : e.parentElement || root) {
			if (e.nodeType != 1) continue
			var height = e == root ? window.innerHeight : e.clientHeight
			if (e.scrollHeight <= height + 1) continue
			var overflow = getComputedStyle(e).overflowY
			// The body's own overflow applies to the whole page
			if (e == root && overflow == 'visible') overflow = getComputedStyle(document.body).overflowY
			if (overflow == 'hidden' || overflow == 'clip') continue
			if (e != root && overflow != 'auto' && overflow != 'scroll') continue
			if (down ? e.scrollTop + height < e.scrollHeight - 2 : e.scrollTop > 1) return true
		}
		return false
	}

	document.addEventListener('touchstart', function (event) {
		var zoomed = window.visualViewport && window.visualViewport.scale > 1.01
		start = null
		if (event.touches.length != 1 || zoomed) return
		var touch = event.touches[0]
		start = {
			x: touch.screenX,
			y: touch.screenY,
			next: !canScroll(event.target, true),
			prev: !canScroll(event.target, false)
		}
	}, { capture: true, passive: true })

	document.addEventListener('touchcancel', function () { start = null }, { capture: true, passive: true })

	document.addEventListener('touchend', function (event) {
		if (!start) return
		var from = start
		start = null
		var x = event.changedTouches[0].screenX - from.x
		var y = event.changedTouches[0].screenY - from.y
		if (Math.abs(y) < minimum || Math.abs(x) > Math.abs(y)) return
		var swipe = y < 0 ? 'next' : 'prev'
		if (from[swipe]) window.ReactNativeWebView.postMessage(JSON.stringify({ swipe: swipe }))
	}, { capture: true, passive: true })
})();
true;`

export default swipeScript

// The direction a message from the page tells ("next" or "prev"); undefined for messages of the page's own
export function swipeOf(message) {
	try {
		return JSON.parse(message)?.swipe
	} catch {
		return undefined
	}
}
