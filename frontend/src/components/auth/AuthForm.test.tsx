import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthForm } from '@/components/auth/AuthForm';
import { AuthContext, type AuthContextValue } from '@/hooks/auth-context';
import { ApiError } from '@/lib/api';
import { makeUser } from '@/test/fixtures';
import { makeAuthValue } from '@/test/render';

function renderForm(mode: 'login' | 'register', auth: AuthContextValue, onSuccess = vi.fn()) {
  render(
    <AuthContext.Provider value={auth}>
      <AuthForm mode={mode} onSuccess={onSuccess} />
    </AuthContext.Provider>,
  );
  return { onSuccess };
}

describe('AuthForm (login)', () => {
  it('shows required-field errors and an invalid-email error without calling the API', async () => {
    const user = userEvent.setup();
    const auth = makeAuthValue();
    renderForm('login', auth);

    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(auth.login).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Email address'), 'not-an-email');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Please enter a valid email address')).toBeInTheDocument();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('submits valid credentials and reports the signed-in user', async () => {
    const user = userEvent.setup();
    const signedIn = makeUser();
    const login = vi.fn().mockResolvedValue(signedIn);
    const auth = makeAuthValue({ login });
    const { onSuccess } = renderForm('login', auth);

    await user.type(screen.getByLabelText('Email address'), 'asha@example.test');
    await user.type(screen.getByLabelText('Password'), 'Bhandara@123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    await waitFor(() => expect(login).toHaveBeenCalledWith({ email: 'asha@example.test', password: 'Bhandara@123' }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(signedIn));
  });

  it('shows the server message when login fails', async () => {
    const user = userEvent.setup();
    const login = vi
      .fn()
      .mockRejectedValue(new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password. Please try again.'));
    const auth = makeAuthValue({ login });
    renderForm('login', auth);

    await user.type(screen.getByLabelText('Email address'), 'asha@example.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password. Please try again.');
  });

  it('can toggle password visibility', async () => {
    const user = userEvent.setup();
    renderForm('login', makeAuthValue());

    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });
});

describe('AuthForm (register)', () => {
  it('validates name, email, password strength and confirmation', async () => {
    const user = userEvent.setup();
    const auth = makeAuthValue();
    renderForm('register', auth);

    await user.click(screen.getByRole('button', { name: 'Create my free account' }));
    expect(await screen.findByText('Name must be at least 2 characters')).toBeInTheDocument();
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(screen.getByText('Please confirm your password')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Your name'), 'Asha Verma');
    await user.type(screen.getByLabelText('Email address'), 'asha@example.test');
    await user.type(screen.getByLabelText('Password'), 'bhandara123');
    await user.type(screen.getByLabelText('Confirm password'), 'bhandara123');
    await user.click(screen.getByRole('button', { name: 'Create my free account' }));
    expect(await screen.findByText('Password must include an uppercase letter')).toBeInTheDocument();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('flags mismatched passwords', async () => {
    const user = userEvent.setup();
    const auth = makeAuthValue();
    renderForm('register', auth);

    await user.type(screen.getByLabelText('Your name'), 'Asha Verma');
    await user.type(screen.getByLabelText('Email address'), 'asha@example.test');
    await user.type(screen.getByLabelText('Password'), 'Bhandara@123');
    await user.type(screen.getByLabelText('Confirm password'), 'Bhandara@124');
    await user.click(screen.getByRole('button', { name: 'Create my free account' }));

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('registers with valid data and reports the new user', async () => {
    const user = userEvent.setup();
    const created = makeUser({ name: 'Asha Verma' });
    const register = vi.fn().mockResolvedValue(created);
    const auth = makeAuthValue({ register });
    const { onSuccess } = renderForm('register', auth);

    await user.type(screen.getByLabelText('Your name'), 'Asha Verma');
    await user.type(screen.getByLabelText('Email address'), 'asha@example.test');
    await user.type(screen.getByLabelText('Password'), 'Bhandara@123');
    await user.type(screen.getByLabelText('Confirm password'), 'Bhandara@123');
    await user.click(screen.getByRole('button', { name: 'Create my free account' }));

    await waitFor(() =>
      expect(register).toHaveBeenCalledWith({
        name: 'Asha Verma',
        email: 'asha@example.test',
        password: 'Bhandara@123',
        confirmPassword: 'Bhandara@123',
      }),
    );
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(created));
  });

  it('maps server field errors (for example EMAIL_IN_USE) onto the email field', async () => {
    const user = userEvent.setup();
    const register = vi.fn().mockRejectedValue(
      new ApiError(409, 'EMAIL_IN_USE', 'An account with this email already exists.', [
        { field: 'email', message: 'An account with this email already exists.' },
      ]),
    );
    const auth = makeAuthValue({ register });
    renderForm('register', auth);

    await user.type(screen.getByLabelText('Your name'), 'Asha Verma');
    await user.type(screen.getByLabelText('Email address'), 'asha@example.test');
    await user.type(screen.getByLabelText('Password'), 'Bhandara@123');
    await user.type(screen.getByLabelText('Confirm password'), 'Bhandara@123');
    await user.click(screen.getByRole('button', { name: 'Create my free account' }));

    expect(await screen.findByText('An account with this email already exists.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveAttribute('aria-invalid', 'true');
  });
});
