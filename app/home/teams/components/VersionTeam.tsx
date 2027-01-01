import { Flex, theme } from 'antd';

import PokemonSprite from '@/src/components/PokemonSprite';
import TeamService, { normalizePaste } from '@/src/services/pokemon/team';
import { PokemonChange } from '@/src/types/api';
import { normalizeSpeciesName, toId } from '@/src/utils/string';

const teamService = new TeamService();

const speciesId = (species: string) => toId(normalizeSpeciesName(species));

interface VersionTeamProps {
  data?: string;
  changes?: PokemonChange[];
}

/** The sprites of a version's team, ringed when added or changed in it */
const VersionTeam = ({ data, changes = [] }: VersionTeamProps) => {
  const { token } = theme.useToken();
  if (!data) return null;
  const changed = new Map(
    changes.map(({ species, change }) => [speciesId(species), change]),
  );
  const rings = { added: token.colorChartWin, changed: token.colorLink };

  return (
    <Flex wrap gap={4}>
      {teamService.parseTeam(normalizePaste(data)).map(({ species }, index) => {
        const change = species && changed.get(speciesId(species));
        const ring = change && change !== 'removed' ? change : undefined;
        return (
          <div
            key={index}
            className="relative h-8 w-8 rounded-full"
            style={ring && { boxShadow: `inset 0 0 0 2px ${rings[ring]}` }}
          >
            <PokemonSprite pokemon={species} width={32} height={32} />
            {ring && <span className="sr-only">{ring}</span>}
          </div>
        );
      })}
    </Flex>
  );
};

export default VersionTeam;
