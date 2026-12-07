import { expect, it, vi } from 'vitest';
import { RateLimit, submitForm, validEmail, type FormDatabase } from './forms';
it('checks email shape and length', () => {
  expect(validEmail('student@example.org')).toBe(true);
  for (const email of ['x','a@b','a b@example.org','a'.repeat(255)+'@example.org']) expect(validEmail(email)).toBe(false);
});
it('limits bursts, isolates keys and expires windows', () => {
  const rate = new RateLimit(2,100);
  expect(rate.take('a',0)).toBe(true); expect(rate.take('a',1)).toBe(true); expect(rate.take('a',2)).toBe(false);
  expect(rate.take('b',2)).toBe(true); expect(rate.take('a',100)).toBe(true);
});

it('shares a rate window across equivalent IPv6 addresses and a /64', async () => {
  const { submitForm } = await import('./forms');
  const rate = new RateLimit(2);
  const db = {prepare: () => ({bind: () => ({run: async () => ({meta:{changes:1}})})})};
  const submit = (ip: string) => submitForm('newsletter', new Request('https://example.org/api/newsletter', {method:'POST',headers:{Accept:'application/json','Content-Type':'application/json','CF-Connecting-IP':ip},body:JSON.stringify({email:'test@example.org'})}),db,rate);
  expect((await submit('2001:db8:abcd:1234::1')).status).toBe(200);
  expect((await submit('2001:0DB8:ABCD:1234:0:0:0:2')).status).toBe(200);
  expect((await submit('2001:db8:abcd:1234:ffff::3')).status).toBe(429);
  expect((await submit('2001:db8:abcd:1235::1')).status).toBe(200);
  expect((await submit('::ffff:192.0.2.1')).status).toBe(200);
  expect((await submit('0:0:0:0:0:ffff:c000:202')).status).toBe(200);
  expect((await submit('::ffff:192.0.2.3')).status).toBe(429);
  expect((await submit('192.0.2.1')).status).toBe(200);
  expect((await submit('192.0.2.2')).status).toBe(200);
});
it('evicts the oldest bucket at capacity and still limits retained clients', () => {
  const rate = new RateLimit(1, 60_000);
  for (let i = 0; i < 10_000; i++) expect(rate.take(`client-${i}`,0)).toBe(true);
  expect(rate.take('new-client',1)).toBe(true);
  expect(rate.take('client-9999',1)).toBe(false);
  expect(rate.take('client-0',1)).toBe(true);
});

it('logs D1 failures without logging submitted data or database error text', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const broken = {prepare: () => {throw new Error('private@example.org private idea');}} as unknown as FormDatabase;
    for (const db of [undefined as unknown as FormDatabase, broken]) {
      for (const kind of ['newsletter','ideas'] as const) {
        log.mockClear();
        const response = await submitForm(kind,new Request(`https://example.org/api/${kind}`,{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({email:'private@example.org',idea:'private idea with enough text',name:'Private Name'})}),db,new RateLimit());
        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ok:false,error:'server'});
        expect(log).toHaveBeenCalledExactlyOnceWith('D1 form write failed', {kind});
        expect(JSON.stringify(log.mock.calls)).not.toMatch(/private|Private/);
      }
    }
  } finally {log.mockRestore();}
});
