import styled from 'styled-components/native'
import { Touchable } from 'react-native-gesture-handler'
import { itemHeight } from '../config'

export const Container = styled.View`
	flex: 0.2;
`

export const Press = styled(Touchable).attrs({ androidRipple: {} })`
	flex: 1;
	align-items: center;
	justify-content: center;
	height: ${itemHeight}px;
`
