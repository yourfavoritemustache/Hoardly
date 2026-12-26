import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { Alert } from 'react-native'
import t from 't'
import Api from 'data/modules/api'
import { unknownPiece } from 'data/helpers/bookmarks/siteRules'

import { Form, FormSection, ScrollForm } from 'co/form'
import { SectionText } from 'co/style/section'
import { ItemTitle } from 'co/style/item'
import { Error } from 'co/alert'
import Button, { Buttons } from 'co/button'
import Format from './format'
import { Info, Preview, PreviewDescription } from './style'
import reason from './reason'

// The title and description formats of one Site's rule, with a preview the server makes as it does a Bookmark's.
// Saved on the server only, never queued: without a connection it says so and keeps what was typed.
function SettingsSiteRule({ route: { params } }) {
	const { site } = params
	const [rule, setRule] = useState(null)
	const [failed, setFailed] = useState(null)
	const [title, setTitle] = useState('')
	const [description, setDescription] = useState('')
	const [preview, setPreview] = useState(null)
	const [loading, setLoading] = useState(false)
	// Counts the answers shown: the fields start anew on each, as a cursor in the text it replaced means nothing
	const [shown, setShown] = useState(0)

	const show = ({ items }) => {
		const found = items.find((r) => r.site == site)
		setRule(found)
		setTitle(found.title)
		setDescription(found.description)
		setShown((n) => n + 1)
	}
	useEffect(() => {
		Api._get('siterules').then(show, setFailed)
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [site])

	const valid = !!rule && ![title, description].some((format) => unknownPiece(format, rule.pieces))
	const edited = !!rule && (title != rule.title || description != rule.description)

	// Asks for the preview once typing pauses; an answer to an earlier text is dropped
	useEffect(() => {
		if (!valid) return
		let current = true
		const answer = (item) => current && setPreview(item)
		const timer = setTimeout(
			() =>
				Api._post('siterules/preview', { site, title, description }).then(
					({ item }) => answer(item),
					() => answer({ failed: true }),
				),
			200,
		)
		return () => {
			current = false
			clearTimeout(timer)
		}
	}, [valid, site, title, description])

	const change = (call) => {
		setLoading(true)
		call.then(show, (error) => Alert.alert(t.s('siteRuleNotSaved'), reason(error))).finally(() => setLoading(false))
	}
	const onSave = () => change(Api._put('siterules', { site, title, description }))
	const onReset = () => change(Api._del('siterules', { site }))

	if (!rule)
		return (
			<ScrollForm>
				{failed ? (
					<Form>
						<Error message={reason(failed)} />
					</Form>
				) : null}
			</ScrollForm>
		)

	return (
		<ScrollForm>
			<Format
				key={`title ${shown}`}
				label={t.s('title')}
				value={title}
				pieces={rule.pieces}
				disabled={loading}
				onChange={setTitle}
			/>
			<Format
				key={`description ${shown}`}
				label={t.s('description')}
				value={description}
				pieces={rule.pieces}
				disabled={loading}
				onChange={setDescription}
			/>

			<FormSection>
				<SectionText>{t.s('preview')}</SectionText>
			</FormSection>
			<Form>
				<Preview accessibilityLiveRegion='polite'>
					{preview?.failed ? (
						<PreviewDescription>{t.s('previewError')}</PreviewDescription>
					) : (
						<>
							<ItemTitle>{preview?.title}</ItemTitle>
							<PreviewDescription>{preview?.description}</PreviewDescription>
						</>
					)}
				</Preview>
			</Form>

			<Info>
				<SectionText>{t.s('siteRuleEmptyInfo')}</SectionText>
			</Info>
			<Info>
				<SectionText>{t.s('siteRuleNoteInfo')}</SectionText>
			</Info>

			<Buttons vertical>
				<Button
					bold
					background='color.accent'
					disabled={loading || !valid || !edited}
					onPress={onSave}
					title={t.s('save')}
				/>
				<Button disabled={loading || !(rule.changed || edited)} onPress={onReset} title={t.s('siteRuleReset')} />
			</Buttons>
		</ScrollForm>
	)
}

SettingsSiteRule.propTypes = {
	route: PropTypes.shape({
		params: PropTypes.shape({
			site: PropTypes.string.isRequired,
			name: PropTypes.string.isRequired,
		}).isRequired,
	}),
}

SettingsSiteRule.options = ({ route: { params } }) => ({
	title: params.name,
})

export default SettingsSiteRule
