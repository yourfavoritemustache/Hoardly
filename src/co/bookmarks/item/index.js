import React from 'react'
import { connect } from 'react-redux'
import { bindActionCreators } from 'redux'
import {
	bookmark,
	tags,
	makeIsSelected,
	makeHighlight,
	makeSelectModeEnabled,
	selectModeWorking,
	getCoverSize,
} from '~data/selectors/bookmarks'
import * as bookmarksActions from '~data/actions/bookmarks'
import { copyText } from '~modules/browser'
import { openTab } from '~target'
import { Error } from '~co/overlay/dialog'

import View from './view'
import Contextmenu from './contextmenu'
import { ReminderPresets, ReminderDate } from './reminderMenu'

class BookmarkItem extends React.Component {
	static defaultProps = {
		//bookmarks
		_id: 0,
		active: false,
		//collection
		spaceId: 0,
		view: '', //list, grid, etc...
		access: {}, //{ level }...
		//funcs
		events: {}, //same as ...items/index
		actions: {}, //redux collections
		//special
		innerRef: undefined,
	}

	state = {
		menu: false, //actions, reminderPresets, reminderDate
	}

	handlers = {
		onClick: (e) => {
			if (!e) return

			const { selectModeEnabled, item } = this.props

			if (e.metaKey || e.ctrlKey || e.nativeEvent.which == 2) {
				e.preventDefault()
				this.handlers.onAccess(e)
				return openTab(item.link)
			}

			if (selectModeEnabled || e.shiftKey) {
				e.preventDefault()
				return this.handlers.onSelectClick(e)
			}

			if (
				typeof this.props.events.onBookmarkClick == 'function' &&
				this.props.events.onBookmarkClick(item, () => this.handlers.onAccess(e))
			)
				e.preventDefault()
		},

		onDoubleClick: (e) => {
			e.preventDefault()
			// No access of its own: its first click recorded one
			openTab(this.props.item.link)
		},

		// The second click of a double click opens the same Bookmark again: no new access
		onAccess: (e) => {
			if (!(e?.detail > 1)) this.props.actions.oneAccess(this.props.item._id)
		},

		// Any link to the Bookmark clicked (left or middle) and followed: the title, the open buttons. Clicks whose
		// default the handlers prevented opened nothing, or recorded their own access.
		onLinkClick: (e) => {
			const href = e.target.closest?.('a')?.getAttribute('href')
			if (!e.defaultPrevented && e.button < 2 && href == this.props.item.link) this.handlers.onAccess(e)
		},

		onSelectClick: (e = {}) =>
			this.props.actions[this.props.selected && !e.shiftKey ? 'unselectOne' : 'selectOne'](
				this.props.spaceId,
				this.props.item._id,
				e.shiftKey,
			),

		onImportantClick: () => this.props.actions.oneImportant(this.props.item._id),

		onReminderClick: () => this.setState({ menu: this.props.item.reminder?.date ? 'reminderDate' : 'reminderPresets' }),

		onReminderDateClick: () => this.setState({ menu: 'reminderDate' }),

		onReminderChange: (date) =>
			this.props.actions.oneUpdate(this.props.item._id, { reminder: { date } }, undefined, Error),

		onRemoveClick: () => this.props.actions.oneRemove(this.props.item._id),

		onCopyLinkClick: () => copyText(this.props.item.link),

		onReparseClick: () => this.props.actions.oneReparse(this.props.item._id),

		onRefresh: (imageOnly) => this.props.actions.oneReparse(this.props.item._id, undefined, Error, imageOnly),

		onContextMenu: (e) => {
			e.preventDefault()
			e.target.focus()
			this.setState({ menu: 'actions' })
		},

		onKeyUp: (e) => {
			switch (e.keyCode) {
				case 46: //delete
				case 8: //backspace
					e.preventDefault()
					return this.handlers.onRemoveClick()

				case 13: //enter
					e.preventDefault()
					return this.handlers.onClick()
			}
		},
	}

	// A menu closes itself after a click on any of its items, which may have opened another menu: that one stays
	close = (name) => () => this.setState(({ menu }) => (menu == name ? { menu: false } : null))

	closeActions = this.close('actions')
	closeReminderPresets = this.close('reminderPresets')
	closeReminderDate = this.close('reminderDate')

	render() {
		const { menu } = this.state
		const { item, ...props } = this.props

		return (
			<>
				<View {...item} {...props} {...this.handlers} />

				{menu == 'actions' ? (
					<Contextmenu {...item} {...props} {...this.handlers} onContextMenuClose={this.closeActions} />
				) : null}

				{menu == 'reminderPresets' ? <ReminderPresets {...this.handlers} onClose={this.closeReminderPresets} /> : null}

				{menu == 'reminderDate' ? (
					<ReminderDate reminder={item.reminder} {...this.handlers} onClose={this.closeReminderDate} />
				) : null}
			</>
		)
	}
}

export default connect(
	() => {
		const getIsSelected = makeIsSelected()
		const getHighlight = makeHighlight()
		const getSelectModeEnabled = makeSelectModeEnabled()

		return (state, { _id, spaceId, view }) => {
			const item = bookmark(state, _id)
			const selectModeEnabled = getSelectModeEnabled(state, spaceId)

			return {
				item,
				tags: tags(state, _id),
				selected: selectModeEnabled ? getIsSelected(state, spaceId, _id) : false,
				selectModeEnabled,
				selectDisabled: selectModeWorking(state) ? true : false,
				highlight: getHighlight(state, spaceId, _id),
				coverSize: getCoverSize(state, view),
			}
		}
	},
	(dispatch) => ({
		actions: bindActionCreators(bookmarksActions, dispatch),
	}),
)(BookmarkItem)
