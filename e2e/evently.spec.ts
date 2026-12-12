
import { expect, Page, test } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = path.resolve(__dirname, '../docs/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin.e2e@evently.local';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'AdminPass!2027';

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
  });
  expect(overflow, `Horizontal overflow detected on ${label}`).toBe(false);
}

async function registerFreshUser(
  page: Page,
  prefix: string,
): Promise<{
  email: string;
  password: string;
}> {
  const email = `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1000)}@evently.local`;
  const password = 'SecurePass!2027';

  await page.goto('/auth?mode=signup');
  await page.getByLabel(/full name/i).fill('Aarav Mehta');
  await page.getByLabel(/email address/i).fill(email);
  await page.getByLabel(/^password$/i).fill(password);
  await page.getByLabel(/confirm password/i).fill(password);
  await page.getByRole('button', { name: /create account/i }).click();
  await expect(page).toHaveURL('/');
  return { email, password };
}

test.describe('EVENTLY Full-Stack E2E Suites', () => {
  const consoleErrors: string[] = [];

  test.beforeEach(async ({ page }) => {
    consoleErrors.length = 0;

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });
  });

  test.afterEach(() => {
    const fatalErrors = consoleErrors.filter(
      (msg) =>
        !msg.includes('Failed to load resource') &&
        !msg.includes('ERR_NAME_NOT_RESOLVED') &&
        !msg.includes('downloadable font: download failed'),
    );

    expect(fatalErrors, `Unexpected console errors: ${fatalErrors.join('; ')}`).toEqual([]);
  });

  test('public discovery, search filtering, and responsive home layout', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('article').first()).toBeVisible();
    await assertNoHorizontalOverflow(page, 'home-desktop');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'home-desktop.png'), fullPage: false });

    await page.goto('/search');
    await expect(page.locator('article').first()).toBeVisible();
    await assertNoHorizontalOverflow(page, 'search-desktop');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'search-desktop.png'),
      fullPage: false,
    });

    const searchResponsePromise = page.waitForResponse(
      (res) => res.url().includes('/api/v1/events/search') && res.url().includes('q=Mumbai'),
    );

    await page.getByPlaceholder(/search event/i).fill('Mumbai');
    await searchResponsePromise;
    await expect(page.locator('article').first()).toBeVisible();

    // Mobile home check (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.locator('article').first()).toBeVisible();
    await assertNoHorizontalOverflow(page, 'home-mobile');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'home-mobile.png'), fullPage: false });
  });

  test('user registration, login round-trip, and admin route access denial', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto('/auth?mode=signup');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'auth-desktop.png'), fullPage: false });

    const { email, password } = await registerFreshUser(page, 'authflow');

    // Normal user must be redirected away from /admin
    await page.goto('/admin');
    await expect(page).toHaveURL('/');

    // Log out and log back in with the newly registered account
    await page.request.post('/api/v1/auth/logout');
    await page.goto('/auth');
    await page.getByLabel(/email address/i).fill(email);
    await page.getByLabel(/^password$/i).fill(password);
    await page.getByRole('button', { name: /log in/i }).click();
    await expect(page).toHaveURL('/');

    // Confirm authenticated access to /bookings
    await page.goto('/bookings');
    await expect(page.getByRole('heading', { name: /my bookings/i })).toBeVisible();
  });

  test('ticket booking, reload-safe confirmation, My Bookings, and cancellation restoring seats', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await registerFreshUser(page, 'bookflow');

    await page.goto('/search');
    await page.locator('article a').first().click();
    await expect(page).toHaveURL(/\/events\/[a-f0-9]+/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const eventUrl = page.url();

    await assertNoHorizontalOverflow(page, 'event-details-desktop');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'event-details-desktop.png'),
      fullPage: false,
    });

    const seatsLocator = page.locator('aside').locator('p.font-mono').first();
    const initialSeats = Number((await seatsLocator.textContent())?.trim() || '0');
    expect(initialSeats).toBeGreaterThan(2);

    // Book 2 tickets
    await page.getByRole('button', { name: /increase tickets/i }).click();
    await page.getByRole('button', { name: /confirm booking/i }).click();

    await expect(page).toHaveURL(/\/bookings\/[a-f0-9]+\/confirmation/);

    const bookingRef = (await page.getByTestId('booking-reference').textContent())?.trim() || '';
    expect(bookingRef).toMatch(/^EVT-/);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'booking-confirmation-desktop.png'),
      fullPage: false,
    });

    // Reload confirmation page to verify backend persistence
    await page.reload();
    await expect(page.getByTestId('booking-reference')).toHaveText(bookingRef);

    // Verify seats decremented by 2
    await page.goto(eventUrl);
    await expect(seatsLocator).toHaveText(String(initialSeats - 2));

    // View My Bookings & cancel
    await page.goto('/bookings');
    await expect(page.getByText(bookingRef)).toBeVisible();
    await assertNoHorizontalOverflow(page, 'my-bookings-desktop');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'my-bookings-desktop.png'),
      fullPage: false,
    });

    await page.getByRole('button', { name: /cancel booking/i }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: /confirm cancellation/i }).click();

    await page.getByRole('tab', { name: /cancelled/i }).click();
    await expect(page.getByText(bookingRef)).toBeVisible();

    // Verify seats restored and capture mobile event details screenshot
    await page.goto(eventUrl);
    await expect(seatsLocator).toHaveText(String(initialSeats));

    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 'event-details-mobile');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'event-details-mobile.png'),
      fullPage: false,
    });
  });

  test('admin event lifecycle (create, edit, add seats, archive) and mobile admin view', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto('/auth');
    await page.getByLabel(/email address/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/^password$/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /log in/i }).click();
    await expect(page).toHaveURL('/admin');

    await expect(page.getByRole('heading', { name: /event management/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, 'admin-desktop');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-desktop.png'),
      fullPage: false,
    });

    // Create event
    const createdTitle = `E2E Nocturne Gala ${Date.now()}`;

    await page.getByRole('button', { name: /create event/i }).first().click();
    await page.getByLabel(/event name/i).fill(createdTitle);
    await page.getByLabel(/artist/i).fill('Nikhil D’Souza');
    await page.getByLabel(/venue/i).fill('Royal Opera House');
    await page.getByLabel(/city/i).fill('Mumbai');
    await page.getByLabel(/ticket price/i).fill('1800');
    await page.getByLabel(/total seats/i).fill('120');
    await page
      .getByLabel(/description/i)
      .fill('An exclusive midnight editorial showcase created during E2E verification.');

    await page
      .getByRole('dialog')
      .getByRole('button', { name: /create event/i })
      .click();

    await expect(page.getByRole('link', { name: createdTitle })).toBeVisible();

    // Edit event metadata
    await page.getByRole('button', { name: `Edit ${createdTitle}` }).click();

    const updatedTitle = `${createdTitle} (Updated)`;
    await page.getByLabel(/event name/i).fill(updatedTitle);
    await page.getByRole('button', { name: /save changes/i }).click();
    await expect(page.getByRole('link', { name: updatedTitle })).toBeVisible();

    // Add seats atomically
    await page.getByRole('button', { name: `Add seats to ${updatedTitle}` }).click();
    await page.getByLabel(/additional seats/i).fill('30');
    await expect(page.getByText(/120 → 150/).first()).toBeVisible();
    await page.getByRole('button', { name: /confirm seat addition/i }).click();
    await expect(page.getByText('150 / 150').first()).toBeVisible();

    // Archive eligible event
    await page.getByRole('button', { name: `Archive ${updatedTitle}` }).click();

    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /archive event/i })
      .click();

    await expect(page.getByText('Archived').first()).toBeVisible();

    // Mobile admin verification (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 'admin-mobile');

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-mobile.png'),
      fullPage: false,
    });
  });
});
