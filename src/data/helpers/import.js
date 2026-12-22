import { isGroupId, getGroup } from './collections'

// An import file's folders in order, each with its path (its index at each level) and label ("Parent / Child");
// an excluded folder's subfolders are left out, Unsorted's untitled one is labelled unsorted
export const folderRows = (items, unsorted, parent = { path: [], label: '' }) =>
	items.flatMap((folder, i) => {
		const path = [...parent.path, i]
		const label = parent.label + (folder.title || unsorted)
		return [
			{ path, folder, label },
			...(folder.exclude ? [] : folderRows(folder.folders || [], unsorted, { path, label: label + ' / ' })),
		]
	})

// The Collections an import can save into
export const writableCollections = (items) =>
	Object.values(items).filter(({ _id, access }) => _id > 0 && access?.level >= 3)

// A top-level folder's to: a Group's _id ('g1') or, above 0, an existing Collection's (merged into)
export const isMergeTarget = (to) => to > 0

// The title of a top-level folder's target: a Group or a Collection; undefined when none is chosen
export const targetTitle = ({ groups, items }, to) =>
	!to ? undefined : isGroupId(to) ? getGroup(groups, to).title : items[to]?.title
