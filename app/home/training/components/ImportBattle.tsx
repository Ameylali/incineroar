import { InboxOutlined, PlusCircleOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Form, Input, Modal, Select } from 'antd';
import { useWatch } from 'antd/es/form/Form';
import FormItem from 'antd/es/form/FormItem';
import Dragger, { type DraggerProps } from 'antd/es/upload/Dragger';
import { useEffect, useMemo, useState } from 'react';

import { SHOWDOWN_USERNAME } from '@/src/constants/localstorage-keys';
import { optimisticBattles } from '@/src/hooks/optimistic-mutations';
import useFormAction, { getValidateStatus } from '@/src/hooks/useFormAction';
import { Training } from '@/src/types/api';
import {
  BattleDataSource,
  FormActionState,
  ImportBattlesFormData,
} from '@/src/types/form';
import { readFile } from '@/src/utils/file';
import { optimisticId } from '@/src/utils/optimistic-update';

import { importBattles } from '../actions';
import { parseFile } from './parseFile';

const ImportForm = Form<ImportBattlesFormData>;
const ImportFormItem = FormItem<ImportBattlesFormData>;

interface ImportBattlesModalProps {
  isOpen: boolean;
  closeModal: () => void;
  training: Training;
}

interface DataSource {
  label: string;
  value: BattleDataSource;
}

export const ImportBattlesModal = ({
  closeModal,
  isOpen,
  training,
}: ImportBattlesModalProps) => {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  const INITIAL_STATE: FormActionState<
    ImportBattlesFormData & { username: string }
  > = {
    success: false,
    data: {
      trainingId: training.id,
      source: 'showdown-sim-protocol',
      battles: [],
      username: localStorage.getItem(SHOWDOWN_USERNAME) ?? '',
    },
  };
  const { state, form, onFinish, isPending } =
    useFormAction<ImportBattlesFormData>(
      INITIAL_STATE,
      importBattles,
      (values) =>
        optimisticBattles(
          queryClient,
          training.id,
          values.battles.map((battle) => {
            const id = optimisticId();
            return {
              id,
              battle: {
                id,
                name: battle.name,
                notes: '',
                turns: [],
                createdAt: new Date().toISOString(),
              },
            };
          }),
        ),
    );
  const [files, setFiles] = useState<DraggerProps['fileList']>([]);
  const source = useWatch('source', form);
  const username = useWatch('username', form) as string | undefined;
  const sources = [
    {
      label: 'Showdown',
      value: 'showdown-sim-protocol',
    },
  ] satisfies ReadonlyArray<DataSource>;
  const acceptedFileExtension = useMemo(() => {
    switch (source) {
      case 'showdown-sim-protocol':
        return '.html';
      default:
        return '';
    }
  }, [source]);
  const intertecptOnFinish = async (data: ImportBattlesFormData) => {
    const battles: ImportBattlesFormData['battles'] = [];
    for (const file of files ?? []) {
      if (!file.originFileObj) {
        console.warn('Missing origin file data');
        battles.push({ name: '', data: '' });
        continue;
      }
      const content = await readFile(file.originFileObj);
      try {
        battles.push({
          name: file.name.replace('.html', ''),
          ...parseFile(content, username),
        });
      } catch (error) {
        console.warn('Failed to read replay', error);
        void message.error(`${file.name} is not a Showdown replay`);
        return;
      }
    }
    onFinish({
      ...data,
      battles,
    });
  };

  useEffect(() => {
    if (state.success) {
      if (username) {
        localStorage.setItem(SHOWDOWN_USERNAME, username.toLowerCase());
      }
      closeModal();
      form.resetFields();
    }
  }, [state.success, closeModal, form, training, username]);

  return (
    <Modal
      title="Import battles"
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
          Import
        </Button>,
      ]}
    >
      <ImportForm
        name="importBattles"
        form={form}
        initialValues={state}
        labelCol={{ span: 4 }}
        onFinish={(d) => void intertecptOnFinish(d)}
      >
        {'error' in state && (
          <FormItem>
            <Alert message={state.error} type="error" />
          </FormItem>
        )}
        <ImportFormItem name="trainingId" hidden>
          <Input />
        </ImportFormItem>
        <ImportFormItem
          name="source"
          label="Source"
          validateStatus={getValidateStatus(state, 'source', isPending)}
          required
        >
          <Select options={sources} />
        </ImportFormItem>
        <FormItem name="username" label="Username">
          <Input placeholder="Your showdown username" />
        </FormItem>
        <ImportFormItem name="battles">
          <Dragger
            multiple
            accept={acceptedFileExtension}
            beforeUpload={() => false}
            fileList={files}
            onChange={(info) => setFiles(info.fileList)}
          >
            <p className="ant-upload-drag-icon">
              <InboxOutlined />
            </p>
            <p className="ant-upload-text">
              Click or drag files to this area to upload
            </p>
          </Dragger>
        </ImportFormItem>
      </ImportForm>
    </Modal>
  );
};

interface ImportBattlesProps {
  training: Training;
}

const ImportBattles = ({ training }: ImportBattlesProps) => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <Button
        icon={<PlusCircleOutlined />}
        onClick={() => setIsModalOpen(true)}
      >
        Import battle
      </Button>
      {isModalOpen && (
        <ImportBattlesModal
          isOpen={isModalOpen}
          closeModal={() => setIsModalOpen(false)}
          training={training}
        />
      )}
    </>
  );
};

export default ImportBattles;
