import _ from 'lodash'
import { normalizeTag } from '../../helpers/tags'
import { TAG_RENAME_SUCCESS, TAG_RENAME_ERROR, TAG_REMOVE_SUCCESS, TAG_REMOVE_ERROR } from '../../constants/tags'

export default function (state, action) {
	switch (action.type) {
		//Error
		case TAG_RENAME_ERROR:
		case TAG_REMOVE_ERROR: {
			if (typeof action.onFail == 'function') action.onFail(action.error)

			return state
		}

		//Update
		case TAG_RENAME_SUCCESS: {
			if (typeof action.onSuccess == 'function') action.onSuccess()

			_.forEach(state.spaces, (space, spaceId) => {
				const path = ['spaces', spaceId, 'tags']
				const tags = state.getIn(path)
				// As api.rename_tag matches names
				const key = (name) => String(name).trim().toLowerCase()
				const merged = tags.some((item) => key(item._id) == key(action.newName) && key(item._id) != key(action.tagName))

				// A rename to another Tag already listed merges into it: its count stays until the next load
				state = state.setIn(
					path,
					merged
						? tags.filter((item) => item._id != action.tagName)
						: tags.map((item) => {
								if (item._id == action.tagName) return normalizeTag(item.set('_id', action.newName))
								return item
							}),
				)
			})

			return state
		}

		//Remove
		case TAG_REMOVE_SUCCESS: {
			if (typeof action.onSuccess == 'function') action.onSuccess()

			_.forEach(state.spaces, (space, spaceId) => {
				const path = ['spaces', spaceId, 'tags']

				state = state.setIn(
					path,
					state.getIn(path).filter((item) => item._id != action.tagName),
				)
			})

			return state
		}
	}
}
