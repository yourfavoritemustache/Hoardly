import t from 't'
import { SectionText } from 'co/style/section'
import { ShortDate, shortDateTime } from 'modules/format/date'

// The saved date, then the Issue log, newest first
export default function ({ item: { created, issues = [] }, status }) {
	if (status != 'loaded' && status != 'removed') return null

	return (
		<>
			<SectionText center>
				{t.s('saved')} <ShortDate date={created} />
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
