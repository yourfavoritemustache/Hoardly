import s from './index.module.styl'
import React from 'react'
import t from '~t'

import { ShortDate } from '~modules/format/date'
import SafeHtml from '~co/common/safeHtml'
import { Link } from 'react-router-dom'
import Icon from '~co/common/icon'
import Path from './path'

export default function BookmarkItemInfo(props) {
	const {
		className = '',
		domain,
		type,
		link,
		created,
		reparse,
		collectionId,
		spaceId,
		important,
		duplicate,
		highlight,
		fileType,
		issues,
	} = props

	return (
		<div className={s.info + ' ' + className}>
			{spaceId != collectionId && spaceId != collectionId + 's' ? (
				<section>
					<Path {...props} />
				</section>
			) : null}

			{important ? (
				<section data-inline className={s.importantLabel}>
					<Icon name='important_active' size='micro' />
				</section>
			) : null}

			{duplicate ? (
				<>
					<section data-inline className={s.duplicateLabel}>
						<Icon name='duplicate' size='micro' />
					</section>
					<section className={s.duplicateLabel}>
						<Link
							to={'/my/0/' + encodeURIComponent(`_id:${duplicate} duplicate:${duplicate} match:OR`)}
							title={t.s('searchOriginal')}
						>
							{t.s('duplicates')}
						</Link>
					</section>
				</>
			) : null}

			{issues?.length ? (
				<section data-inline className={s.issueLabel} title={issues[0].reason}>
					<Icon name='broken' size='micro' />
				</section>
			) : null}

			{reparse ? (
				<section data-inline>
					<Icon name='progress' size='micro' />
				</section>
			) : null}

			{type != 'link' ? (
				<section data-inline>
					<Icon name={type} size='micro' />
				</section>
			) : null}

			{highlight.link ? (
				<SafeHtml tagName='section' html={highlight.link} />
			) : (
				<section>{fileType ? t.s('file') : domain}</section>
			)}

			<section>
				<ShortDate date={created} />
			</section>
		</div>
	)
}
