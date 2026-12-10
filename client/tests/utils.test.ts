import { describe, expect, it } from 'vitest';
import {
  formatEventDate,
  formatInrFromPaise,
  getUserInitials,
  isPastDate,
} from '../src/utils/format';

describe('format utilities', () => {
  it('formats integer paise into Indian Rupee notation cleanly', () => {
    expect(formatInrFromPaise(0)).toBe('₹0');
    expect(formatInrFromPaise(149900)).toBe('₹1,499');
    expect(formatInrFromPaise(250050)).toBe('₹2,500.50');
    expect(formatInrFromPaise(12500000)).toBe('₹1,25,000');
  });

  it('formats event dates in IST with readable fallback', () => {
    const formatted = formatEventDate('2027-03-15T14:00:00.000Z');
    expect(formatted).toContain('2027');
    expect(formatted).toContain('IST');
    expect(formatEventDate('not-a-date')).toBe('Date TBA');
  });

  it('extracts user initials and detects past dates accurately', () => {
    expect(getUserInitials('Aarav Sharma')).toBe('AS');
    expect(getUserInitials('Priya')).toBe('PR');
    expect(isPastDate('2020-01-01T00:00:00.000Z')).toBe(true);
    expect(isPastDate('2099-01-01T00:00:00.000Z')).toBe(false);
  });
});
