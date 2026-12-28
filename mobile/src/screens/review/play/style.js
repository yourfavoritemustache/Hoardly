import styled from 'styled-components/native'
import { StyleSheet } from 'react-native'
import Animated from 'react-native-reanimated'

export const Deck = styled.View`
	flex: 1;
	overflow: hidden;
`

// Takes the taps outside the menu
export const Backdrop = styled.Pressable`
	position: absolute;
	top: 0;
	bottom: 0;
	left: 0;
	right: 0;
`

export const MenuBar = styled.View`
	position: absolute;
	bottom: ${({ theme }) => theme.padding.small}px;
	align-self: center;
	flex-direction: row;
	gap: ${({ theme }) => theme.padding.medium}px;
	padding: ${({ theme }) => theme.padding.small}px ${({ theme }) => theme.padding.medium}px;
	border-radius: ${({ theme }) => theme.padding.medium}px;
	border-width: ${StyleSheet.hairlineWidth}px;
	border-color: ${({ theme }) => theme.color.border};
	background: ${({ theme }) => theme.background.regular};
	elevation: 5;
`

export const CardView = styled(Animated.View)`
	position: absolute;
	top: ${({ theme }) => theme.padding.medium}px;
	bottom: ${({ theme }) => theme.padding.medium}px;
	left: ${({ theme }) => theme.padding.medium}px;
	right: ${({ theme }) => theme.padding.medium}px;
	border-radius: ${({ theme }) => theme.padding.medium}px;
	border-width: ${StyleSheet.hairlineWidth}px;
	border-color: ${({ theme }) => theme.color.border};
	background: ${({ theme }) => theme.background.alternative};
	overflow: hidden;
`

export const Info = styled.View`
	flex: 1;
	padding: ${({ theme }) => theme.padding.medium}px;
	gap: ${({ theme }) => theme.padding.small}px;
`

export const Title = styled.Text`
	font-size: ${({ theme }) => theme.fontSize.h1}px;
	color: ${({ theme }) => theme.text.regular};
`

export const Sub = styled.Text`
	font-size: ${({ theme }) => theme.fontSize.secondary}px;
	color: ${({ theme }) => theme.text.secondary};
`

// Tells what letting go will do, on the side the card moves away from
export const Stamp = styled(Animated.View)`
	position: absolute;
	top: ${({ theme }) => theme.padding.large}px;
	${({ left }) => (left ? 'left' : 'right')}: ${({ theme }) => theme.padding.large}px;
	padding: ${({ theme }) => theme.padding.small}px ${({ theme }) => theme.padding.medium}px;
	border-width: 3px;
	border-radius: ${({ theme }) => theme.padding.small}px;
	border-color: ${({ theme, color }) => theme.color[color]};
	background: ${({ theme }) => theme.background.regular};
	opacity: 0;
`

export const StampText = styled.Text`
	font-size: ${({ theme }) => theme.fontSize.h1}px;
	font-weight: bold;
	color: ${({ theme, color }) => theme.color[color]};
`
