import React, { Fragment } from 'react'
import t from '~t'

import { SubLabel } from '~co/common/form'
import Icon from '~co/common/icon'
import { ShortDateTime } from '~modules/format/date'

// The saved time, then the issue log, newest first
export default function BookmarkEditFormDate({ item: { created, issues = [] } }) {
	if (!created) return null

	return (
		<>
			<div />
			<SubLabel>
				{t.s('saved')} <ShortDateTime date={created} />
			</SubLabel>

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
