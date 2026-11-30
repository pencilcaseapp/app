// @vitest-environment node

import { beforeEach, expect, test, vi } from 'vitest';
import { submitContactForm } from '~/services/contact';
import { action } from './contact';
import type { Route } from './+types/contact';

vi.mock('~/services/contact', () => ({
  submitContactForm: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
});

function callAction(fields: Record<string, string>) {
  const formData = new FormData();

  for (const [key, value] of Object.entries(fields)) {
    formData.set(key, value);
  }

  const request = new Request('http://localhost/contact', {
    method: 'POST',
    body: formData,
  });

  return action({
    request,
    url: new URL(request.url),
    pattern: '/contact',
    params: {},
  } as Route.ActionArgs);
}

test('hands on the message and lets the website read the answer', async () => {
  const response = await callAction({
    email: ' sam@example.com ',
    message: ' Hello \n',
    website: '',
    elapsed: '3000',
  });

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ sent: true });
  expect(response.headers.get('Access-Control-Allow-Origin'))
    .toBe('http://localhost:5173');
  expect(submitContactForm).toHaveBeenCalledWith(
    { form: 'message', email: 'sam@example.com', message: 'Hello' },
    { honeypot: '', elapsedMs: 3000 },
  );
});

test('hands on how the form was filled in', async () => {
  await callAction({
    email: 'bot@example.com',
    message: 'Cheap watches',
    website: 'https://spam.example',
  });

  expect(submitContactForm).toHaveBeenCalledWith(
    expect.anything(),
    { honeypot: 'https://spam.example', elapsedMs: 0 },
  );
});

test.each([
  { email: 'sam', message: 'Hello' },
  { email: 'sam@example.com\nBcc: eve@example.com', message: 'Hello' },
  { email: 'sam@example.com', message: '   ' },
  { email: 'sam@example.com', message: 'a'.repeat(5001) },
])('refuses $email without sending it', async (fields) => {
  const response = await callAction(fields);

  expect(response.status).toBe(400);
  expect(response.headers.get('Access-Control-Allow-Origin'))
    .toBe('http://localhost:5173');
  expect(submitContactForm).not.toHaveBeenCalled();
});

test('hands on a cancellation', async () => {
  const response = await callAction({
    form: 'cancellation',
    name: ' Sam Doe ',
    email: 'sam@example.com',
    cancellationType: 'extraordinary',
    reason: ' Down for weeks ',
    endsOn: '2026-12-31',
  });

  expect(await response.json()).toEqual({ sent: true });
  expect(submitContactForm).toHaveBeenCalledWith(
    {
      form: 'cancellation',
      name: 'Sam Doe',
      email: 'sam@example.com',
      cancellationType: 'extraordinary',
      reason: 'Down for weeks',
      endsOn: '2026-12-31',
    },
    expect.anything(),
  );
});

test('hands on a withdrawal', async () => {
  const response = await callAction({
    form: 'withdrawal',
    name: 'Sam Doe',
    email: 'sam@example.com',
  });

  expect(await response.json()).toEqual({ sent: true });
  expect(submitContactForm).toHaveBeenCalledWith(
    { form: 'withdrawal', name: 'Sam Doe', email: 'sam@example.com' },
    expect.anything(),
  );
});

test.each([
  { form: 'withdrawal', name: '', email: 'sam@example.com' },
  { form: 'withdrawal', name: 'Sam\nBcc: eve', email: 'sam@example.com' },
  {
    form: 'cancellation',
    name: 'Sam',
    email: 'sam@example.com',
    cancellationType: 'whenever',
  },
  {
    form: 'cancellation',
    name: 'Sam',
    email: 'sam@example.com',
    cancellationType: 'ordinary',
    endsOn: 'tomorrow',
  },
  { form: 'subscribe', email: 'sam@example.com' },
] as Record<string, string>[])('refuses a $form form without sending it', async (fields) => {
  const response = await callAction(fields);

  expect(response.status).toBe(400);
  expect(submitContactForm).not.toHaveBeenCalled();
});
