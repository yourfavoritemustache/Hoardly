import s from './view.module.styl'
import React from 'react'
import size from './size'
import Icon from '~co/common/icon'
import Preloader from '~co/common/preloader'

// Covers and favicons are hotlinked from the page's site. With no cover, a grid shows a plain card and the other
// views the favicon; with no favicon, a globe.
export default class BookmarkItemCover extends React.PureComponent {
	static defaultProps = {
		cover: '',
		favicon: '',
		link: '', //required
		view: 'list',
		indicator: false,
	}

	state = {
		loaded: this.props.indicator ? false : true,
	}

	onImageLoadStart = () => this.setState({ loaded: false })

	onImageLoadSuccess = () => this.setState({ loaded: true })

	renderImage = () => {
		const { cover, favicon, view, link, domain, coverSize, indicator, ...etc } = this.props
		const { width, height, ar } = size(view, coverSize) //use height only for img element
		const grid = view == 'grid' || view == 'masonry'
		const hasCover = view != 'simple' && cover && cover != '<screenshot>'
		const uri = hasCover ? cover : grid ? '' : favicon

		if (!uri)
			return grid ? null : (
				<span className={s.globe} style={{ width, height }}>
					<Icon name='globe' />
				</span>
			)

		return (
			<img
				tabIndex='-1'
				className={s.image + (hasCover ? '' : ' ' + s.favicon)}
				data-ar={ar}
				width={width}
				height={height}
				alt=' '
				{...etc}
				src={uri}
				// Sites that block hotlinking usually let a request with no referrer through
				referrerPolicy='no-referrer'
				onLoadStart={indicator ? this.onImageLoadStart : undefined}
				onLoad={indicator ? this.onImageLoadSuccess : undefined}
				onError={indicator ? this.onImageLoadSuccess : undefined}
			/>
		)
	}

	render() {
		const { className = '', view, indicator } = this.props
		const { loaded } = this.state

		return (
			<picture role='img' className={s.wrap + ' ' + s[view] + ' ' + className}>
				{this.renderImage()}
				{!loaded && indicator && (
					<div className={s.preloader}>
						<Preloader />
					</div>
				)}
			</picture>
		)
	}
}
