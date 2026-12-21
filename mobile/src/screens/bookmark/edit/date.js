import t from 't'
import { SectionText } from 'co/style/section'
import { ShortDate, shortDateTime } from 'modules/format/date'
import { accessLines } from 'data/helpers/access'

// The saved date, the last access (in the phone's time zone) and how many, then the Issue log, newest first
export default function ({ item: { created, issues = [], lastAccess, accessCount }, status }) {
	if (status != 'loaded' && status != 'removed') return null

	return (
		<>
			<SectionText center>
				{t.s('saved')} <ShortDate date={created} />
			</SectionText>

			{accessLines(t, { lastAccess, accessCount }).map((line) => (
				<SectionText key={line} center>
					{line}
				</SectionText>
			))}

			{issues.map(({ reason, retry_at, created_at }, i) => (
				<SectionText key={i} center>
					{reason} · {shortDateTime(created_at)}
					{retry_at ? `, ${t.s('retrying')} ${shortDateTime(retry_at)}` : ''}
				</SectionText>
			))}
		</>
	)
}
