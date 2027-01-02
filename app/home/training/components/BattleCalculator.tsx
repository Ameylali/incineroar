import { Alert, Collapse, Skeleton } from 'antd';
import { Ref, startTransition, useMemo, useRef, useState } from 'react';

import DamageCalculator, {
  CalcScenario,
  preloadDamageCalculator,
} from '@/src/components/damage';
import {
  knownOptions,
  myOptions,
  scenarioAt,
} from '@/src/components/damage/options';
import { useTeamVersionsQuery } from '@/src/hooks/team-queries';
import { useCommonSetsQueries } from '@/src/hooks/tournament-queries';
import TeamService, { normalizePaste } from '@/src/services/pokemon/team';
import { tournamentFormatOf } from '@/src/services/pokemon/tournament-format';
import { Battle, Team, TeamVersionSummary } from '@/src/types/api';
import { battleKnowledge } from '@/src/utils/battle-knowledge';
import { isDoublesFormat } from '@/src/utils/battle-state';

/** What the calculator needs of a battle, saved or being edited */
export interface CalcBattle
  extends Pick<Battle, 'turns' | 'format' | 'teamSheets' | 'teamVersion'> {
  team?: Team;
}

interface BattleCalculatorProps {
  battle: CalcBattle;
  scenario?: CalcScenario;
  onAddToNotes?: (line: string) => void;
}

const teamService = new TeamService();

const LABELS = { mine: 'Your team', theirs: 'Rival' };

const setsOfVersion = (
  versions: TeamVersionSummary[] | undefined,
  wanted: number,
) => {
  const data = versions?.find(({ version }) => version === wanted)?.data;
  return data ? teamService.parseTeam(normalizePaste(data)) : undefined;
};

/**
 * The calculator with the battle's teams: the user's as it was in the battle,
 * and the rival's from what the battle showed and tournament teams run
 */
const BattleCalculator = ({
  battle,
  scenario,
  onAddToNotes,
}: BattleCalculatorProps) => {
  const { turns, teamSheets, format, team, teamVersion } = battle;
  const knowledge = useMemo(
    () => battleKnowledge({ turns, teamSheets }),
    [turns, teamSheets],
  );
  const versions = useTeamVersionsQuery(team?.id);
  // tournaments are filed under the regulation the battle's format names
  const tournamentFormat = format && tournamentFormatOf(format);
  const [commonSets] = useCommonSetsQueries(
    tournamentFormat ? [tournamentFormat] : [],
  );
  const options = useMemo(
    () => ({
      mine: myOptions({
        version: setsOfVersion(versions.data, teamVersion ?? 1),
        current: team?.parsedTeam,
        side: knowledge.p1,
      }),
      theirs: knownOptions(knowledge.p2, commonSets?.data?.sets),
    }),
    [versions.data, teamVersion, team, knowledge, commonSets?.data],
  );

  if (team && versions.isPending) return <Skeleton active />;
  return (
    <>
      {commonSets?.isError && (
        <Alert
          className="mb-2"
          type="warning"
          showIcon
          message="Couldn't load what tournament teams run: the rival's builds only have what the battle showed"
        />
      )}
      <DamageCalculator
        key={scenario?.id ?? 'default'}
        statSystem={
          teamService.statSystemOfFormat(format) ?? team?.statSystem ?? 'evs'
        }
        options={options}
        labels={LABELS}
        doubles={isDoublesFormat(format)}
        scenario={scenario}
        onAddToNotes={onAddToNotes}
      />
    </>
  );
};

/** The panel's state, and "Calc this move" opening it at a battle's move */
export const useCalcPanel = (
  battle: Pick<Battle, 'turns' | 'teamSheets' | 'format'>,
) => {
  const [open, setOpen] = useState(false);
  const [scenario, setScenario] = useState<CalcScenario>();
  const ref = useRef<HTMLDivElement>(null);
  // the same move twice starts over from the battle's state
  const opened = useRef(0);

  const calcMove = (turnPosition: number, actionPosition: number) => {
    preloadDamageCalculator();
    const moment = scenarioAt(
      battle,
      battleKnowledge(battle),
      turnPosition,
      actionPosition,
    );
    opened.current += 1;
    startTransition(() => {
      setScenario(
        moment && { ...moment, id: `${moment.id}-${opened.current}` },
      );
      setOpen(true);
    });
    ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  return { open, setOpen, scenario, calcMove, ref };
};

interface BattleCalculatorPanelProps extends BattleCalculatorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ref?: Ref<HTMLDivElement>;
}

/** A collapsed panel, so the calculator loads only when it opens */
export const BattleCalculatorPanel = ({
  open,
  onOpenChange,
  ref,
  ...props
}: BattleCalculatorPanelProps) => (
  <div
    ref={ref}
    className="scroll-mt-4"
    onMouseEnter={preloadDamageCalculator}
    onFocus={preloadDamageCalculator}
  >
    <Collapse
      activeKey={open ? ['calculator'] : []}
      onChange={(keys) => onOpenChange(keys.includes('calculator'))}
      items={[
        {
          key: 'calculator',
          label: 'Damage calculator',
          children: <BattleCalculator {...props} />,
        },
      ]}
    />
  </div>
);
