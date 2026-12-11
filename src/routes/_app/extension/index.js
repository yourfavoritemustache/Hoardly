import useExternalLinks from './useExternalLinks'
import useCloseSidepanel from './useCloseSidepanel'

export default function AppExtension({ children }) {
	useExternalLinks()
	useCloseSidepanel()

	return children
}
