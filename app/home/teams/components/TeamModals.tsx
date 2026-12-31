import { PlusCircleOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Checkbox,
  Form,
  FormInstance,
  Input,
  Modal,
  Select,
} from 'antd';
import { useWatch } from 'antd/es/form/Form';
import FormItem from 'antd/es/form/FormItem';
import TextArea from 'antd/es/input/TextArea';
import { useEffect, useMemo, useState } from 'react';

import { optimisticTeam } from '@/src/hooks/optimistic-mutations';
import useFormAction, { getValidateStatus } from '@/src/hooks/useFormAction';
import TeamService from '@/src/services/pokemon/team';
import { CreateTeamData, Team, UpdateTeamData } from '@/src/types/api';
import { FormActionState } from '@/src/types/form';
import { optimisticId } from '@/src/utils/optimistic-update';

import FormatInput from '../../components/FormatInput';
import { createTeam, type CreateTeamActionState, updateTeam } from '../actions';

const TeamFormItem = FormItem<CreateTeamData | UpdateTeamData>;

const INITIAL_STATE: CreateTeamActionState = {
  success: false,
  data: {
    name: '',
    description: '',
    season: new Date().getFullYear(),
    format: '',
    tags: [],
    data: '',
  },
};

type TeamFormProps<T extends CreateTeamData | UpdateTeamData> = {
  form: FormInstance<T>;
  onFinish: (values: T) => void;
  initialValues: T;
  state: FormActionState<T>;
  isPending: boolean;
  isEdit?: boolean;
  /** The team as saved, when editing */
  savedTeam?: Pick<Team, 'data' | 'version'>;
};

export const TeamForm = <T extends CreateTeamData | UpdateTeamData>(
  props: TeamFormProps<T>,
) => {
  const CreateOrUpdateForm = Form<T>;
  const { state, isPending, initialValues, onFinish, savedTeam } = props;
  const data = useWatch((values: T) => values?.data, props.form);
  const format = useWatch((values: T) => values?.format, props.form);
  const readsStatPoints = useMemo(() => {
    if (!data?.trim()) return false;
    const teamService = new TeamService();
    return teamService.statSystem(teamService.parseTeam(data), format) === 'sp';
  }, [data, format]);
  const changesPaste = useMemo(
    () =>
      !!savedTeam &&
      !!data?.trim() &&
      !new TeamService().samePaste(data, savedTeam.data),
    [data, savedTeam],
  );
  const TeamFormContent = useMemo(
    () => (
      <>
        <TeamFormItem
          name="name"
          label="Name"
          rules={[{ required: true, message: 'Please enter a team name' }]}
          validateStatus={getValidateStatus(state, 'name', isPending)}
        >
          <Input />
        </TeamFormItem>
        <TeamFormItem
          name="description"
          label="Description"
          validateStatus={getValidateStatus(state, 'description', isPending)}
        >
          <TextArea autoSize />
        </TeamFormItem>
        <TeamFormItem
          name="format"
          label="Format"
          rules={[{ required: true, message: 'Please enter the format' }]}
          validateStatus={getValidateStatus(state, 'format', isPending)}
        >
          <FormatInput />
        </TeamFormItem>
        <TeamFormItem
          name="tags"
          label="Tags"
          validateStatus={getValidateStatus(state, 'tags', isPending)}
        >
          <Select className="w-full" mode="tags" placeholder="Enter tags" />
        </TeamFormItem>
        <TeamFormItem
          name="data"
          label="Data"
          rules={[{ required: true, message: 'Please enter the team data' }]}
          validateStatus={getValidateStatus(state, 'data', isPending)}
          extra={
            readsStatPoints
              ? 'Read as Pokémon Champions stat points (SP), not EVs.'
              : undefined
          }
        >
          <TextArea autoSize={{ minRows: 4, maxRows: 12 }} />
        </TeamFormItem>
      </>
    ),
    [state, isPending, readsStatPoints],
  );

  return (
    <CreateOrUpdateForm
      name={props.isEdit ? 'editTeam' : 'createTeam'}
      form={props.form}
      onFinish={onFinish}
      initialValues={initialValues}
      labelCol={{ span: 5 }}
    >
      {'error' in state && (
        <FormItem>
          <Alert message={state.error} type="error" />
        </FormItem>
      )}
      {props.isEdit && (
        <TeamFormItem name="id" hidden>
          <Input />
        </TeamFormItem>
      )}
      {TeamFormContent}
      {changesPaste && savedTeam && (
        <TeamFormItem
          name="newVersion"
          label="Version"
          valuePropName="checked"
          // unset means a new version, as it does for the server action
          getValueProps={(value) => ({ checked: value !== false })}
          extra={`Untick to change v${savedTeam.version} instead, for example to fix a typo.`}
        >
          <Checkbox>{`Save as a new version, v${savedTeam.version + 1}`}</Checkbox>
        </TeamFormItem>
      )}
    </CreateOrUpdateForm>
  );
};

