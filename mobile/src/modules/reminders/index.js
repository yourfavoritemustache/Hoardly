import { Alert, NativeModules, PermissionsAndroid } from 'react-native'
import { createMMKV } from 'react-native-mmkv'
import t from 't'
import Api from 'data/modules/api'
import plan from './plan'

// The phone's alarms for Reminders (Kotlin: reminders/RemindersModule.kt); each one posts a notification at its time
const { Reminders } = NativeModules
const perPage = 200

// shortcut: a Reminder set on the web or in the extension, due and cleared by the server before the phone next syncs,
// never notifies here (silent everywhere with emails off); resync over an FCM push from the server if that bites
async function sync() {
	const bookmarks = []
	for (let page = 0; ; page++) {
		const { items, count } = await Api._get(`raindrops/0?search=reminder:true&perpage=${perPage}&page=${page}`)
		bookmarks.push(...items)
		if (items.length < perPage || bookmarks.length >= count) break
	}
	const { cancel, schedule } = plan(bookmarks, await Reminders.list())
	for (const id of cancel) await Reminders.cancel(id)
	for (const { id, at, title, text } of schedule) await Reminders.schedule(id, at, title, text)
}

// One at a time, so an older sync never lands after a newer one. A failed sync (offline, signed out) changes nothing.
let queue = Promise.resolve()
const enqueue = (job) => (queue = queue.then(job).catch((e) => console.log('Reminders', e?.message)))

// Schedules the alarms of every Bookmark with a Reminder and cancels the rest
export const syncReminders = () => enqueue(sync)

// Signed out: no alarm and no notification is left
export const cancelReminders = () => enqueue(() => Reminders.cancelAll())

// The settings the owner was already told are off, kept on the phone
const told = createMMKV({ id: 'reminders' })

// After the owner sets a Reminder: asks for notifications (Android 13+ shows its dialog only until answered), and says
// so, once, when Hoardly can't notify, or only late, with a way to the system setting. Turned back on, it can say so
// again the next time it is off.
export async function askToNotify() {
	await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
	const { notifications, exactAlarms } = await Reminders.permissions()
	if (notifications && exactAlarms) return told.clearAll()
	const setting = notifications ? 'exactAlarms' : 'notifications'
	if (told.getString(setting)) return
	told.set(setting, 'yes')
	Alert.alert(t.s('reminders'), t.s(notifications ? 'reminderAlarmsOff' : 'reminderNotificationsOff'), [
		{ text: t.s('cancel'), style: 'cancel' },
		{ text: t.s('openSettings'), onPress: () => Reminders.openSettings(setting) },
	])
}
