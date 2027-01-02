import { Skeleton, Tabs, TabsProps } from 'antd';
import dynamic from 'next/dynamic';
import { FocusEvent, useState } from 'react';

import { useSaveTeamVersionMutation } from '../../hooks/team-queries';
import useIsMobile from '../../hooks/useIsMobile';
import { useMatchupOpponents } from '../../hooks/useMatchupOpponents';
import { PokemonSet } from '../../services/pokemon';
import {
  SetChanges,
  slotsOf,
  withSetChanges,
} from '../../services/pokemon/set-changes';
import TeamService from '../../services/pokemon/team';
import { StatSystem } from '../../types/api';
import { CalculatorErrorBoundary } from '../damage';
import SpeedTiers from '../SpeedTiers';

// The damage calculator's data is large, so it loads with its view
const loadDamage = () => import('./DamageMatchups');

const preloadDamage = () => {
  loadDamage().catch(() => undefined);
};

const DamageMatchups = dynamic(loadDamage, {
  loading: () => <Skeleton active paragraph={{ rows: 8 }} />,
});

// Keyboard users reach the Damage tab through the tab list
const preloadOnTabFocus = (event: FocusEvent<HTMLElement>) => {
  if (event.target.getAttribute('role') === 'tab') preloadDamage();
};

const teamService = new TeamService();

interface MatchupsProps {
  teamId: string;
  /** The team's paste, that the preview's changes are saved to */
  paste: string;
  /** The paste's sets */
  team: Partial<PokemonSet>[];
  statSystem: StatSystem;
  /** The team's format, whose tournaments give the top 50 to compare with */
  format: string;
}

/**
 * How the team fares against other Pokémon, in Speed or in damage. Both
 * views share the Pokémon it's compared with, and the preview's changes
 */
const Matchups = ({
  teamId,
  paste,
  team,
  statSystem,
  format,
}: MatchupsProps) => {
  const isMobile = useIsMobile();
  // The preview's changes to each team set, by its place and species
  const [changes, setChanges] = useState<Record<string, SetChanges>>({});
  const saveVersion = useSaveTeamVersionMutation(teamId);
  const opponents = useMatchupOpponents(format);

  const saveChanges = () => {
    const saved = changes;
    const edits = new Map(
      slotsOf(team).flatMap(({ index, key }) =>
        saved[key] ? [[index, saved[key]] as const] : [],
      ),
    );
    const edited = teamService.editSets(paste, (set, index) => {
      const edit = edits.get(index);
      return edit && withSetChanges(set, edit);
    });
    saveVersion.mutate(edited, {
      // The team has them now, unless they changed as it saved
      onSuccess: () =>
        setChanges((current) => (current === saved ? {} : current)),
    });
  };

  const props = {
    team,
    statSystem,
    format,
    opponents,
    preview: {
      changes,
      onChange: setChanges,
      onSave: saveChanges,
      saving: saveVersion.isPending,
    },
  };

  const items: TabsProps['items'] = [
    { key: 'speed', label: 'Speed', children: <SpeedTiers {...props} /> },
    {
      key: 'damage',
      label: <span onMouseEnter={preloadDamage}>Damage</span>,
      children: (
        <CalculatorErrorBoundary>
          <DamageMatchups {...props} />
        </CalculatorErrorBoundary>
      ),
    },
  ];

  return (
    <Tabs
      tabPosition={isMobile ? 'top' : 'left'}
      items={items}
      destroyOnHidden
      onFocus={preloadOnTabFocus}
    />
  );
};

export default Matchups;
