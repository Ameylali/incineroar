'use client';

import { CopyOutlined } from '@ant-design/icons';
import { Button, Flex, Tabs, Tag } from 'antd';
import Text from 'antd/es/typography/Text';
import Title from 'antd/es/typography/Title';
import { use } from 'react';

import MarkdownText from '@/src/components/MarkdownText';
import Matchups from '@/src/components/matchups/Matchups';
import PokemonSet from '@/src/components/PokemonSet';
import { useTeamQuery } from '@/src/hooks/team-queries';
import useCopyToClipboard from '@/src/hooks/useCopyToClipboard';

import TeamVersions from '../components/TeamVersions';

const Page = ({ params }: PageProps<'/home/teams/[id]'>) => {
  const { id } = use(params);
  const { data } = useTeamQuery(id);
  const copy = useCopyToClipboard();

  return (
    <Flex vertical>
      <Flex
        justify="space-between"
        align="center"
        wrap
        gap="small"
        className="mb-3"
      >
        <Title level={2}>{data.name}</Title>
        <Button
          icon={<CopyOutlined />}
          onClick={() =>
            void copy(data.data.trim(), 'Team copied as a Showdown paste')
          }
        >
          Copy Showdown paste
        </Button>
      </Flex>
      <Flex justify="space-between" align="center" wrap gap="small">
        <Text>{`${data.season} - ${data.format}`}</Text>
        <Flex wrap>
          {data.tags.map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
        </Flex>
      </Flex>
      <MarkdownText>{data.description}</MarkdownText>
      <Tabs
        defaultActiveKey="sets"
        items={[
          {
            key: 'sets',
            label: 'Sets',
            children: (
              <Flex wrap>
                {data.parsedTeam.map((pokemon, index) => (
                  <div
                    key={pokemon.species || index}
                    className="w-full md:w-1/2"
                  >
                    <PokemonSet
                      pokemon={pokemon}
                      statSystem={data.statSystem}
                    />
                  </div>
                ))}
              </Flex>
            ),
          },
          {
            key: 'matchups',
            label: 'Matchups',
            children: (
              <Matchups
                teamId={id}
                paste={data.data}
                team={data.parsedTeam}
                statSystem={data.statSystem}
                format={data.format}
              />
            ),
          },
          {
            key: 'versions',
            label: 'Versions',
            children: <TeamVersions teamId={id} statSystem={data.statSystem} />,
          },
        ]}
      />
    </Flex>
  );
};

export default Page;
