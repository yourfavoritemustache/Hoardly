import s from './index.module.styl'
import React, { useEffect, useState } from 'react'
import t from '~t'
import { Link, Navigate, useParams } from 'react-router-dom'
import Api from '~data/modules/api'
import { unknownPiece } from '~data/helpers/bookmarks/siteRules'

import { Helmet } from 'react-helmet'
import { Header } from '~co/screen/splitview/main'
import { FirstAction, Title } from '~co/common/header'
import { Layout, Label, SubLabel, Buttons } from '~co/common/form'
import Button from '~co/common/button'
import Icon from '~co/common/icon'
import { Error } from '~co/overlay/dialog'
import Format from './format'

// The title and description formats of one Site's rule, with a preview the server makes as it does a Bookmark's
export default function SettingsSiteRule() {
	const { site } = useParams()
	const [rules, setRules] = useState(null)
	const [title, setTitle] = useState('')
	const [description, setDescription] = useState('')
	const [preview, setPreview] = useState(null)
	const [loading, setLoading] = useState(false)

	const load = (call) => {
		setLoading(true)
		return call
			.then(({ items }) => {
				const rule = items.find((r) => r.site == site)
				setRules(items)
				setTitle(rule?.title || '')
				setDescription(rule?.description || '')
			}, Error)
			.finally(() => setLoading(false))
	}
	useEffect(() => {
		load(Api._get('siterules'))
	}, [site])

	const rule = rules?.find((r) => r.site == site)
	const valid = !!rule && ![title, description].some((format) => unknownPiece(format, rule.pieces))
	const edited = !!rule && (title != rule.title || description != rule.description)

	// Asks for the preview once typing pauses; an answer to an earlier text is dropped
	useEffect(() => {
		if (!valid) return
		let current = true
		const show = (item) => current && setPreview(item)
		const timer = setTimeout(
			() =>
				Api._post('siterules/preview', { site, title, description }).then(
					({ item }) => show(item),
					() => show({ failed: true }),
				),
			200,
		)
		return () => {
			current = false
			clearTimeout(timer)
		}
	}, [valid, site, title, description])

	const onSubmit = (e) => {
		e.preventDefault()
		if (valid && edited && !loading) load(Api._put('siterules', { site, title, description }))
	}
	const onReset = () => load(Api._del('siterules', { site }))

	if (rules && !rule) return <Navigate replace to='/settings/site-rules' />

	return (
		<>
			<Helmet>
				<title>{rule?.name || t.s('siteRules')}</title>
			</Helmet>
			<Header data-fancy>
				<FirstAction>
					<Button as={Link} to='/settings/site-rules' title={t.s('back')}>
						<Icon name='back' />
					</Button>
				</FirstAction>
				<Title>{rule?.name || t.s('siteRules')}</Title>
			</Header>

			{rule && (
				<form onSubmit={onSubmit}>
					<Layout>
						<Format label={t.s('title')} value={title} pieces={rule.pieces} disabled={loading} onChange={setTitle} />
						<Format
							label={t.s('description')}
							value={description}
							pieces={rule.pieces}
							disabled={loading}
							onChange={setDescription}
						/>

						<Label>{t.s('preview')}</Label>
						<div className={s.preview} aria-live='polite'>
							{preview?.failed ? (
								t.s('previewError')
							) : (
								<>
									<div className={s.previewTitle}>{preview?.title}&nbsp;</div>
									<div className={s.previewDescription}>{preview?.description}&nbsp;</div>
								</>
							)}
						</div>

						<SubLabel>{t.s('siteRuleEmptyInfo')}</SubLabel>
						<SubLabel>{t.s('siteRuleNoteInfo')}</SubLabel>

						<Buttons>
							<Button variant='outline' disabled={loading || !(rule.changed || edited)} onClick={onReset}>
								{t.s('siteRuleReset')}
							</Button>
							<Button
								as='input'
								type='submit'
								variant='primary'
								disabled={loading || !valid || !edited}
								value={t.s('save')}
							/>
						</Buttons>
					</Layout>
				</form>
			)}
		</>
	)
}
