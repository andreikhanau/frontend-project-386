import { expect, test } from '@playwright/test'

test('Владелец создаёт тип, Гость записывается, второй Гость видит конфликт', async ({ page, browser }) => {
  const id = `e2e-${Date.now()}`
  const title = `Сквозной звонок ${id}`

  // Владелец создаёт тип звонка.
  await page.goto('/owner')
  await page.getByRole('textbox', { name: 'Название' }).fill(title)
  await page.getByRole('textbox', { name: 'Идентификатор' }).fill(id)
  await page.getByRole('spinbutton', { name: /Длительность/ }).fill('30')
  await page.getByRole('button', { name: 'Создать' }).click()
  await expect(page.getByText('Тип звонка создан.')).toBeVisible()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()

  // Второй Гость заранее открывает выдачу: она устареет после записи первого.
  const secondGuest = await browser.newPage()
  await secondGuest.goto(`/booking/${id}`)
  const staleSlot = secondGuest.getByRole('radio').first()
  await expect(staleSlot).toBeVisible()

  // Первый Гость выбирает тип в каталоге, первый свободный слот и записывается.
  await page.goto('/booking')
  await page.getByRole('link', { name: `Выбрать ${title}` }).click()
  await expect(page).toHaveURL(`/booking/${id}`)
  const slot = page.getByRole('radio').first()
  const start = await slot.getAttribute('value')
  expect(start).toBe(await staleSlot.getAttribute('value'))
  await slot.check()
  await page.getByRole('textbox', { name: 'Имя' }).fill('Иван')
  await page.getByRole('textbox', { name: 'Email' }).fill('ivan@example.com')
  await page.getByRole('button', { name: 'Записаться' }).click()
  await expect(page.getByRole('heading', { name: 'Вы записаны на звонок' })).toBeVisible()
  await expect(page.getByText(`${title}:`)).toBeVisible()

  // Владелец видит запись.
  await page.goto('/owner')
  const bookings = page.getByRole('region', { name: 'Предстоящие записи' })
  await expect(bookings.getByRole('heading', { name: title })).toBeVisible()
  await expect(bookings.getByText('Иван')).toBeVisible()
  await expect(bookings.getByRole('link', { name: 'ivan@example.com' })).toBeVisible()

  // Второй Гость пытается занять то же время из устаревшей выдачи.
  await staleSlot.check()
  await secondGuest.getByRole('textbox', { name: 'Имя' }).fill('Мария')
  await secondGuest.getByRole('textbox', { name: 'Email' }).fill('maria@example.com')
  await secondGuest.getByRole('button', { name: 'Записаться' }).click()
  await expect(secondGuest.getByRole('alert')).toContainText('Это время уже заняли')
  await expect(secondGuest.getByRole('textbox', { name: 'Имя' })).toHaveValue('Мария')
  await expect(secondGuest.getByRole('textbox', { name: 'Email' })).toHaveValue('maria@example.com')
  await expect(secondGuest.locator(`input[type="radio"][value="${start}"]`)).toHaveCount(0)
})
