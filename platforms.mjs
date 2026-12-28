// Current public release channels. The archived all-in-one changelog has its own feed.
const project = name => `https://github.com/starlit-tv/starlit-${name}`;
export const DESKTOP = project('desktop');
export const MOBILE = project('mobile');
export const TV = project('tv');
export const DESKTOP_DOWNLOAD = `${DESKTOP}/releases/latest`;
export const MOBILE_DOWNLOAD = `${MOBILE}/releases/latest`;
export const TV_PREVIEWS = `${TV}/releases`;
