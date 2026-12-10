import { expect, test } from 'vitest';
import { parseTotp } from '../../app/src/core/index.js';

test('parses otpauth uri with encoded issuer', () => {
  const uri = 'otpauth://totp/Forum%20%C3%A2%C2%80%C2%93%20Arizona%20RolePlay%3AKeyshawn%20Jalisco?secret=52KPQMRBWEFX2GMO&issuer=Forum%20%C3%A2%C2%80%C2%93%20Arizona%20RolePlay';
  expect(parseTotp(uri)).not.toBeNull();
});
