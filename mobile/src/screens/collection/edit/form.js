import { useMemo } from 'react'
import PropTypes from 'prop-types'
import t from 't'
import _ from 'lodash-es'

import { useSelector, shallowEqual } from 'react-redux'
import { makeCollectionPath } from 'data/selectors/collections'

import { ScrollForm, Form, Input } from 'co/form'
import Icon from 'co/collections/item/icon'
import Goto from 'co/goto'
import Remove from './remove'
import Merge from './merge'

function CollectionForm({
	_id,
	title,
	cover = [],
	color,
	parentId,
	focus = '',
	onChange,
	onSave,
	navigation,
	children,
	access = {},
}) {
	const getCollectionPath = useMemo(() => makeCollectionPath(), [])
	const pathOptions = useMemo(() => ({ group: true, self: !_id }), [_id])
	const path = useSelector((state) => getCollectionPath(state, _id || parentId, pathOptions), shallowEqual)

	const onMoveTap = () => {
		const parent = _.last(path) || {}

		navigation.navigate('collection/path', {
			_id,
			parentId: parent._id,
			onSelect: (newParentId) => {
				onChange({ parentId: newParentId })
			},
		})
	}

	const onCoverTap = () => navigation.navigate('collection/cover', { color, onChange })

	const onChangeTitle = (text) => onChange({ title: text })

	let pathText = ''
	if (path.length) pathText = path.map((p) => p.title).join(' / ')

	return (
		<ScrollForm>
			{/*Title and description*/}
			<Form>
				<Input
					heading
					autoFocus={focus == 'title'}
					value={title}
					placeholder={t.s('name')}
					returnKeyType='done'
					onChangeText={onChangeTitle}
					onSubmitEditing={onSave}
				/>

				<Goto
					last
					icon={<Icon collectionId={_id} src={cover[0]} size={24} color='accent' />}
					label={t.s('icon')}
					onPress={onCoverTap}
				/>
			</Form>

			<Form>
				<Goto last={!(_id > 0)} onPress={onMoveTap} icon='menu' label={t.s('path')} subLabel={pathText} />
				{_id > 0 && <Merge _id={_id} title={title} navigation={navigation} />}
			</Form>

			{children}

			{access.level >= 3 && (
				<Form>
					<Remove _id={_id} navigation={navigation} last />
				</Form>
			)}
		</ScrollForm>
	)
}

CollectionForm.propTypes = {
	_id: PropTypes.number,
	title: PropTypes.string,
	cover: PropTypes.array,
	color: PropTypes.string,
	parentId: PropTypes.any,

	focus: PropTypes.string,

	onChange: PropTypes.func,
	onSave: PropTypes.func,
}

export default CollectionForm
