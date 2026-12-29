import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import LoginPage from './LoginPage';

const login = vi.fn();
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ login }) }));

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

async function logInAs(user: { id: number; must_change_password?: boolean }) {
  login.mockResolvedValue(user);
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
  fireEvent.change(screen.getByLabelText(/correo/i), { target: { value: 'ana@uleam.edu.ec' } });
  fireEvent.change(document.querySelector('input[name="password"], #password')!, { target: { value: 'x' } });
  fireEvent.submit(document.querySelector('form')!);
  return (await screen.findByTestId('where')).textContent;
}

describe('LoginPage redirect', () => {
  beforeEach(() => login.mockReset());

  it('vuelve a la página guardada si es del mismo usuario', async () => {
    sessionStorage.setItem('auth_redirect_to', '/app/solicitudes');
    sessionStorage.setItem('auth_redirect_owner', '7');
    expect(await logInAs({ id: 7 })).toBe('/app/solicitudes');
  });

  it('ignora la página guardada de otro usuario', async () => {
    sessionStorage.setItem('auth_redirect_to', '/app/admin');
    sessionStorage.setItem('auth_redirect_owner', '1');
    expect(await logInAs({ id: 7 })).toBe('/app');
    expect(sessionStorage.getItem('auth_redirect_to')).toBeNull();
  });

  it('no sigue una URL externa guardada', async () => {
    sessionStorage.setItem('auth_redirect_to', '//evil.example');
    sessionStorage.setItem('auth_redirect_owner', '7');
    expect(await logInAs({ id: 7 })).toBe('/app');
  });

  it('obliga a cambiar la contraseña antes que cualquier otra página', async () => {
    sessionStorage.setItem('auth_redirect_to', '/app/solicitudes');
    sessionStorage.setItem('auth_redirect_owner', '7');
    expect(await logInAs({ id: 7, must_change_password: true })).toBe('/cambiar-contrasena');
  });
});
