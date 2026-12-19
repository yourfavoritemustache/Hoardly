import styled from 'styled-components/native'
import { Touchable } from 'react-native-gesture-handler'

export const Tap = styled(Touchable).attrs({ activeOpacity: 0.2 })`
	align-items: flex-start;
	justify-content: flex-start;
`

// Stands in for a missing cover, the size of one, so the spot to tap stays visible
export const Placeholder = styled.View`
	width: ${({ width }) => width}px;
	height: ${({ height }) => height}px;
	border-radius: 4px;
	border-width: 1px;
	border-color: ${({ theme }) => theme.color.border};
	align-items: center;
	justify-content: center;
`
