import { test, expect } from '@playwright/test'

test('勾选和取消只影响当前项', async ({ page }) => {
  await page.goto('/')
  const first = page.getByRole('checkbox', { name: '确认修改范围' })
  const second = page.getByRole('checkbox', { name: '补充测试用例' })
  await first.check()
  await second.check()
  await first.uncheck()
  await expect(second).toBeChecked()
  await expect(page.getByRole('status')).toHaveText('已完成 1 / 4')
})

test('全部完成后可以重置', async ({ page }) => {
  await page.goto('/')
  const reset = page.getByRole('button', { name: '重置清单' })
  await expect(reset).toBeDisabled()
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await expect(page.getByRole('status')).toHaveText('已完成 4 / 4')
  await reset.click()
  await expect(page.getByRole('status')).toHaveText('已完成 0 / 4')
  await expect(page.getByRole('checkbox', { checked: true })).toHaveCount(0)
})
