import t from 't'
import { ThemeProvider } from 'styled-components/native'
import { Touchable } from 'react-native-gesture-handler'

import { Wrap } from './style'
import { SectionView, SectionText } from 'co/style/section'
import Button from 'co/button'

export default function GroupView({
	title,
	hidden,
	selected,
	selectable,
	onToggle,
	onItemPress,
	onMore,
	onAdd,
	dragState,
	status,
}) {
	const theme = { sectionActive: selected }

	return (
		<ThemeProvider theme={theme}>
			<Touchable androidRipple={{}} onPress={selectable ? onItemPress : onToggle}>
				<Wrap dragState={dragState}>
					<SectionView>
						<SectionText>{title}</SectionText>

						{hidden && status != 'empty' ? (
							<Button
								icon='arrow-right-s'
								color={selected ? 'background.regular' : 'text.secondary'}
								onPress={onToggle}
							/>
						) : (
							<>
								<Button
									icon='add'
									accessibilityLabel={t.s('createNewCollection') + ' ' + title}
									color={status == 'empty' ? 'accent' : selected ? 'background.regular' : 'text.secondary'}
									onPress={onAdd}
								/>

								{status != 'empty' && (
									<Button
										icon='more'
										accessibilityLabel={t.s('more') + ' ' + title}
										color={selected ? 'background.regular' : 'text.secondary'}
										onPress={onMore}
									/>
								)}
							</>
						)}
					</SectionView>
				</Wrap>
			</Touchable>
		</ThemeProvider>
	)
}
