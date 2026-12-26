import React, { Fragment } from 'react'
import t from '~t'

import { SubLabel } from '~co/common/form'
import Icon from '~co/common/icon'
import { ShortDateTime, shortDateTime } from '~modules/format/date'
import { accessLines } from '~data/helpers/access'

// The saved time, the last access and how many, then the Issue log, newest first; every date in one format
export default function BookmarkEditFormDate({ item: { created, issues = [], lastAccess, accessCount } }) {
	if (!created) return null

	return (
		<>
			<div />
			<SubLabel>
				{t.s('saved')} <ShortDateTime date={created} />
			</SubLabel>

			{accessLines(t, { lastAccess, accessCount }, shortDateTime).map((line) => (
				<Fragment key={line}>
					<div />
					<SubLabel>{line}</SubLabel>
				</Fragment>
			))}

			{issues.map(({ reason, retry_at, created_at }, i) => (
				<Fragment key={i}>
					<div />
					<SubLabel>
						<Icon name='broken' size='micro' style={{ color: 'var(--danger-color)' }} /> {reason} ·{' '}
						<ShortDateTime date={created_at} />
						{retry_at ? (
							<>
								, {t.s('retrying')} <ShortDateTime date={retry_at} />
							</>
						) : null}
					</SubLabel>
				</Fragment>
			))}
		</>
	)
}
