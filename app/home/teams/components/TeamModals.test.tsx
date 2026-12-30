import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Form } from 'antd';

import useFormAction from '@/src/hooks/useFormAction';
import { CreateTeamData, UpdateTeamData } from '@/src/types/api';
import { itShouldContainFormItems } from '@/src/utils/jest';

import { CreateTeamActionState, UpdateTeamActionState } from '../actions';
import { TeamForm } from './TeamModals';

jest.mock('@razr/formdata', () => ({
  encode: jest.fn(),
}));

jest.mock('../actions', () => ({
  updateTeam: jest.fn(),
  createTeam: jest.fn(),
}));

const createFormData: CreateTeamData = {
  name: '',
  description: '',
  season: 0,
  format: '',
  tags: [],
  data: '',
};

const editFormData: UpdateTeamData = {
  id: '',
  name: '',
  description: '',
  season: 0,
  format: '',
  tags: [],
  data: '',
};

const EditComponent = () => {
  const initialState: UpdateTeamActionState = {
    success: false,
    data: editFormData,
  };
  const Form = TeamForm<UpdateTeamData>;
  const { form, onFinish, state, isPending } = useFormAction(
    initialState,
    jest.fn(),
  );
  return (
    <Form
      initialValues={initialState.data}
      form={form}
      state={state}
      isPending={isPending}
      onFinish={onFinish}
      isEdit
    />
  );
};

const CreateComponent = () => {
  const initialState: CreateTeamActionState = {
    success: false,
    data: createFormData,
  };
  const Form = TeamForm<CreateTeamData>;
  const { form, onFinish, state, isPending } = useFormAction(
    initialState,
    jest.fn(),
  );
  return (
    <Form
      initialValues={initialState.data}
      form={form}
      state={state}
      isPending={isPending}
      onFinish={onFinish}
      isEdit
    />
  );
};

const ValidatedCreateForm = ({ state }: { state: CreateTeamActionState }) => {
  const [form] = Form.useForm<CreateTeamData>();
  const CreateForm = TeamForm<CreateTeamData>;
  return (
    <>
      <CreateForm
        initialValues={createFormData}
        form={form}
        state={state}
        isPending={false}
        onFinish={jest.fn()}
      />
      <button onClick={() => form.submit()}>Submit</button>
    </>
  );
};

const nameInput = () => document.getElementById('createTeam_name');

describe('TeamModals', () => {
  describe('TeamForm - validation', () => {
    it.each<[string, CreateTeamActionState]>([
      ['before any submission', { success: false, data: createFormData }],
      ['after a successful submission', { success: true }],
    ])('marks fields that fail the form rules %s', async (_, state) => {
      render(<ValidatedCreateForm state={state} />);
      fireEvent.click(screen.getByText('Submit'));

      await screen.findByText('Please enter a team name');
      await waitFor(() =>
        expect(nameInput()).toHaveClass('ant-input-status-error'),
      );
    });

    it('marks fields the server rejected', () => {
      render(
        <ValidatedCreateForm
          state={{
            success: false,
            data: createFormData,
            errors: { name: { errors: ['Name is taken'] } },
          }}
        />,
      );
      expect(nameInput()).toHaveClass('ant-input-status-error');
    });
  });

  describe('TeamForm - stat points', () => {
    const hint = 'Read as Pokémon Champions stat points (SP), not EVs.';
    const change = (id: string, value: string) =>
      fireEvent.change(document.getElementById(id)!, { target: { value } });

    it('says when the paste or the format reads as stat points', async () => {
      render(
        <ValidatedCreateForm
          state={{ success: false, data: createFormData }}
        />,
      );
      expect(screen.queryByText(hint)).toBeNull();

      change('createTeam_data', 'Incineroar\nEVs: 32 HP / 2 Atk\n- Fake Out');
      expect(await screen.findByText(hint)).toBeInTheDocument();

      change('createTeam_format', 'reg h');
      await waitFor(() => expect(screen.queryByText(hint)).toBeNull());

      change('createTeam_data', 'Incineroar\nEVs: 252 HP\n- Fake Out');
      change('createTeam_format', 'reg m-b');
      expect(await screen.findByText(hint)).toBeInTheDocument();
    });
  });

  describe('TeamForm - edit', () => {
    itShouldContainFormItems({
      formData: editFormData,
      formName: 'editTeam',
      component: <EditComponent />,
    });
  });

  describe('TeamForm - create', () => {
    itShouldContainFormItems({
      formData: createFormData,
      formName: 'editTeam',
      component: <CreateComponent />,
    });
  });
});
