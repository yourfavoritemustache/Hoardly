import { StyleSheet } from 'react-native'
import styled from 'styled-components/native'
import { Touchable } from 'react-native-gesture-handler'

export const Info = styled.View`
	padding: 0 ${({ theme }) => theme.padding.medium}px ${({ theme }) => theme.padding.medium}px;
`

export const Problem = styled.Text`
	padding: 0 ${({ theme }) => theme.padding.medium}px ${({ theme }) => theme.padding.medium}px;
	font-size: ${({ theme }) => theme.fontSize.secondary}px;
	color: ${({ theme }) => theme.color.danger};
`

export const Pieces = styled.View`
	flex-direction: row;
	flex-wrap: wrap;
	gap: ${({ theme }) => theme.padding.small}px;
	padding: 0 ${({ theme }) => theme.padding.medium}px ${({ theme }) => theme.padding.medium}px;
`

export const Piece = styled(Touchable).attrs({ activeOpacity: 0.2 })`
	height: ${({ theme }) => theme.height.button}px;
	justify-content: center;
	padding: 0 ${({ theme }) => theme.padding.medium}px;
	border-width: ${StyleSheet.hairlineWidth}px;
	border-color: ${({ theme }) => theme.color.border};
	border-radius: ${({ theme }) => theme.padding.medium}px;
`

// Written as in the format: a piece's case matters
export const PieceText = styled.Text`
	font-size: ${({ theme }) => theme.fontSize.primary}px;
	color: ${({ theme }) => theme.color.accent};
`

export const Preview = styled.View`
	padding: ${({ theme }) => theme.padding.medium}px;
	gap: ${({ theme }) => theme.padding.micro}px;
`

export const PreviewDescription = styled.Text`
	font-size: ${({ theme }) => theme.fontSize.secondary}px;
	color: ${({ theme }) => theme.text.secondary};
`
