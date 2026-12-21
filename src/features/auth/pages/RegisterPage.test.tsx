import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import RegisterPage from './RegisterPage';

const register = vi.fn();
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ register }) }));

const VALID = {
  first_name: 'Ana',
  last_name: 'Pérez',
  national_id: '1710034065',
  email: 'ana.perez@uleam.edu.ec',
  password: 'ClaveSegura2026',
};

function fillAndSubmit(overrides: Partial<typeof VALID> = {}) {
  render(
    <MemoryRouter initialEntries={['/registro']}>
      <Routes>
        <Route path="/registro" element={<RegisterPage />} />
        <Route path="/app" element={<p>panel</p>} />
      </Routes>
    </MemoryRouter>
  );
  for (const [name, value] of Object.entries({ ...VALID, ...overrides })) {
    fireEvent.change(document.querySelector(`[name="${name}"]`)!, { target: { name, value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Registrarse' }));
}

describe('RegisterPage', () => {
  beforeEach(() => register.mockReset());

  it.each([
    ['ana@gmail.com', 'Use su correo institucional'],
    ['ana@x.uleam.edu.ec', 'Use su correo institucional'],
    ['no-es-correo', 'Ingrese un correo válido'],
  ])('rechaza el correo %s', (email, message) => {
    fillAndSubmit({ email });
    expect(screen.getByText(new RegExp(message))).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
  });

  it('rechaza una cédula con dígito verificador incorrecto', () => {
    fillAndSubmit({ national_id: '1710034066' });
    expect(screen.getByText('Ingrese una cédula válida (10 dígitos)')).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
  });

  it.each([
    ['corta1', 'al menos 12'],
    ['a1'.repeat(37), 'más de 72'],
  ])('rechaza la contraseña de %s caracteres', (password, message) => {
    fillAndSubmit({ password });
    expect(screen.getByText(new RegExp(message))).toBeTruthy();
    expect(register).not.toHaveBeenCalled();
  });

  it('envía sin rol y entra al panel con un correo de estudiante', async () => {
    register.mockResolvedValue(undefined);
    fillAndSubmit({ email: 'e0962735635@live.uleam.edu.ec' });

    expect(await screen.findByText('panel')).toBeTruthy();
    const sent = register.mock.calls[0][0];
    expect(sent.email).toBe('e0962735635@live.uleam.edu.ec');
    expect(sent).not.toHaveProperty('role_name');
  });
});
