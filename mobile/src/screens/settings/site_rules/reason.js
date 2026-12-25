import t from 't'

// Why a request failed, for the user: status 0 means the server never answered
export default (error) => (error?.status === 0 ? t.s('offlineNoConnection') : error?.message)
