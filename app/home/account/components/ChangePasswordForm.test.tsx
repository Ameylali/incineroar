import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';

import { changePassword } from '../actions';
import ChangePasswordForm from './ChangePasswordForm';

jest.mock('../actions', () => ({ changePassword: jest.fn() }));

// the real encoder is an ES module, which jest doesn't transform
jest.mock('@razr/formdata', () => ({
  encode: (values: Record<string, string | undefined>) => {
    const formData = new FormData();
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined) formData.set(key, value);
    }
    return formData;
  },
}));

const mockChangePassword = jest.mocked(changePassword);

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const submit = (current: string, next: string, confirm = next) => {
  fill('Current password', current);
  fill('New password', next);
  fill('Confirm new password', confirm);
  fireEvent.click(screen.getByText('Update password'));
};

const renderForm = () =>
  render(
    <App>
      <ChangePasswordForm />
    </App>,
  );

describe('ChangePasswordForm', () => {
  beforeEach(() => {
    mockChangePassword.mockReset();
  });

  it('sends both passwords and clears the form once changed', async () => {
    mockChangePassword.mockResolvedValue({ success: true });
    renderForm();

    submit('old-secret', 'new-secret');

    expect(await screen.findByText('Password changed')).toBeInTheDocument();
    const formData = mockChangePassword.mock.calls[0][1];
    expect(formData.get('currentPassword')).toBe('old-secret');
    expect(formData.get('newPassword')).toBe('new-secret');
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(screen.getByLabelText('New password')).toHaveValue('');
  });

  it("doesn't send a new password that was confirmed wrong", async () => {
    renderForm();

    submit('old-secret', 'new-secret', 'new-secrte');

    expect(
      await screen.findByText(`The passwords don't match`),
    ).toBeInTheDocument();
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('shows the error of a wrong current password and clears the form', async () => {
    mockChangePassword.mockResolvedValue({
      success: false,
      data: { currentPassword: '', newPassword: '' },
      errors: {
        currentPassword: { errors: ['Current password is incorrect'] },
      },
    });
    renderForm();

    submit('wrong-secret', 'new-secret');

    expect(
      await screen.findByText('Current password is incorrect'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByLabelText('Current password')).toHaveValue(''),
    );
    expect(screen.getByLabelText('New password')).toHaveValue('');
    expect(screen.getByLabelText('Confirm new password')).toHaveValue('');
  });

  it('shows errors that belong to no field', async () => {
    mockChangePassword.mockResolvedValue({
      success: false,
      data: { currentPassword: '', newPassword: '' },
      error: 'DB not available',
    });
    renderForm();

    submit('old-secret', 'new-secret');

    expect(await screen.findByText('DB not available')).toBeInTheDocument();
  });
});
