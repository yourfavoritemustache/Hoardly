import browser from 'webextension-polyfill'
import config from '~config'

async function onCommand(command, tab) {
	switch (command) {
		case 'open_raindrop_web':
			return browser.tabs.create({
				url: config.links.app.index,
				active: true,
			})

		case 'execute_side_panel': {
			//no tab for global shortcuts and in Dia; an await before open() drops the user gesture
			const windowId = tab?.windowId ?? browser.windows.WINDOW_ID_CURRENT
			await browser.sidePanel.open({ windowId })
			//hack to toggle sidepanel
			try {
				await browser.runtime.sendMessage('closeSidePanel')
			} catch {}
			return
		}
	}
}

export default function () {
	browser.commands.onCommand.removeListener(onCommand)
	browser.commands.onCommand.addListener(onCommand)
}
