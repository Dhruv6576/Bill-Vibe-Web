import { NextRequest } from 'next/server';
import { expect, test } from 'vitest';
import { LOCK_COOKIE } from '@/lib/lock';
import { GET } from './route';

test('lock now drops the unlocked cookie and comes back to the same page', () => {
  const res = GET(new NextRequest('https://x.test/lock/now?next=%2Fworkers%3Fmonth%3D2026-12'));
  expect(res.headers.get('location')).toBe('https://x.test/lock?next=%2Fworkers%3Fmonth%3D2026-12');
  expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^${LOCK_COOKIE}=;.*1970`));
});

test('lock now never sends to another site', () => {
  const res = GET(new NextRequest('https://x.test/lock/now?next=https%3A%2F%2Fevil.test'));
  expect(res.headers.get('location')).toBe('https://x.test/lock?next=%2F');
});
