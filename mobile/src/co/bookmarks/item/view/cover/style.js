import { PixelRatio } from 'react-native'
import styled from 'styled-components/native'
import { ActivityIndicator } from 'co/native'
import { coverSource } from 'modules/offline'

//image
var _dpr
const getDPR = function () {
	if (!_dpr) _dpr = Math.max(2, Math.ceil(PixelRatio.get()))
	return _dpr
}

const defaultSource = {
	light: require('./defaultSource.light.png'),
	dark: require('./defaultSource.dark.png'),
}

// Hoardly has no Raindrop image proxy (thumbs, screenshots): the cover URL is loaded as is, or the copy downloaded for
// offline use
export const Image = styled.Image.attrs(({ src, theme }) => {
	if (src)
		return {
			src: undefined,
			source: {
				uri: coverSource(src),
				scale: getDPR(),
			},
			resizeMethod: 'resize',
			//defaultSource: defaultSource[theme.dark ? 'dark' : 'light'],
			fadeDuration: 0,
		}

	return {
		//defaultSource,
		src: 'about:blank',
	}
})`
	width: ${({ width }) => (width ? width + 'px' : 'auto')};
	height: ${({ height }) => (height ? height + 'px' : 'auto')};
	border-radius: 4px;
`

//loading
export const LoadingWrap = styled(ActivityIndicator)`
	position: absolute;
	z-index: 1;
	left: 0;
	right: 0;
	bottom: 0;
	top: 0;
`
