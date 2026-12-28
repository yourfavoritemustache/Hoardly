import { call, put, takeEvery, select, delay, fork } from 'redux-saga/effects'
import Api from '../../modules/api'

import {
	BOOKMARK_CREATE_SUCCESS,
	BOOKMARK_UPDATE_SUCCESS,
	BOOKMARK_LOAD_SUCCESS,
	BOOKMARK_DRAFT_LOAD_SUCCESS,
	SPACE_LOAD_SUCCESS,
	SPACE_NEXTPAGE_SUCCESS,
} from '../../constants/bookmarks'

// While a Bookmark waits for its page fetch (after a save or Refresh), asks for it again, so the list and the edit
// panel show its details or a new Issue log entry without reloading the page. The server reads the page's answer when
// asked, so how often it is asked sets how soon the details show: every 0.5 s for 5 s, every second up to 30 s, as a
// page has 20 s to answer, then every 10 s. Stops once the fetch is done or a new entry is logged (the retry is minutes
// to a day away), or after 3 minutes.
// A list that loads one waiting asks too: it may have been saved elsewhere, such as the Android share sheet. Not
// when its next retry is over 3 minutes away, as lists load often.
const polling = new Set()
const DELAYS = [...Array(10).fill(500), ...Array(25).fill(1000), ...Array(15).fill(10000)]
const LIST_LOADS = [SPACE_LOAD_SUCCESS, SPACE_NEXTPAGE_SUCCESS]

export default function* () {
	yield takeEvery([BOOKMARK_CREATE_SUCCESS, BOOKMARK_UPDATE_SUCCESS, BOOKMARK_DRAFT_LOAD_SUCCESS, ...LIST_LOADS], watch)
}

// Single-Bookmark actions carry item (one or several); list loads carry items
function* watch({ type, item, items = item }) {
	for (const it of [].concat(items))
		if (it?.reparse && it._id && !polling.has(it._id) && !(LIST_LOADS.includes(type) && retryFarOff(it)))
			yield fork(poll, it)
}

// The Issue log is newest first
const retryFarOff = ({ issues = [] }) => issues[0]?.retry_at && new Date(issues[0].retry_at) - Date.now() > 180000

export function* poll({ _id, issues = [] }) {
	polling.add(_id)
	try {
		for (const ms of DELAYS) {
			yield delay(ms)
			const { item } = yield call(Api.get, `raindrop/${_id}`)
			yield put({ type: BOOKMARK_LOAD_SUCCESS, _id, item })
			// Open edit panels; the draft keeps the fields the user is changing
			const drafts = yield select((state) => state.bookmarks.drafts)
			for (const key in drafts)
				if (drafts[key]?.item?._id == _id) yield put({ type: BOOKMARK_DRAFT_LOAD_SUCCESS, _id: key, item })
			if (!item.reparse || (item.issues || []).length != issues.length) return
		}
	} catch (e) {
		// Gone (deleted) or offline: the next page load shows it
	} finally {
		polling.delete(_id)
	}
}
