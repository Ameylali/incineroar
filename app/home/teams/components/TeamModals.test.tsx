import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Form } from 'antd';

import { optimisticTeam } from '@/src/hooks/optimistic-mutations';
import useFormAction from '@/src/hooks/useFormAction';
import { CreateTeamData, Team, UpdateTeamData } from '@/src/types/api';
import { itShouldContainFormItems } from '@/src/utils/jest';

import {
  CreateTeamActionState,
  updateTeam,
  UpdateTeamActionState,
} from '../actions';
import { EditTeamModal, TeamForm } from './TeamModals';

jest.mock('@razr/formdata', () => ({
  encode: jest.fn(() => new FormData()),
}));

jest.mock('../actions', () => ({
  updateTeam: jest.fn(),
  createTeam: jest.fn(),
}));

jest.mock('../../../../src/hooks/optimistic-mutations', () => ({
  optimisticTeam: jest.fn(),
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

const SAVED_PASTE =
  'Incineroar @ Sitrus Berry\nAbility: Intimidate\n- Fake Out';
const CHANGED_PASTE = SAVED_PASTE.replace('Fake Out', 'Knock Off');

const savedTeam: Team = {
  id: 'team-1',
  name: 'Sun',
  description: '',
  season: 2026,
  format: 'reg h',
  tags: [],
  data: SAVED_PASTE,
  parsedTeam: [],
  statSystem: 'evs',
  createdAt: '2026-01-01T00:00:00.000Z',
  version: 2,
  versionCreatedAt: '2026-01-02T00:00:00.000Z',
};

const SavedTeamForm = ({
  onFinish,
}: {
  onFinish: (values: UpdateTeamData) => void;
}) => {
  const [form] = Form.useForm<UpdateTeamData>();
  const EditForm = TeamForm<UpdateTeamData>;
  const { id, name, description, season, format, tags, data } = savedTeam;
  const values = { id, name, description, season, format, tags, data };
  return (
    <>
      <EditForm
        initialValues={values}
        form={form}
        state={{ success: false, data: values }}
        isPending={false}
        onFinish={onFinish}
        isEdit
        savedTeam={savedTeam}
      />
      <button onClick={() => form.submit()}>Submit</button>
    </>
  );
};

const newVersionBox = () =>
  document.getElementById('editTeam_newVersion') as HTMLInputElement | null;

const changePaste = (value: string) =>
  fireEvent.change(document.getElementById('editTeam_data')!, {
    target: { value },
  });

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

  describe('TeamForm - new version', () => {
    it('asks whether a changed paste starts a new version', async () => {
      render(<SavedTeamForm onFinish={jest.fn()} />);
      expect(newVersionBox()).toBeNull();

      changePaste(`  ${SAVED_PASTE.replaceAll('\n', '  \n')}\n\n`);
      expect(newVersionBox()).toBeNull();

      changePaste(CHANGED_PASTE);
      await waitFor(() => expect(newVersionBox()).toBeChecked());
      expect(screen.getByText('Save as a new version, v3')).toBeInTheDocument();
      expect(
        screen.getByText(
          'Untick to change v2 instead, for example to fix a typo.',
        ),
      ).toBeInTheDocument();
    });

    it('sends that a changed paste replaces the current version', async () => {
      const onFinish = jest.fn();
      render(<SavedTeamForm onFinish={onFinish} />);
      changePaste(CHANGED_PASTE);
      await waitFor(() => expect(newVersionBox()).toBeChecked());

      fireEvent.click(newVersionBox()!);
      expect(newVersionBox()).not.toBeChecked();
      fireEvent.click(screen.getByText('Submit'));

      await waitFor(() =>
        expect(onFinish).toHaveBeenCalledWith(
          expect.objectContaining({ data: CHANGED_PASTE, newVersion: false }),
        ),
      );
    });
  });

  describe('EditTeamModal', () => {
    beforeEach(() => {
      jest.mocked(optimisticTeam).mockResolvedValue({
        patch: jest.fn(),
        settle: jest.fn(),
      });
      jest.mocked(updateTeam).mockResolvedValue({ success: true });
    });

    const saveChangedPaste = async ({ untick }: { untick: boolean }) => {
      render(
        <QueryClientProvider client={new QueryClient()}>
          <EditTeamModal isOpen closeModal={jest.fn()} team={savedTeam} />
        </QueryClientProvider>,
      );
      changePaste(CHANGED_PASTE);
      await waitFor(() => expect(newVersionBox()).toBeChecked());
      if (untick) fireEvent.click(newVersionBox()!);
      fireEvent.click(screen.getByText('Save changes'));

      await waitFor(() => expect(updateTeam).toHaveBeenCalled());
      expect(optimisticTeam).toHaveBeenCalledTimes(1);
      return jest.mocked(optimisticTeam).mock.calls[0][2];
    };

    it('shows the next version while a new version saves', async () => {
      const team = await saveChangedPaste({ untick: false });

      expect(team).toMatchObject({ data: CHANGED_PASTE, version: 3 });
      expect(team?.versionCreatedAt).not.toBe(savedTeam.versionCreatedAt);
    });

    it('keeps the version while the current one is changed', async () => {
      const team = await saveChangedPaste({ untick: true });

      expect(team).toMatchObject({
        data: CHANGED_PASTE,
        version: 2,
        versionCreatedAt: savedTeam.versionCreatedAt,
      });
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