type TeamFormModalProps<T extends CreateTeamData | UpdateTeamData> = {
  closeModal: () => void;
  isOpen: boolean;
  action: (
    state: FormActionState<T>,
    formData: FormData,
  ) => Promise<FormActionState<T>>;
} & (T extends UpdateTeamData ? { team: Team } : { team?: undefined });

const TeamFormModal = <T extends CreateTeamData | UpdateTeamData>(
  props: TeamFormModalProps<T>,
) => {
  const { isOpen, closeModal } = props;
  const queryClient = useQueryClient();
  const isEdit = !!props.team;
  const initialState = isEdit
    ? { success: false, data: props.team }
    : INITIAL_STATE;
  const { state, form, onFinish, isPending } = useFormAction<T>(
    initialState as FormActionState<T>,
    props.action as (
      state: FormActionState<T>,
      formData: FormData,
    ) => Promise<FormActionState<T>>,
    (values) => {
      const id = props.team?.id ?? optimisticId();
      const teamService = new TeamService();
      const newVersion =
        !!props.team &&
        !('newVersion' in values && values.newVersion === false) &&
        !teamService.samePaste(values.data, props.team.data);
      return optimisticTeam(queryClient, id, {
        ...values,
        id,
        season: Number(values.season),
        tags: values.tags ?? [],
        parsedTeam:
          props.team?.data === values.data ? props.team.parsedTeam : [],
        statSystem: teamService.statSystem(
          teamService.parseTeam(values.data),
          values.format,
        ),
        createdAt: props.team?.createdAt ?? new Date().toISOString(),
        version: (props.team?.version ?? 1) + (newVersion ? 1 : 0),
        versionCreatedAt: newVersion
          ? new Date().toISOString()
          : props.team?.versionCreatedAt,
      });
    },
  );
  const initialValues = (state.success ? initialState.data : state.data) as T;
  const CreateOrUpdateTeamForm = TeamForm<T>;

  useEffect(() => {
    if (state.success) {
      closeModal();
      form.resetFields();
    }
  }, [state.success, closeModal, form, isEdit, props.team]);

  return (
    <Modal
      title={isEdit ? 'Edit team' : 'Import new team'}
      open={isOpen}
      onCancel={closeModal}
      footer={[
        <Button key="back" onClick={closeModal} disabled={isPending}>
          Cancel
        </Button>,
        <Button
          key="submit"
          type="primary"
          onClick={() => form.submit()}
          loading={isPending}
        >
          {isEdit ? 'Save changes' : 'Submit'}
        </Button>,
      ]}
    >
      <CreateOrUpdateTeamForm
        form={form}
        onFinish={onFinish}
        initialValues={initialValues}
        state={state}
        isPending={isPending}
        isEdit={!!props.team}
        savedTeam={props.team}
      />
    </Modal>
  );
};

interface EditTeamModalProps {
  isOpen: boolean;
  closeModal: () => void;
  team: Team;
}

export const EditTeamModal = ({
  isOpen,
  closeModal,
  team,
}: EditTeamModalProps) => {
  const EditModal = TeamFormModal<UpdateTeamData>;
  if (!isOpen) return null;
  return (
    <EditModal
      isOpen={isOpen}
      closeModal={closeModal}
      action={updateTeam}
      team={team}
    />
  );
};

export const ImportTeamModal = () => {
  const EditModal = TeamFormModal<CreateTeamData>;
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <Button
        type="primary"
        icon={<PlusCircleOutlined />}
        onClick={() => setIsModalOpen(true)}
      >
        Import team
      </Button>
      {isModalOpen && (
        <EditModal
          isOpen={isModalOpen}
          closeModal={() => setIsModalOpen(false)}
          action={createTeam}
        />
      )}
    </>
  );
};
