'use client';

import { PlusCircleOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Modal, Select } from 'antd';
import { useWatch } from 'antd/es/form/Form';
import FormItem from 'antd/es/form/FormItem';
import TextArea from 'antd/es/input/TextArea';
import { useEffect, useMemo, useState } from 'react';

import { optimisticTournament } from '@/src/hooks/optimistic-mutations';
import useFormAction, { getValidateStatus } from '@/src/hooks/useFormAction';
import TeamService from '@/src/services/pokemon/team';
import { AddTournamentFormData } from '@/src/types/form';
import { optimisticId } from '@/src/utils/optimistic-update';

import FormatInput from '../../components/FormatInput';
import { createTournament, type CreateTournamentActionState } from '../actions';

const TournamentForm = Form<AddTournamentFormData>;
const TournamentFormItem = FormItem<AddTournamentFormData>;

const INITIAL_STATE: CreateTournamentActionState = {
  success: false,
  data: {
    name: '',
    season: new Date().getFullYear(),
    format: '',
    source: 'pokedata',
    data: '',
  },
};

export interface AddTournamentModalProps {
  isOpen: boolean;
  closeModal: () => void;
}

export const AddTournamentModal = ({
  isOpen,
  closeModal,
}: AddTournamentModalProps) => {
  const queryClient = useQueryClient();
  const { state, form, onFinish, isPending } =
    useFormAction<AddTournamentFormData>(
      INITIAL_STATE,
      createTournament,
      (values) => {
        const id = optimisticId();
        return optimisticTournament(queryClient, id, {
          id,
          name: values.name,
          season: Number(values.season),
          format: values.format,
          teams: [],
          statSystem: new TeamService().statSystem([], values.format),
          createdAt: new Date().toISOString(),
        });
      },
    );
  const sources = [
    { value: 'pokedata', label: 'Pokedata' },
    { value: 'pokedata_url', label: 'Pokedata URL' },
  ];
  const source = useWatch('source', form);
  const dataPlaceholder = useMemo(() => {
    switch (source) {
      case 'pokedata':
        return 'Paste pokedata JSON here...';
      case 'pokedata_url':
        return 'Enter URL to pokedata JSON...';
      default:
        return '';
    }
  }, [source]);

  useEffect(() => {
    if (state.success) {
      closeModal();
      form.resetFields();
    }
  }, [state.success, closeModal, form]);

  return (
    <Modal
      title="Add tournament data"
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
          Submit
        </Button>,
      ]}
    >
      <TournamentForm
        name="createTournament"
        form={form}
        onFinish={onFinish}
        initialValues={state.success ? INITIAL_STATE : state.data}
        labelCol={{ span: 4 }}
      >
        {'error' in state && (
          <FormItem>
            <Alert message={state.error} type="error" />
          </FormItem>
        )}
        <TournamentFormItem
          name="name"
          label="Name"
          rules={[{ required: true, message: 'Please enter a name' }]}
          validateStatus={getValidateStatus(state, 'name', isPending)}
        >
          <Input />
        </TournamentFormItem>
        <TournamentFormItem
          name="format"
          label="Format"
          rules={[{ required: true, message: 'Please enter the format' }]}
          validateStatus={getValidateStatus(state, 'format', isPending)}
        >
          <FormatInput />
        </TournamentFormItem>
        <TournamentFormItem name="source" label="Source">
          <Select options={sources} />
        </TournamentFormItem>
        <TournamentFormItem
          name="data"
          label="Data"
          rules={[
            { required: true, message: 'Please enter the tournament data' },
          ]}
          validateStatus={getValidateStatus(state, 'data', isPending)}
        >
          <TextArea
            autoSize={{ minRows: 4, maxRows: 12 }}
            placeholder={dataPlaceholder}
          />
        </TournamentFormItem>
      </TournamentForm>
    </Modal>
  );
};

const AddTournament = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <Button
        type="primary"
        icon={<PlusCircleOutlined />}
        onClick={() => setIsModalOpen(true)}
      >
        Add tournament
      </Button>
      {isModalOpen && (
        <AddTournamentModal
          isOpen={isModalOpen}
          closeModal={() => setIsModalOpen(false)}
        />
      )}
    </>
  );
};

export default AddTournament;
