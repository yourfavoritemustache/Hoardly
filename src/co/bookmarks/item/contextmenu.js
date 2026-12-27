import React from 'react'
import t from '~t'
import Popover, { Menu, MenuItem, MenuSeparator } from '~co/overlay/popover'
import Api from '~data/modules/api'

export default function BookmarksItemContextmenu({
	_id,
	link,
	important,
	reminder,
	collectionId,
	access,
	reparse,
	fileType,
	onContextMenuClose,
	onRemoveClick,
	onCopyLinkClick,
	onSelectClick,
	onImportantClick,
	onReminderClick,
	onReparseClick,
	onAccess,
}) {
	return (
		<Popover onClose={onContextMenuClose}>
			<Menu>
				<MenuItem href={link} rel='noopener' target='_blank' onClick={onAccess}>
					{t.s('openInNewTab')}
				</MenuItem>

				<MenuItem onClick={onCopyLinkClick}>{t.s('copyLinkToClipboard')}</MenuItem>

				<MenuSeparator />

				{fileType ? (
					// The file's link has a download name, so the page stays
					<MenuItem onClick={() => Api._get(`raindrop/${_id}/file?download`).then(({ url }) => location.assign(url))}>
						{t.s('download')}
					</MenuItem>
				) : null}

				{access && access.level >= 3 ? (
					<>
						<MenuSeparator />

						<MenuItem onClick={onSelectClick}>{t.s('select')}</MenuItem>

						<MenuItem onClick={onImportantClick}>
							{important ? t.s('removeFromFavorites') : t.s('addToFavorites')}
						</MenuItem>

						{/* A Bookmark in Trash can't be edited */}
						{collectionId != -99 ? (
							<MenuItem onClick={onReminderClick}>{t.s(reminder?.date ? 'reminders' : 'addReminder')}</MenuItem>
						) : null}

						{!reparse ? <MenuItem onClick={onReparseClick}>{t.s('refreshPreview')}</MenuItem> : null}

						<MenuSeparator />

						<MenuItem to={`item/${_id}/edit`}>{t.s('edit')}</MenuItem>

						<MenuItem onClick={onRemoveClick}>{t.s('remove')}</MenuItem>
					</>
				) : null}
			</Menu>
		</Popover>
	)
}
