import { test, expect } from '@playwright/test'

test.describe('Practice sidebar and toolbar', () => {
  test.use({ colorScheme: 'light' })

  test.beforeEach(async ({ page }) => {
    await page.route('**/dict.youdao.com/**', (route) => route.abort())
    await page.addInitScript(() => {
      localStorage.setItem('qwerty-learner-current-user', JSON.stringify({ id: 'e2e-user', name: '测试用户' }))
      localStorage.setItem('currentDict', JSON.stringify('qi1-with-forms'))
      localStorage.setItem('randomConfig', JSON.stringify({ isOpen: false }))
      localStorage.setItem('dismissStartCardDate', JSON.stringify('2020-01-01T00:00:00.000Z'))
      localStorage.setItem('hasSeenEnhancedPromotion', 'true')
    })
    await page.goto('/')
  })

  test('opens the illustration from the toolbar and settings and both pages from the sidebar', async ({ page }) => {
    const sidebar = page.getByRole('navigation', { name: '任务栏' })
    const toolbar = page.getByRole('navigation', { name: '练习工具栏' })
    await expect(toolbar.getByRole('button', { name: /更多|设置对话框|^设置$/ })).toHaveCount(0)
    await expect(toolbar.getByRole('link', { name: /错题本|数据统计/ })).toHaveCount(0)
    await expect(toolbar.getByRole('switch', { name: '深色模式' })).toHaveCount(0)

    await page.getByRole('button', { name: '折叠任务栏' }).click()
    await sidebar.getByRole('button', { name: '设置', exact: true }).press('Enter')
    const settings = page.getByRole('dialog', { name: '设置' })
    await expect(settings.getByRole('tab', { name: '音效设置' })).toBeVisible()
    await settings.getByRole('button', { name: '关闭设置' }).click()

    await expect(sidebar.getByRole('button', { name: '指法图示' })).toHaveCount(0)
    await toolbar.getByRole('button', { name: '开始', exact: true }).click()
    await toolbar.getByRole('button', { name: '指法图示' }).press('Space')
    const illustration = page.getByRole('dialog', { name: '推荐打字指法图示' })
    await expect(illustration.getByRole('img', { name: '标准键盘的手指分工图' })).toBeVisible()
    await illustration.getByRole('button', { name: '关闭指法图示' }).press('Enter')
    await expect(illustration).toBeHidden()
    await expect(toolbar.getByRole('button', { name: '开始', exact: true })).toBeVisible()

    await sidebar.getByRole('link', { name: '错题本' }).click()
    await expect(page).toHaveURL(/\/error-book$/)
    await expect(page.getByText('点击错误单词查看详细信息', { exact: false })).toBeVisible()

    await page.goBack()
    await sidebar.getByRole('link', { name: '数据统计' }).click()
    await expect(page).toHaveURL(/\/analysis$/)
    await expect(page.getByText('暂无练习数据')).toBeVisible()
  })

  test('switches dark mode from the sidebar with mouse and keyboard', async ({ page }) => {
    const theme = page.getByRole('navigation', { name: '任务栏' }).getByRole('switch', { name: '深色模式' })
    await expect(theme).toHaveAttribute('aria-checked', 'false')
    await theme.click()
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    await expect(theme).toHaveAttribute('aria-checked', 'true')

    await theme.press('Space')
    await expect(theme).toHaveAttribute('aria-checked', 'false')
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
    await theme.press('Enter')
    await expect(theme).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByRole('button', { name: '开始', exact: true })).toBeVisible()
  })

  test('keeps the toolbar compact when skip appears at a narrow desktop width', async ({ page }) => {
    await page.setViewportSize({ width: 620, height: 850 })
    const toolbar = page.getByRole('navigation', { name: '练习工具栏' })
    const start = toolbar.getByRole('button', { name: '开始', exact: true })
    const skip = toolbar.getByRole('button', { name: '下一词', exact: true })
    await expect(toolbar.getByRole('link', { name: '七年级上（含词形）' })).toBeVisible()
    await expect(skip).toHaveCount(0)
    const compactHeight = 68
    await expect(toolbar).toHaveCSS('height', `${compactHeight}px`)

    await start.click()
    await page.mouse.move(0, 780)
    const input = page.getByRole('group', { name: '单词输入' })
    for (let attempt = 0; attempt < 4; attempt++) {
      await page.keyboard.press('z')
      await expect(input).toHaveText('z')
      await expect(input).toHaveText('')
    }
    await expect(skip).toBeVisible()
    await expect(toolbar).toHaveCSS('height', `${compactHeight}px`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(620)
  })
})
