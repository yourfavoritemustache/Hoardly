import t from 't'
import { useState, useEffect, useEffectEvent } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { groupRename } from 'data/actions/collections'
import { group } from 'data/selectors/collections'

import { Input } from 'co/form'

export default function EditGroupTitle({ _id, navigation }) {
	const dispatch = useDispatch()
	const storedTitle = useSelector((state) => group(state, _id).title)

	const [initialTitle] = useState(storedTitle)
	const [title, setTitle] = useState(initialTitle)

	// Save on unmount, only a changed title of this same Group: deleting a Group hands its id to the next one
	const save = useEffectEvent(() => {
		if ((title || '').trim() && title != initialTitle && storedTitle == initialTitle) dispatch(groupRename(_id, title))
	})

	useEffect(() => () => save(), [])

	return (
		<Input
			last
			heading
			value={title}
			placeholder={t.s('name')}
			returnKeyType='done'
			onChangeText={setTitle}
			onSubmitEditing={navigation.goBack}
		/>
	)
}
