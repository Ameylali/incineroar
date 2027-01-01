import { CloseOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Select } from 'antd';
import Text from 'antd/es/typography/Text';
import { Fragment } from 'react';

import { MatchupOpponents } from '../../hooks/useMatchupOpponents';
import { MIN_BUILD_SHARE } from '../../services/pokemon/metagame';
import { SpreadPreset } from '../../services/pokemon/speed';
import { StatSystem } from '../../types/api';
import TableEmpty from '../TableEmpty';

export const SPEED_PRESETS: Record<
  SpreadPreset,
  { label: string; spread: Record<StatSystem, string> }
> = {
  fastest: {
    label: 'Fastest',
    spread: { evs: '252 EVs, +Spe nature', sp: '32 SP, +Spe nature' },
  },
  max: {
    label: 'Max',
    spread: { evs: '252 EVs, neutral nature', sp: '32 SP, neutral nature' },
  },
  neutral: {
    label: 'Neutral',
    spread: { evs: 'no EVs, neutral nature', sp: 'no SP, neutral nature' },
  },
  slowest: {
    label: 'Slowest',
    spread: { evs: 'no EVs, 0 IVs, -Spe nature', sp: 'no SP, -Spe nature' },
  },
};

export const percent = (share: number) =>
  share < 0.005 ? '<1%' : `${Math.round(share * 100)}%`;

const count = (amount: number, noun: string) =>
  `${amount.toLocaleString('en-US')} ${noun}${amount === 1 ? '' : 's'}`;

interface OpponentPickerProps {
  opponents: MatchupOpponents;
  statSystem: StatSystem;
}

/** Picks the Pokémon to compare the team with, and says how each top 50 went */
const OpponentPicker = ({ opponents, statSystem }: OpponentPickerProps) => {
  const {
    format,
    comparisons,
    tops,
    topFormats,
    usageOf,
    formats,
    otherFormats,
    speciesOptions,
    loadingPokedex,
    species,
    setSpecies,
    preset,
    setPreset,
    otherFormat,
    setOtherFormat,
    compare,
    removeComparison,
    added,
    addTop,
    removeTop,
  } = opponents;
  // The top 50 whose builds are all too rare to list
  const unlistedOf = (topFormat: string) =>
    (usageOf(topFormat)?.data?.pokemon ?? [])
      .filter(({ builds }) => builds.length === 0)
      .map(({ species }) => species);

  return (
    <>
      <Flex gap="small" wrap>
        <Select
          showSearch
          allowClear
          className="min-w-[12rem] flex-1"
          placeholder="Compare with a Pokémon"
          aria-label="Pokémon to compare with"
          loading={loadingPokedex}
          value={species}
          onChange={setSpecies}
          options={speciesOptions}
        />
        <Select
          className="min-w-[12rem] flex-1"
          aria-label="Their Speed spread"
          value={preset}
          onChange={setPreset}
          options={Object.entries(SPEED_PRESETS).map(
            ([value, { label, spread }]) => ({
              value,
              label: `${label}: ${spread[statSystem]}`,
            }),
          )}
        />
        <Button
          icon={<PlusOutlined />}
          disabled={!species}
          onClick={species ? () => compare(species) : undefined}
        >
          Compare
        </Button>
        <Button
          icon={<PlusOutlined />}
          loading={usageOf(format)?.isFetching}
          disabled={added(format)}
          onClick={() => addTop(format)}
        >
          {`Top 50 of ${format}`}
        </Button>
        <Select
          showSearch
          allowClear
          className="min-w-[12rem] flex-1"
          placeholder="Another format"
          aria-label="Another format"
          loading={formats.isLoading}
          value={otherFormat}
          onChange={setOtherFormat}
          options={otherFormats?.map((each) => ({
            value: each.format,
            label: `${each.format} · ${count(each.tournaments, 'tournament')}`,
          }))}
          notFoundContent={
            formats.isLoading ? (
              <Text type="secondary">Loading formats…</Text>
            ) : formats.isError ? (
              <Flex gap="small" align="center" justify="space-between">
                <Text type="danger">{"Couldn't load the formats"}</Text>
                <Button size="small" onClick={() => void formats.refetch()}>
                  Retry
                </Button>
              </Flex>
            ) : (
              <TableEmpty description="No other format has tournament teams" />
            )
          }
        />
        <Button
          icon={<PlusOutlined />}
          loading={otherFormat ? usageOf(otherFormat)?.isFetching : false}
          disabled={!otherFormat || added(otherFormat)}
          onClick={otherFormat ? () => addTop(otherFormat) : undefined}
        >
          {`Top 50 of ${otherFormat ?? 'another format'}`}
        </Button>
      </Flex>
      {(comparisons.length > 0 || tops.length > 0) && (
        <Flex gap="small" wrap>
          {comparisons.map((comparison) => (
            <Button
              key={comparison.key}
              size="small"
              icon={<CloseOutlined />}
              iconPosition="end"
              aria-label={`Stop comparing with ${comparison.species} (${SPEED_PRESETS[comparison.preset].label})`}
              onClick={() => removeComparison(comparison.key)}
            >
              {`${comparison.species} · ${SPEED_PRESETS[comparison.preset].label}`}
            </Button>
          ))}
          {tops.map((top) => (
            <Button
              key={`${top.format}-${top.preset}`}
              size="small"
              icon={<CloseOutlined />}
              iconPosition="end"
              aria-label={`Stop comparing with the top 50 of ${top.format} (${SPEED_PRESETS[top.preset].label})`}
              onClick={() => removeTop(top)}
            >
              {`Top 50 of ${top.format} · ${SPEED_PRESETS[top.preset].label}`}
            </Button>
          ))}
        </Flex>
      )}
      {topFormats.map((topFormat) => {
        const usage = usageOf(topFormat);
        const unlisted = unlistedOf(topFormat);
        return (
          <Fragment key={topFormat}>
            {usage?.isError && (
              <Alert
                type="warning"
                showIcon
                message={`Couldn't load the top 50 of ${topFormat}`}
                action={
                  <Button size="small" onClick={() => void usage.refetch()}>
                    Retry
                  </Button>
                }
              />
            )}
            {usage?.data &&
              (usage.data.pokemon.length > 0 ? (
                <Text type="secondary">
                  {`The ${usage.data.pokemon.length} most used Pokémon in ${topFormat} on ${count(usage.data.teams, 'team')} from ${count(usage.data.tournaments, 'tournament')}`}
                </Text>
              ) : (
                <Alert
                  type="info"
                  showIcon
                  message={`No tournament teams in ${topFormat} yet`}
                />
              ))}
            {unlisted.length > 0 && (
              <Text type="secondary">
                {`Not listed, as no build is on ${percent(MIN_BUILD_SHARE)} of ${unlisted.length === 1 ? 'its' : 'their'} sets: ${unlisted.join(', ')}`}
              </Text>
            )}
          </Fragment>
        );
      })}
    </>
  );
};

export default OpponentPicker;
