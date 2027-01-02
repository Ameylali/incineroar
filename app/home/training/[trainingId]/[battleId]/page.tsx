'use client';

import { EditOutlined } from '@ant-design/icons';
import { Button, Card, Flex, Tag } from 'antd';
import { PresetColorType } from 'antd/es/theme/interface';
import Text from 'antd/es/typography/Text';
import Title from 'antd/es/typography/Title';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { use, useEffect, useMemo, useState } from 'react';

import MarkdownText from '@/src/components/MarkdownText';
import TeamPreview from '@/src/components/TeamPreview';
import { useBattleQuery } from '@/src/hooks/training-queries';
import useUserQuery from '@/src/hooks/useUserQuery';
import { Battle } from '@/src/types/api';
import { battleKnowledge } from '@/src/utils/battle-knowledge';
import { battleResultLabel } from '@/src/utils/battle-result';

import {
  BattleCalculatorPanel,
  useCalcPanel,
} from '../../components/BattleCalculator';
import BattleTeams from '../../components/BattleTeams';
import EditBattle from '../../components/EditBattle';
import Turn from '../../components/Turn';

const BattleResultTagColorMap: Record<
  Exclude<Battle['result'], undefined>,
  keyof PresetColorType
> = {
  win: 'green',
  loose: 'red',
  tie: 'blue',
};

const Page = ({
  params,
  searchParams,
}: PageProps<'/home/training/[trainingId]/[battleId]'>) => {
  const { trainingId, battleId } = use(params);
  const { edit, quick } = use(searchParams);
  const [isEdit, setIsEdit] = useState(edit === 'true');
  const [isQuickEdit] = useState(quick === 'true');
  const { data } = useBattleQuery(trainingId, battleId);
  const { data: userData } = useUserQuery();
  const pathname = usePathname();
  const router = useRouter();
  const { battle } = data;
  const knowledge = useMemo(() => battleKnowledge(battle), [battle]);
  const { open, setOpen, scenario, calcMove, ref } = useCalcPanel(battle);

  useEffect(() => {
    const params = new URLSearchParams([
      ['edit', isEdit ? 'true' : 'false'],
      ['quick', isQuickEdit ? 'true' : 'false'],
    ]);
    router.replace(
      `/home/training/${trainingId}/${battleId}?${params.toString()}`,
    );
  }, [isEdit, pathname, router, trainingId, battleId, isQuickEdit]);
  if (isEdit) {
    return (
      <EditBattle
        trainingId={trainingId}
        battle={battle}
        teams={userData.teams}
        onCancel={() => setIsEdit(false)}
        onSuccess={() => setIsEdit(false)}
        isQuickEdit={isQuickEdit}
      />
    );
  }

  return (
    <>
      <Flex justify="space-between" align="start" gap="small">
        <Title level={2}>{battle.name}</Title>
        <Button
          icon={<EditOutlined />}
          aria-label="Edit battle"
          onClick={() => setIsEdit(true)}
        />
      </Flex>
      {battle.result && (
        <Text className="mb-3 block">
          {'Result: '}
          <Tag color={BattleResultTagColorMap[battle.result]}>
            {battleResultLabel(battle.result)}
          </Tag>
        </Text>
      )}
      <Flex className="mb-3" justify="space-between" wrap gap="small">
        {battle.season && battle.format && (
          <Text>{`${battle.season} - ${battle.format}`}</Text>
        )}
        {battle.team && (
          <Flex align="center" wrap gap="small">
            <Text>
              {'Team: '}
              <Link href={`/home/teams/${battle.team.id}`}>
                {battle.team.name}
              </Link>
              {` · v${battle.teamVersion ?? 1}`}
            </Text>
            <TeamPreview team={battle.team.parsedTeam} />
          </Flex>
        )}
      </Flex>
      <Flex vertical gap="small">
        <BattleTeams knowledge={knowledge} />
        <BattleCalculatorPanel
          ref={ref}
          open={open}
          onOpenChange={setOpen}
          battle={battle}
          scenario={scenario}
        />
        <Card title="Notes">
          <MarkdownText>{battle.notes}</MarkdownText>
        </Card>
        {battle.turns.map((turn, turnPosition) => (
          <Turn
            key={turnPosition}
            turn={turn}
            onCalc={(actionPosition) => calcMove(turnPosition, actionPosition)}
          />
        ))}
      </Flex>
    </>
  );
};

export default Page;
