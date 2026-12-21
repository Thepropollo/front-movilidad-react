import { describe, expect, it } from 'vitest';
import { homeForRoles, normalizeRoles } from './roles';

describe('roles', () => {
  it('trata al electricista como mecánico', () => {
    const roles = normalizeRoles({ name: 'electricista' }, [{ name: 'electricista' }]);
    expect(roles).toEqual(['mecanico']);
    expect(homeForRoles(roles)).toBe('/app/mecanico');
  });

  it('ignora roles desconocidos', () => {
    expect(normalizeRoles({ name: 'hacker' }, [])).toEqual([]);
  });
});
