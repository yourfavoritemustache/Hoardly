import t from 't'
import { SectionText } from 'co/style/section'
import { ShortDate, shortDateTime } from 'modules/format/date'
import { format } from 'date-fns'

// The saved date, the last access (in the phone's time zone) and how many, then the Issue log, newest first
export default function ({ item: { created, issues = [], lastAccess, accessCount }, status }) {
	if (status != 'loaded' && status != 'removed') return null

	return (
		<>
			<SectionText center>
				{t.s('saved')} <ShortDate date={created} />
			</SectionText>

			<SectionText center>
				{lastAccess
					? `${t.s('lastAccessed')} ${format(new Date(lastAccess), 'yyyy-MM-dd HH:mm')}`
					: t.s('neverAccessed')}
				{` · ${t.s('timesAccessed')} ${accessCount ?? 0}`}
			</SectionText>

			{issues.map(({ reason, retry_at, created_at }, i) => (
				<SectionText key={i} center>
					{reason} · {shortDateTime(created_at)}
					{retry_at ? `, ${t.s('retrying')} ${shortDateTime(retry_at)}` : ''}
				</SectionText>
			))}
		</>
	)
}
