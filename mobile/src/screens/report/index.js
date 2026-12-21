import t from 't'
import { useState } from 'react'
import { Dimensions, Linking, Platform } from 'react-native'
import supabase from 'data/modules/supabase'
import { submitBugReport } from 'data/modules/bugReport'

import Header from 'co/navigation/header'
import { ScrollForm, Form, Input } from 'co/form'
import Goto from 'co/goto'
import { Error, Info } from 'co/alert'

// Where the report comes from: the screen the + button was on, and the phone
function context(page) {
	const { Release, Manufacturer, Model } = Platform.constants ?? {}
	const { width, height } = Dimensions.get('window')
	return {
		platform: 'Android',
		page,
		appVersion: process.env.APP_VERSION,
		os: Release && `Android ${Release}`,
		device: [Manufacturer, Model].filter(Boolean).join(' '),
		window: `${Math.round(width)}x${Math.round(height)}`,
	}
}

// Report a problem: files a GitHub issue through the create-issue Edge Function
function Report({ route: { params = {} }, navigation }) {
	const [title, setTitle] = useState('')
	const [description, setDescription] = useState('')
	const [busy, setBusy] = useState(false)
	const [failed, setFailed] = useState(false)
	const [issue, setIssue] = useState(null)

	const onSend = async () => {
		if (busy || !title.trim()) return
		setBusy(true)
		setFailed(false)
		try {
			setIssue(
				await submitBugReport(
					(name, opts) => supabase.functions.invoke(name, opts),
					{ title, description },
					context(params.page),
				),
			)
		} catch {
			setFailed(true)
		} finally {
			setBusy(false)
		}
	}

	if (issue)
		return (
			<ScrollForm>
				<Header.Buttons>
					<Header.Button title={t.s('done')} bold onPress={navigation.goBack} />
				</Header.Buttons>

				<Form>
					<Info message={t.format('reportFiled', issue.number)} />
				</Form>
				<Form>
					<Goto last icon='external-link' action='' label={t.s('open')} onPress={() => Linking.openURL(issue.url)} />
				</Form>
			</ScrollForm>
		)

	const disabled = !title.trim() || busy

	return (
		<ScrollForm>
			<Header.Buttons left>
				<Header.Cancel onPress={navigation.goBack} />
			</Header.Buttons>

			<Header.Buttons disabled={disabled}>
				<Header.Button title={t.s('send')} disabled={disabled} bold onPress={onSend} />
			</Header.Buttons>

			<Form>
				<Input
					autoFocus
					maxLength={200}
					editable={!busy}
					value={title}
					placeholder={t.s('reportTitle')}
					returnKeyType='next'
					onChangeText={setTitle}
				/>
				<Input
					last
					multiline
					maxLength={5000}
					editable={!busy}
					value={description}
					placeholder={t.s('reportDescription')}
					onChangeText={setDescription}
				/>
			</Form>

			{failed && (
				<Form>
					<Error message={t.s('reportError')} />
				</Form>
			)}
		</ScrollForm>
	)
}

Report.options = {
	title: t.s('reportProblem'),
}

export default Report
