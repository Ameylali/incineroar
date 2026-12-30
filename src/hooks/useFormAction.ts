import { encode } from '@razr/formdata';
import { FormItemProps } from 'antd';
import { useForm } from 'antd/es/form/Form';
import {
  TransitionStartFunction,
  useActionState,
  useEffect,
  useRef,
  useTransition,
} from 'react';

import { FormActionState } from '../types/form';
import { OptimisticUpdate } from '../utils/optimistic-update';

type FormDataObject = { [key: string]: unknown };

export const getValidateStatus = <T>(
  state: FormActionState<T>,
  key: keyof T,
  isPending: boolean,
): FormItemProps['validateStatus'] => {
  if (!state.success && state.errors?.[key]?.errors) return 'error';
  if (isPending) return 'validating';
  // any other value, even '', hides the errors of the field's own rules
  return undefined;
};

export const actionToOnFinishAdapter = <T extends FormDataObject>(
  values: T,
  formAction: (payload: FormData) => void,
  startTransition: TransitionStartFunction,
) => {
  const formData = encode(values);
  startTransition(() => {
    formAction(formData);
  });
};

const useFormAction = <T extends FormDataObject>(
  initial: FormActionState<T>,
  action: (
    state: Awaited<FormActionState<T>>,
    payload: FormData,
  ) => FormActionState<T> | Promise<FormActionState<T>>,
  optimistic?: (values: T) => Promise<OptimisticUpdate>,
) => {
  const submissions = useRef(new WeakMap<FormData, T>());
  const [state, formAction, isFormPending] = useActionState<
    FormActionState<T>,
    FormData
  >(async (previous, payload) => {
    const values = submissions.current.get(payload);
    const update = values && optimistic ? await optimistic(values) : undefined;
    let result: FormActionState<T>;
    try {
      result = await action(previous, payload);
    } catch (error) {
      await update?.settle(false);
      throw error;
    }
    await update?.settle(result.success);
    return result;
  }, initial);
  const [isTransitionPending, startTransition] = useTransition();
  const [form] = useForm<T>();

  const onFinish = (data: T) => {
    const payload = encode(data);
    submissions.current.set(payload, data);
    startTransition(() => formAction(payload));
  };

  useEffect(() => {
    if (!state.success) {
      const formFields = Object.keys(state.data).map((key) => ({
        name: key,
        value: state.data[key as keyof T],
        errors: state.errors?.[key as keyof T]?.errors,
      }));
      // @ts-expect-error missing FieldData type
      form.setFields(formFields);
    }
  }, [form, state]);

  return {
    isPending: isFormPending || isTransitionPending,
    form,
    onFinish,
    state,
  };
};

export default useFormAction;
