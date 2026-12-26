import t from 't'
import { SectionText } from 'co/style/section'
import { shortDateTime } from 'modules/format/date'
import { accessLines } from 'data/helpers/access'

// The saved time, the last access and how many, then the Issue log, newest first; every date in one format
export default function ({ item: { created, issues = [], lastAccess, accessCount }, status }) {
	if (status != 'loaded' && status != 'removed') return null

	return (
		<>
			<SectionText center>
				{t.s('saved')} {shortDateTime(created)}
			</SectionText>

			{accessLines(t, { lastAccess, accessCount }, shortDateTime).map((line) => (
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
