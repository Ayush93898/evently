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

test.describe('EVENTLY Full-Stack E2E Journeys & Visual Verification', () => {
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

  test('executes complete user registration, discovery, booking, cancellation, and admin CRUD lifecycle', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // 1. Explore Homepage (Desktop)
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('article').first()).toBeVisible();
    await assertNoHorizontalOverflow(page, 'home-desktop');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'home-desktop.png'), fullPage: false });

    // 2. Search and combined filters
    await page.goto('/search');
    await expect(page.locator('article').first()).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'search-desktop.png'),
      fullPage: false,
    });
    const searchInput = page.getByPlaceholder(/search event/i);
    await searchInput.fill('Mumbai');
    await page.waitForTimeout(400);
    await expect(page.locator('article').first()).toBeVisible();
    await assertNoHorizontalOverflow(page, 'search-desktop');

    // 3. Register a new account
    const userEmail = `aarav.e2e.${Date.now()}@evently.local`;
    const userPass = 'SecurePass!2027';

    await page.goto('/auth?mode=signup');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'auth-desktop.png'),
      fullPage: false,
    });
    await page.getByLabel(/full name/i).fill('Aarav Mehta');
    await page.getByLabel(/email address/i).fill(userEmail);
    await page.getByLabel(/^password$/i).fill(userPass);
    await page.getByLabel(/confirm password/i).fill(userPass);
    await page.getByRole('button', { name: /create account/i }).click();
    await expect(page).toHaveURL('/');

    // 4. Verify normal user is denied access to /admin
    await page.goto('/admin');
    await expect(page).toHaveURL('/');

    // 5. Open Event Details page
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

    // Capture initial available seats
    const initialSeatsText = await page
      .locator('aside')
      .locator('p.font-mono')
      .first()
      .textContent();
    const initialSeats = Number(initialSeatsText?.trim() || '0');
    expect(initialSeats).toBeGreaterThan(2);

    // 6. Book 2 tickets
    await page.getByRole('button', { name: /increase tickets/i }).click();
    await page.getByRole('button', { name: /confirm booking/i }).click();

    // 7. Verify Booking Confirmation page & reload persistence
    await expect(page).toHaveURL(/\/bookings\/[a-f0-9]+\/confirmation/);
    const bookingRef = (await page.getByTestId('booking-reference').textContent())?.trim() || '';
    expect(bookingRef).toMatch(/^EVT-/);
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'booking-confirmation-desktop.png'),
      fullPage: false,
    });

    // Reload confirmation page to verify persistence from backend
    await page.reload();
    await expect(page.getByTestId('booking-reference')).toHaveText(bookingRef);

    // Verify seats decremented on event page
    await page.goto(eventUrl);
    const afterBookSeatsText = await page
      .locator('aside')
      .locator('p.font-mono')
      .first()
      .textContent();
    expect(Number(afterBookSeatsText?.trim())).toBe(initialSeats - 2);

    // 8. View My Bookings
    await page.goto('/bookings');
    await expect(page.getByText(bookingRef)).toBeVisible();
    await assertNoHorizontalOverflow(page, 'my-bookings-desktop');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'my-bookings-desktop.png'),
      fullPage: false,
    });

    // 9. Cancel booking via confirmation modal
    await page.getByRole('button', { name: /cancel booking/i }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('button', { name: /confirm cancellation/i }).click();

    // 10. Verify Cancelled tab & restored seat availability
    await page.getByRole('tab', { name: /cancelled/i }).click();
    await expect(page.getByText(bookingRef)).toBeVisible();

    await page.goto(eventUrl);
    const afterCancelSeatsText = await page
      .locator('aside')
      .locator('p.font-mono')
      .first()
      .textContent();
    expect(Number(afterCancelSeatsText?.trim())).toBe(initialSeats);

    // 11. Log out & log in as seeded Admin
    await page.request.post('/api/v1/auth/logout');
    await page.goto('/auth');
    await page.getByLabel(/email address/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/^password$/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /log in/i }).click();
    await expect(page).toHaveURL('/admin');

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /event management/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, 'admin-desktop');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-desktop.png'),
      fullPage: false,
    });

    // 12. Admin Create Event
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

    // 13. Admin Edit Event
    await page.getByRole('button', { name: `Edit ${createdTitle}` }).click();
    const updatedTitle = `${createdTitle} (Updated)`;
    await page.getByLabel(/event name/i).fill(updatedTitle);
    await page.getByRole('button', { name: /save changes/i }).click();
    await expect(page.getByRole('link', { name: updatedTitle })).toBeVisible();

    // 14. Admin Add Seats
    await page.getByRole('button', { name: `Add seats to ${updatedTitle}` }).click();
    await page.getByLabel(/additional seats/i).fill('30');
    await expect(page.getByText(/120 → 150/).first()).toBeVisible();
    await page.getByRole('button', { name: /confirm seat addition/i }).click();
    await expect(page.getByText('150 / 150').first()).toBeVisible();

    // 15. Admin Archive eligible event
    await page.getByRole('button', { name: `Archive ${updatedTitle}` }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /archive event/i })
      .click();
    await expect(page.getByText('Archived').first()).toBeVisible();

    // 16. Mobile Responsive Verification & Screenshots (390x844)
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto('/');
    await expect(page.locator('article').first()).toBeVisible();
    await assertNoHorizontalOverflow(page, 'home-mobile');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'home-mobile.png'), fullPage: false });

    await page.goto(eventUrl);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await assertNoHorizontalOverflow(page, 'event-details-mobile');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'event-details-mobile.png'),
      fullPage: false,
    });

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /event management/i })).toBeVisible();
    await assertNoHorizontalOverflow(page, 'admin-mobile');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'admin-mobile.png'),
      fullPage: false,
    });

    // Verify zero console/runtime errors (ignoring any external image 403/network warnings if offline)
    const fatalErrors = consoleErrors.filter(
      (msg) => !msg.includes('Failed to load resource') && !msg.includes('ERR_NAME_NOT_RESOLVED'),
    );
    expect(fatalErrors, `Unexpected console errors: ${fatalErrors.join('; ')}`).toEqual([]);
  });
});
