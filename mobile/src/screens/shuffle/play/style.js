import styled from 'styled-components/native'

export const Page = styled.View`
	overflow: hidden;
`

export const Content = styled.View`
	flex: 1;
`

export const Over = styled.View`
	position: absolute;
	top: 0;
	bottom: 0;
	left: 0;
	right: 0;
	${({ theme, opaque }) => (opaque ? `background: ${theme.background.regular};` : '')}
`

export const Info = styled.View`
	height: 52px;
	justify-content: center;
	padding: 0 ${({ theme }) => theme.padding.medium}px;
	background: ${({ theme }) => theme.background.regular};
`
