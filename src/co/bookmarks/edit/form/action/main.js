import React from 'react'
import t from '~t'

import Preloader from '~co/common/preloader'
import Button, { ButtonsGroup } from '~co/common/button'
import Refresh from '~co/bookmarks/refresh'

export default function BookmarkEditFormActionMain({ status, item, onRemove, onRecover, onRefresh }) {
	switch (status) {
		case 'saving':
		case 'loading':
			return (
				<Button>
					<Preloader />
				</Button>
			)

		case 'loaded':
			return (
				<ButtonsGroup>
					<Refresh {...item} variant='flat' onRefresh={onRefresh} />
					<Button variant='flat' accent='danger' onClick={onRemove}>
						{t.s('remove')}
					</Button>
				</ButtonsGroup>
			)

		case 'removed':
			return (
				<ButtonsGroup>
					<Button variant='flat' onClick={onRecover}>
						{t.s('restore')}
					</Button>
					<Button variant='link' accent='danger' onClick={onRemove}>
						{t.s('removeFromTrash')}
					</Button>
				</ButtonsGroup>
			)

		case 'idle':
			return null

		default: //new|error|errorSaving
			return <Button as='input' type='submit' variant='primary' value={t.s('save')} />
	}
}
