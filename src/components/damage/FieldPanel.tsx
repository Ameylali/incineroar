import { Checkbox, Collapse, Flex, Segmented, Select } from 'antd';
import Text from 'antd/es/typography/Text';

import type {
  SideConditions,
  Terrain,
  Weather,
} from '@/src/services/pokemon/damage';

import { CalcFieldState, CalcSideId } from './types';

const WEATHERS: Weather[] = [
  'Sun',
  'Rain',
  'Sand',
  'Snow',
  'Hail',
  'Harsh Sunshine',
  'Heavy Rain',
  'Strong Winds',
];
const TERRAINS: Terrain[] = ['Electric', 'Grassy', 'Misty', 'Psychic'];

type FieldFlag =
  | 'gravity'
  | 'beadsOfRuin'
  | 'swordOfRuin'
  | 'tabletsOfRuin'
  | 'vesselOfRuin';

const FLAGS: { flag: FieldFlag; label: string }[] = [
  { flag: 'gravity', label: 'Gravity' },
  { flag: 'beadsOfRuin', label: 'Beads of Ruin' },
  { flag: 'swordOfRuin', label: 'Sword of Ruin' },
  { flag: 'tabletsOfRuin', label: 'Tablets of Ruin' },
  { flag: 'vesselOfRuin', label: 'Vessel of Ruin' },
];

const CONDITIONS: { condition: keyof SideConditions; label: string }[] = [
  { condition: 'reflect', label: 'Reflect' },
  { condition: 'lightScreen', label: 'Light Screen' },
  { condition: 'auroraVeil', label: 'Aurora Veil' },
  { condition: 'helpingHand', label: 'Helping Hand' },
  { condition: 'friendGuard', label: 'Friend Guard' },
  { condition: 'battery', label: 'Battery' },
  { condition: 'powerSpot', label: 'Power Spot' },
];

const SIDES: { side: CalcSideId; label: string }[] = [
  { side: 'mine', label: 'your side' },
  { side: 'theirs', label: 'their side' },
];

/** "Doubles · Sun · Reflect (their side)" */
export const fieldSummary = (field: CalcFieldState) =>
  [
    field.doubles === false ? 'Singles' : 'Doubles',
    field.weather,
    field.terrain && `${field.terrain} Terrain`,
    ...FLAGS.filter(({ flag }) => field[flag]).map(({ label }) => label),
    ...SIDES.flatMap(({ side, label }) =>
      CONDITIONS.filter(({ condition }) => field.sides[side][condition]).map(
        ({ label: condition }) => `${condition} (${label})`,
      ),
    ),
  ]
    .filter(Boolean)
    .join(' · ');

interface FieldPanelProps {
  field: CalcFieldState;
  onChange: (field: CalcFieldState) => void;
}

const FieldPanel = ({ field, onChange }: FieldPanelProps) => {
  const setCondition = (
    side: CalcSideId,
    condition: keyof SideConditions,
    on: boolean,
  ) =>
    onChange({
      ...field,
      sides: {
        ...field.sides,
        [side]: { ...field.sides[side], [condition]: on },
      },
    });

  return (
    <Collapse
      size="small"
      items={[
        {
          key: 'field',
          label: (
            <span>
              <Text strong>Field</Text>
              <Text type="secondary">{` · ${fieldSummary(field)}`}</Text>
            </span>
          ),
          children: (
            <Flex vertical gap="middle">
              <Flex gap="small" wrap align="center">
                <Segmented
                  aria-label="Battle type"
                  value={field.doubles === false ? 'Singles' : 'Doubles'}
                  onChange={(value) =>
                    onChange({ ...field, doubles: value === 'Doubles' })
                  }
                  options={['Doubles', 'Singles']}
                />
                <Select
                  allowClear
                  className="min-w-[9rem] flex-1"
                  aria-label="Weather"
                  placeholder="No weather"
                  value={field.weather}
                  onChange={(weather?: Weather) =>
                    onChange({ ...field, weather })
                  }
                  options={WEATHERS.map((value) => ({ value, label: value }))}
                />
                <Select
                  allowClear
                  className="min-w-[9rem] flex-1"
                  aria-label="Terrain"
                  placeholder="No terrain"
                  value={field.terrain}
                  onChange={(terrain?: Terrain) =>
                    onChange({ ...field, terrain })
                  }
                  options={TERRAINS.map((value) => ({
                    value,
                    label: `${value} Terrain`,
                  }))}
                />
              </Flex>
              <Flex gap="small" wrap>
                {FLAGS.map(({ flag, label }) => (
                  <Checkbox
                    key={flag}
                    checked={!!field[flag]}
                    onChange={({ target }) =>
                      onChange({ ...field, [flag]: target.checked })
                    }
                  >
                    {label}
                  </Checkbox>
                ))}
              </Flex>
              <table className="w-full border-collapse md:w-auto md:self-start">
                <thead>
                  <tr>
                    <th scope="col" className="pb-1 text-left">
                      <Text strong>Side</Text>
                    </th>
                    <th scope="col" className="w-[5rem] pb-1">
                      <Text strong>Yours</Text>
                    </th>
                    <th scope="col" className="w-[5rem] pb-1">
                      <Text strong>Theirs</Text>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {CONDITIONS.map(({ condition, label }) => (
                    <tr key={condition}>
                      <th
                        scope="row"
                        className="py-1 pr-2 text-left font-normal"
                      >
                        {label}
                      </th>
                      {SIDES.map(({ side, label: sideLabel }) => (
                        <td key={side} className="py-1 text-center">
                          <Checkbox
                            aria-label={`${label} on ${sideLabel}`}
                            checked={!!field.sides[side][condition]}
                            onChange={({ target }) =>
                              setCondition(side, condition, target.checked)
                            }
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Flex>
          ),
        },
      ]}
    />
  );
};

export default FieldPanel;
