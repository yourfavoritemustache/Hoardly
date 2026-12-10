import React from 'react'
import t from '~t'
import Popover, { Menu, MenuItem, MenuSeparator } from '~co/overlay/popover'
import { target } from '~target'
import Api from '~data/modules/api'

export default function BookmarksItemContextmenu({
	_id,
	link,
	important,
	access,
	reparse,
	fileType,
	type,
	onContextMenuClose,
	onRemoveClick,
	onCopyLinkClick,
	onSelectClick,
	onImportantClick,
	onReparseClick,
}) {
	return (
		<Popover onClose={onContextMenuClose}>
			<Menu>
				<MenuItem href={link} rel='noopener' target='_blank'>
					{t.s('openInNewTab')}
				</MenuItem>

				<MenuItem onClick={onCopyLinkClick}>{t.s('copyLinkToClipboard')}</MenuItem>

				<MenuSeparator />

				{target != 'extension' && (
					<MenuItem to={`item/${_id}/${type == 'link' ? 'web' : 'preview'}`}>{t.s('preview')}</MenuItem>
				)}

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
