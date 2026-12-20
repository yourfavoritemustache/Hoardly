import s from './selectMode.module.styl'
import React from 'react'
import t from '~t'
import { connect } from 'react-redux'

import { Confirm } from '~co/overlay/dialog'
import Button from '~co/common/button'
import Icon from '~co/common/icon'
import Preloader from '~co/common/preloader'
import Popover, { Menu, MenuItem, MenuSection } from '~co/overlay/popover'
import { SectionTitle } from '~co/common/list'
import { mergeTargets } from '~data/helpers/collections'

class CollectionsSelectMode extends React.Component {
	onSelectAll = () => this.props.actions.selectAll()

	onCancel = () => this.props.actions.unselectAll()

	state = { merge: false }

	mergePin = React.createRef()

	onMergeClick = () => this.setState({ merge: true })

	onMergeClose = () => this.setState({ merge: false })

	onMergeInto = async (to) => {
		const {
			selectMode: { ids },
			items,
			actions: { mergeSelected },
		} = this.props

		if (
			await Confirm(
				`${t.s('areYouSure')}\n${t.s('merge')} ${ids.length} ${t.s('collectionsCount')} → ${items[to]?.title}.\n${t.s('mergeCollectionsConfirm')}`,
			)
		)
			mergeSelected(to)
	}

	onRemoveSelected = async () => {
		const {
			selectMode: { ids },
			actions: { removeSelected },
		} = this.props

		if (await Confirm(`${t.s('areYouSure')}\n${t.s('remove')} ${ids.length} ${t.s('collectionsCount')}`))
			removeSelected()
	}

	render() {
		const {
			selectMode: { enabled, ids, working },
			items,
		} = this.props

		if (!enabled) return null

		return (
			<div className={s.wrap}>
				<div className={s.mode}>
					{working ? (
						<div className={s.header}>
							<div className={s.title}>
								{t.s(working)} {ids.length} {t.s('collectionsCount')}...
							</div>
							<Preloader />
						</div>
					) : (
						<>
							<div className={s.header}>
								<div className={s.title}>
									{ids.length} {t.s('collectionsCount')}
								</div>
								<Button onClick={this.onSelectAll}>{t.s('all')}</Button>
								&nbsp; &nbsp;
								<Button onClick={this.onCancel}>{t.s('cancel')}</Button>
							</div>

							<div className={s.actions}>
								{ids.length > 1 ? (
									<Button ref={this.mergePin} variant='link' onClick={this.onMergeClick}>
										<Icon name='duplicates' />

										<span className='hide-on-small-body'>{t.s('merge')}</span>
									</Button>
								) : null}

								{this.state.merge && (
									<Popover pin={this.mergePin} onClose={this.onMergeClose}>
										<Menu>
											<MenuSection>
												<SectionTitle>{t.s('mergeInto')}</SectionTitle>
											</MenuSection>
											{mergeTargets(items, ids).map((_id) => (
												<MenuItem key={_id} onClick={() => this.onMergeInto(_id)}>
													{items[_id]?.title}
												</MenuItem>
											))}
										</Menu>
									</Popover>
								)}

								<Button variant='link' onClick={this.onRemoveSelected}>
									<Icon name='trash' />

									<span className='hide-on-small-body'>{t.s('remove')}</span>
								</Button>
							</div>
						</>
					)}
				</div>
			</div>
		)
	}
}

export default connect((state) => ({ items: state.collections.items }))(CollectionsSelectMode)
