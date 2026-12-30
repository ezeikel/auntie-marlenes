import { describe, expect, it } from 'vitest';
import { isKnownCategory } from '../categories';

describe('isKnownCategory', () => {
  it('accepts store category slugs', () => {
    expect(isKnownCategory('hair-care')).toBe(true);
    expect(isKnownCategory('wigs-extensions')).toBe(true);
    expect(isKnownCategory('mens')).toBe(true);
  });

  it('rejects unknown paths handled by the category route', () => {
    expect(isKnownCategory('this-is-not-a-category')).toBe(false);
    expect(isKnownCategory('wp-admin')).toBe(false);
    expect(isKnownCategory('manifest.json')).toBe(false);
  });
});
