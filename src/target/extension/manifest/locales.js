const fs = require('fs')
const path = require('path')

const folder = path.resolve(__dirname, '../../../assets/languages')
const _strings = {}

function s(lang, key) {
	for (const load of ['en', lang])
		if (!_strings[load]) _strings[load] = JSON.parse(fs.readFileSync(`${folder}/${load}.json`))

	return _strings[lang][key] || _strings['en'][key] || key
}

module.exports = ({ emitFile }) => {
	//supported languages
	const languages = Object.entries(JSON.parse(fs.readFileSync(`${folder}/index.json`))).map(([lang]) => lang)

	for (const lang of languages) {
		const messages = JSON.stringify(
			{
				appDesc: {
					message: s(lang, 'raindropTagline'),
					description: '',
				},
				savePage: {
					message: s(lang, 'saveLink'),
					description: '',
				},
				saveLink: {
					message: s(lang, 'extSaveLink'),
					description: '',
				},
				saveImage: {
					message: s(lang, 'extSaveImage'),
					description: '',
				},
				saveVideo: {
					message: s(lang, 'extSaveVideo'),
					description: '',
				},
				openRaindrop: {
					message: s(lang, 'extOpenWebsite'),
					description: '',
				},
				openSidePanel: {
					message: s(lang, 'extOpenSidePanel'),
					description: '',
				},
				openApp: {
					message: s(lang, 'extOpenApp'),
					description: '',
				},
				in: {
					message: s(lang, 'extInRaindrop'),
					description: '',
				},
				settings: {
					message: s(lang, 'settings'),
					description: '',
				},
			},
			null,
			2,
		)

		emitFile(`_locales/${lang}/messages.json`, messages)
	}
}
