import { PlusCircleOutlined } from '@ant-design/icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App, Button, ButtonProps } from 'antd';

import { optimisticBattles } from '@/src/hooks/optimistic-mutations';
import { optimisticId } from '@/src/utils/optimistic-update';

import { createBattle } from '../actions';

interface NewBattleProps {
  trainingId?: string;
  onError?: (message: string) => void;
  type?: ButtonProps['type'];
}

const NewBattle = ({ trainingId, onError, ...props }: NewBattleProps) => {
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  const { mutate, isPending } = useMutation({
    mutationFn: async () => {
      if (!trainingId) throw new Error('Missing training ID');
      const result = await createBattle(trainingId);
      if (!result.battle) {
        throw new Error(
          result.message ?? 'Could not create new battle. Try again',
        );
      }
      return result.battle;
    },
    onMutate: () => {
      if (!trainingId) throw new Error('Missing training ID');
      const id = optimisticId();
      return optimisticBattles(queryClient, trainingId, [
        {
          id,
          battle: {
            id,
            name: `Battle on ${new Date().toLocaleDateString()}`,
            notes: '',
            turns: [],
            createdAt: new Date().toISOString(),
          },
        },
      ]);
    },
    onError: (error) => {
      console.error('Failed to create battle', error);
      if (onError) onError(error.message);
      else void message.error(error.message);
    },
    onSettled: (_data, error, _variables, update) => update?.settle(!error),
  });

  if (!trainingId) {
    return null;
  }

  return (
    <Button
      type={props.type ?? 'primary'}
      icon={<PlusCircleOutlined />}
      onClick={() => mutate()}
      loading={isPending}
    >
      New battle
    </Button>
  );
};

export default NewBattle;
