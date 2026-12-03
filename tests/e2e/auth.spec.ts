import { expect, test } from '@playwright/test'

test('creates a local account, keeps the session, and logs back in', async ({ page }) => {
  await page.route('**/dict.youdao.com/**', (route) => route.abort())
  await page.goto('/')

  await expect(page.getByRole('heading', { name: '欢迎回来' })).toBeVisible()
  await expect(page.getByRole('img', { name: '花园里的小猫' })).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0)
  await expect(page.getByRole('link', { name: '创建账户', exact: true })).toBeVisible()
  await page.getByRole('link', { name: '创建账户', exact: true }).click()
  await expect(page.getByRole('link', { name: '返回登录', exact: true })).toBeVisible()
  await page.getByLabel('用户名').fill('小明')
  await page.getByLabel('密码', { exact: true }).fill('word1234')
  await page.getByLabel('确认密码').fill('word1234')
  await page.getByRole('button', { name: '创建账户并进入' }).click()

  const sidebar = page.getByRole('navigation', { name: '任务栏' })
  await expect(sidebar).toBeVisible()
  await expect(page.getByText('小明', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByText('小明', { exact: true })).toBeVisible()

  const accounts = await page.evaluate(() => JSON.parse(localStorage.getItem('qwerty-learner-accounts') ?? '[]'))
  expect(accounts).toHaveLength(1)
  expect(accounts[0].passwordHash).toMatch(/^[a-f0-9]{64}$/)
  expect(accounts[0].passwordHash).not.toBe('word1234')
  expect(JSON.stringify(accounts[0])).not.toContain('"password"')

  await page.getByRole('button', { name: '退出登录', exact: true }).click()
  await expect(page.getByRole('heading', { name: '欢迎回来' })).toBeVisible()
  await page.getByLabel('用户名').fill('小明')
  await page.getByLabel('密码', { exact: true }).fill('wrong-password')
  await page.getByRole('button', { name: '登录并开始' }).click()
  await expect(page.getByRole('alert')).toHaveText('用户名或密码不正确')

  await page.getByLabel('密码', { exact: true }).fill('word1234')
  await page.getByRole('button', { name: '登录并开始' }).click()
  await expect(page.getByText('小明', { exact: true })).toBeVisible()
})

test('validates registration details before creating an account', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: '创建账户', exact: true }).click()
  await page.getByLabel('用户名').fill('小雨')
  await page.getByLabel('密码', { exact: true }).fill('word1234')
  await page.getByLabel('确认密码').fill('word5678')
  await page.getByRole('button', { name: '创建账户并进入' }).click()
  await expect(page.getByRole('alert')).toHaveText('两次输入的密码不一致')

  await page.getByLabel('确认密码').fill('word1234')
  await page.getByRole('button', { name: '创建账户并进入' }).click()
  await expect(page.getByText('小雨', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: '退出登录', exact: true }).click()

  await page.getByRole('link', { name: '创建账户', exact: true }).click()
  await page.getByLabel('用户名').fill('小雨')
  await page.getByLabel('密码', { exact: true }).fill('word1234')
  await page.getByLabel('确认密码').fill('word1234')
  await page.getByRole('button', { name: '创建账户并进入' }).click()
  await expect(page.getByRole('alert')).toHaveText('这个名字已经被使用了，请换一个')
})
