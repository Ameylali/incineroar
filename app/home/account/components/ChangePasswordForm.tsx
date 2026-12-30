'use client';

import { Alert, App, Button, Card, Form, Input } from 'antd';
import { RuleRender } from 'antd/es/form';
import FormItem from 'antd/es/form/FormItem';
import { useEffect } from 'react';

import useFormAction, { getValidateStatus } from '@/src/hooks/useFormAction';
import { ChangePasswordData } from '@/src/types/api';

import { changePassword, ChangePasswordActionState } from '../actions';

// the confirmation is only checked here; the action reads the other two
type ChangePasswordFormData = ChangePasswordData & {
  newPasswordConfirm?: string;
};

const ChangePasswordFormItem = FormItem<ChangePasswordFormData>;

const INITIAL_STATE: ChangePasswordActionState = {
  success: false,
  data: { currentPassword: '', newPassword: '' },
};

const validateSamePassword: RuleRender = ({ getFieldValue }) => ({
  validator: (_, value) =>
    getFieldValue('newPassword') === value
      ? Promise.resolve()
      : Promise.reject(new Error(`The passwords don't match`)),
});

const ChangePasswordForm = () => {
  const { message } = App.useApp();
  const { state, isPending, form, onFinish } =
    useFormAction<ChangePasswordFormData>(INITIAL_STATE, changePassword);

  useEffect(() => {
    if (state.success) {
      form.resetFields();
      void message.success('Password changed');
    } else {
      // a failure sends back the other two fields empty, but not this one
      form.resetFields(['newPasswordConfirm']);
    }
  }, [form, message, state]);

  return (
    <Card title="Change password" className="max-w-md">
      <Form
        name="change-password"
        layout="vertical"
        form={form}
        onFinish={onFinish}
        requiredMark={false}
      >
        {!state.success && state.error && (
          <FormItem>
            <Alert message={state.error} type="error" />
          </FormItem>
        )}
        <ChangePasswordFormItem
          label="Current password"
          name="currentPassword"
          rules={[
            { required: true, message: 'Please input your current password' },
          ]}
          validateStatus={getValidateStatus(
            state,
            'currentPassword',
            isPending,
          )}
        >
          <Input.Password autoComplete="current-password" />
        </ChangePasswordFormItem>
        <ChangePasswordFormItem
          label="New password"
          name="newPassword"
          rules={[
            { required: true, message: 'Please input a new password' },
            { min: 6, message: 'Password must be at least 6 characters' },
            { max: 25, message: 'Password must be at most 25 characters' },
          ]}
          validateStatus={getValidateStatus(state, 'newPassword', isPending)}
        >
          <Input.Password autoComplete="new-password" />
        </ChangePasswordFormItem>
        <ChangePasswordFormItem
          label="Confirm new password"
          name="newPasswordConfirm"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: 'Please confirm the new password' },
            validateSamePassword,
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </ChangePasswordFormItem>
        <FormItem className="mb-0">
          <Button type="primary" htmlType="submit" loading={isPending}>
            Update password
          </Button>
        </FormItem>
      </Form>
    </Card>
  );
};

export default ChangePasswordForm;
