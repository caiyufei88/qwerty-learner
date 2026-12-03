import config from './playwright.mainline.config'

export default {
  ...config,
  use: {
    ...config.use,
    channel: 'chrome',
  },
}
