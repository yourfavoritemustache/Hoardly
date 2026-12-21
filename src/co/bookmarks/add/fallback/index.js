import React, { useState } from 'react'
import { PropTypes } from 'prop-types'
import t from '~t'

import { ButtonsGroup } from '~co/common/button'
import { More, Menu, MenuItem } from '~co/overlay/popover'
import Icon from '~co/common/icon'
import BugReport from '~co/bugReport'
import Link from './link'
import File from './file'

function BookmarksAdd(props) {
	// Outside the menu, which unmounts as it closes
	const [report, setReport] = useState(false)

	return (
		<>
			<ButtonsGroup>
				<Link {...props} />

				<More variant='primary'>
					<Menu>
						<File {...props} />
						<MenuItem onClick={() => setReport(true)}>
							<Icon name='help' />
							{t.s('reportProblem')}
						</MenuItem>
					</Menu>
				</More>
			</ButtonsGroup>

			{report && <BugReport onClose={() => setReport(false)} />}
		</>
	)
}

BookmarksAdd.propTypes = {
	spaceId: PropTypes.any,
	onEdit: PropTypes.func,
}

export default BookmarksAdd
