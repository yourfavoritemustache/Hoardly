import { useEffect, useState } from 'react'

// What `read` returns, kept up to date by `subscribe`; both must stay the same function between renders.
// Not useSyncExternalStore: a change while the screen is frozen, under others in the stack, makes it render forever
export default function useLive(subscribe, read) {
	const [value, setValue] = useState(read)
	useEffect(() => {
		const update = () => setValue(read())
		// It may have changed since the first render
		update()
		return subscribe(update)
	}, [subscribe, read])
	return value
}
