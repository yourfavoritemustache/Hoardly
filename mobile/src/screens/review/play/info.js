import { useSelector } from 'react-redux'
import { collection } from 'data/selectors/collections'
import { ShortDate } from 'modules/format/date'
import { ItemTags, ItemTitle } from 'co/style/item'
import { Info, Title, Sub } from './style'

// What helps to decide: title, Note or excerpt, Tags, Collection, site and when it was saved
export default function ReviewCardInfo({ item: { title, note, excerpt, tags, collectionId, domain, created } }) {
	const { title: collectionTitle } = useSelector((state) => collection(state, collectionId))

	return (
		<Info>
			<Title numberOfLines={4}>{title}</Title>
			{note || excerpt ? <ItemTitle numberOfLines={6}>{note || excerpt}</ItemTitle> : null}
			{tags ? <ItemTags numberOfLines={2}>{tags}</ItemTags> : null}
			<Sub numberOfLines={1}>{collectionTitle}</Sub>
			<Sub numberOfLines={1}>
				{domain ? `${domain} · ` : ''}
				<ShortDate date={created} />
			</Sub>
		</Info>
	)
}
