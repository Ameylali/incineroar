import { InboxOutlined, PlusCircleOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Form, Input, Modal, Select } from 'antd';
import { useWatch } from 'antd/es/form/Form';
import FormItem from 'antd/es/form/FormItem';
import Dragger, { type DraggerProps } from 'antd/es/upload/Dragger';
import { useEffect, useMemo, useRef, useState } from 'react';

import { SHOWDOWN_USERNAME } from '@/src/constants/localstorage-keys';
import { MAX_REPLAY_LINKS_PER_IMPORT } from '@/src/constants/training-limits';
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
import {
  fetchReplayBattles,
  parseReplayLinks,
  REPLAY_FETCH_TIMEOUT_MS,
} from './replayLinks';

const ImportForm = Form<ImportBattlesFormData>;
const ImportFormItem = FormItem<ImportBattlesFormData>;

const validateReplayLinks = (_rule: unknown, value?: string) => {
  const { error } = parseReplayLinks(value);
  return error ? Promise.reject(new Error(error)) : Promise.resolve();
};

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
  const [isFetching, setIsFetching] = useState(false);
  const replayRequests = useRef<AbortController | null>(null);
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
  const intertecptOnFinish = async ({
    replayLinks,
    ...data
  }: ImportBattlesFormData & { replayLinks?: string }) => {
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
    const { links } = parseReplayLinks(replayLinks);
    if (links.length > 0) {
      replayRequests.current?.abort();
      const requests = new AbortController();
      replayRequests.current = requests;
      const timeout = setTimeout(
        () => requests.abort(),
        REPLAY_FETCH_TIMEOUT_MS,
      );
      setIsFetching(true);
      const replays = await fetchReplayBattles(
        links,
        username,
        requests.signal,
      );
      clearTimeout(timeout);
      // the modal closed or the form was sent again
      if (replayRequests.current !== requests) return;
      replayRequests.current = null;
      setIsFetching(false);
      if (replays.errors.length > 0) {
        form.setFields([
          // @ts-expect-error the links are not part of the action's data
          { name: 'replayLinks', errors: replays.errors },
        ]);
        return;
      }
      battles.push(...replays.battles);
    }
    onFinish({
      ...data,
      battles,
    });
  };

  useEffect(
    () => () => {
      replayRequests.current?.abort();
      replayRequests.current = null;
    },
    [],
  );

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
          loading={isPending || isFetching}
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
        >
          <Select options={sources} />
        </ImportFormItem>
        <FormItem name="username" label="Username">
          <Input placeholder="Your showdown username" />
        </FormItem>
        <ImportFormItem name="battles" label="Files">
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
        <FormItem
          name="replayLinks"
          label="Links"
          extra={`Showdown replay links, one per line, up to ${MAX_REPLAY_LINKS_PER_IMPORT}`}
          rules={[{ validator: validateReplayLinks }]}
        >
          <Input.TextArea
            autoSize={{ minRows: 2, maxRows: 6 }}
            placeholder="https://replay.pokemonshowdown.com/…"
          />
        </FormItem>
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
