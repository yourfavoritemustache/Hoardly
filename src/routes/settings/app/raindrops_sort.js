import React from 'react'
import t from '~t'
import { useDispatch, useSelector } from 'react-redux'
import { set } from '~data/actions/config'

import { Label } from '~co/common/form'
import Select from '~co/common/select'
import Icon from '~co/common/icon'

// The sort of spaces that have none of their own
export default function SettingsAppRaindropsSort() {
	const dispatch = useDispatch()
	const sort = useSelector((state) => state.config.raindrops_sort)

	return (
		<>
			<Label>{t.s('defaultSort')}</Label>
			<div>
				<Select variant='outline' value={sort} onChange={(e) => dispatch(set('raindrops_sort', e.target.value))}>
					{[
						['-created', t.s('byDate') + ' ↓'],
						['created', t.s('byDate') + ' ↑'],
						['title', t.s('byName') + ' (A-Z)'],
						['domain', t.s('sites') + ' (A-Z)'],
						['sort', t.s('manual')],
					].map(([key, label]) => (
						<option key={key} value={key}>
							<Icon name={'sort_' + key} />
							{label}
						</option>
					))}
				</Select>
			</div>
		</>
	)
}
