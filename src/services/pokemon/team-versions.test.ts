import { BattleRecord, TeamVersion, TeamVersionSummary } from '@/src/types/api';

import { TeamVersionService } from './team-versions';

const service = new TeamVersionService();

const INCINEROAR = `Incineroar @ Safety Goggles
Ability: Intimidate
Tera Type: Grass
EVs: 252 HP / 4 Atk / 252 SpD
Careful Nature
- Fake Out
- Knock Off
- Flare Blitz
- Parting Shot`;

const RILLABOOM = `Rillaboom @ Miracle Seed
Ability: Grassy Surge
- Grassy Glide
- Wood Hammer`;

const AMOONGUSS = `Amoonguss @ Rocky Helmet
Ability: Regenerator
- Spore
- Rage Powder`;

const version = (number: number, data: string): TeamVersion => ({
  version: number,
  data,
  createdAt: `2025-01-0${number}T00:00:00.000Z`,
});

const record = (wins: number, losses: number, ties = 0): BattleRecord => ({
  battles: wins + losses + ties,
  wins,
  losses,
  ties,
});

/** A version's summary, newest first as the service gives them */
const summaries = (...records: BattleRecord[]): TeamVersionSummary[] =>
  records
    .map((versionRecord, index) => ({
      version: index + 1,
      isCurrent: index === records.length - 1,
      record: versionRecord,
    }))
    .reverse();

describe('TeamVersionService.changes', () => {
  it('lists what changed in a set kept on the team', () => {
    const changed = `Incineroar @ Sitrus Berry
Ability: Blaze
Tera Type: Ghost
EVs: 252 HP / 252 SpD / 4 Spe
Sassy Nature
IVs: 0 Spe
- Fake Out
- Knock Off
- Will-O-Wisp
- Parting Shot`;

    expect(service.changes(INCINEROAR, changed)).toEqual([
      {
        species: 'Incineroar',
        change: 'changed',
        fields: [
          { field: 'item', from: 'Safety Goggles', to: 'Sitrus Berry' },
          { field: 'ability', from: 'Intimidate', to: 'Blaze' },
          { field: 'nature', from: 'Careful', to: 'Sassy' },
          { field: 'teraType', from: 'Grass', to: 'Ghost' },
          { field: 'moves', from: 'Flare Blitz', to: 'Will-O-Wisp' },
          {
            field: 'evs',
            from: '252 HP / 4 Atk / 252 SpD',
            to: '252 HP / 252 SpD / 4 Spe',
          },
          { field: 'ivs', to: '0 Spe' },
        ],
      },
    ]);
  });

  it('lists the Pokémon added and removed', () => {
    expect(
      service.changes(
        `${RILLABOOM}\n\n${INCINEROAR}`,
        `${INCINEROAR}\n\n${AMOONGUSS}`,
      ),
    ).toEqual([
      { species: 'Amoonguss', change: 'added', fields: [] },
      { species: 'Rillaboom', change: 'removed', fields: [] },
    ]);
  });

  it('pairs sets by species, ignoring order, spacing, case and form names', () => {
    const indeedee = `Indeedee-F @ Psychic Seed
Ability: Psychic Surge
- Follow Me
- Trick Room`;
    const rewritten = `Indeedee-Female @ psychic seed  \r\nAbility: Psychic Surge\r\n- Trick Room\r\n- Follow Me`;

    expect(
      service.changes(
        `${indeedee}\n\n${INCINEROAR}`,
        `\n${INCINEROAR}\n  \n\n${rewritten}\n`,
      ),
    ).toEqual([]);
  });
});

describe('TeamVersionService.summarize', () => {
  it('numbers each kept version newest first, with its changes and record', () => {
    const versions = [
      version(1, RILLABOOM),
      version(2, `${RILLABOOM}\n\n${AMOONGUSS}`),
      version(3, AMOONGUSS),
    ];
    const results = [
      { version: 1, battles: 3, wins: 2, losses: 1, ties: 0 },
      { version: 3, battles: 1, wins: 0, losses: 0, ties: 1 },
    ];

    expect(service.summarize(versions, results)).toEqual([
      {
        version: 3,
        isCurrent: true,
        data: AMOONGUSS,
        createdAt: '2025-01-03T00:00:00.000Z',
        changes: [{ species: 'Rillaboom', change: 'removed', fields: [] }],
        record: { battles: 1, wins: 0, losses: 0, ties: 1 },
      },
      {
        version: 2,
        isCurrent: false,
        data: `${RILLABOOM}\n\n${AMOONGUSS}`,
        createdAt: '2025-01-02T00:00:00.000Z',
        changes: [{ species: 'Amoonguss', change: 'added', fields: [] }],
        record: { battles: 0, wins: 0, losses: 0, ties: 0 },
      },
      {
        version: 1,
        isCurrent: false,
        data: RILLABOOM,
        createdAt: '2025-01-01T00:00:00.000Z',
        changes: undefined,
        record: { battles: 3, wins: 2, losses: 1, ties: 0 },
      },
    ]);
  });

  it('keeps the record of versions no longer kept, without their paste', () => {
    const results = [
      { version: 2, battles: 4, wins: 3, losses: 1, ties: 0 },
      // a version the team never reached
      { version: 9, battles: 1, wins: 1, losses: 0, ties: 0 },
    ];

    expect(
      service.summarize(
        [version(4, RILLABOOM), version(5, AMOONGUSS)],
        results,
      ),
    ).toEqual([
      expect.objectContaining({ version: 5, isCurrent: true }),
      expect.objectContaining({ version: 4, changes: undefined }),
      {
        version: 2,
        isCurrent: false,
        data: undefined,
        createdAt: undefined,
        changes: undefined,
        record: { battles: 4, wins: 3, losses: 1, ties: 0 },
      },
    ]);
  });
});

describe('TeamVersionService.winRate', () => {
  it('counts wins out of the battles with a result', () => {
    expect(service.winRate({ battles: 5, wins: 2, losses: 1, ties: 1 })).toBe(
      0.5,
    );
  });

  it('has none when no battle has a result', () => {
    expect(
      service.winRate({ battles: 2, wins: 0, losses: 0, ties: 0 }),
    ).toBeUndefined();
  });
});

describe('TeamVersionService.tone', () => {
  it('reads 55% wins and up as good, 45% as even, and less as bad', () => {
    expect(service.tone(record(11, 9))).toBe('good');
    expect(service.tone(record(9, 10, 1))).toBe('even');
    expect(service.tone(record(10, 10))).toBe('even');
    expect(service.tone(record(4, 6))).toBe('bad');
  });

  it('reads fewer than 5 battles with a result as too small to judge', () => {
    expect(service.tone({ battles: 6, wins: 4, losses: 0, ties: 0 })).toBe(
      'small',
    );
    expect(service.tone(record(4, 0, 1))).toBe('good');
  });

  it('has no tone without results', () => {
    expect(service.tone({ battles: 2, wins: 0, losses: 0, ties: 0 })).toBe(
      'none',
    );
  });
});

describe('TeamVersionService.trends', () => {
  it('compares each version with the last one before it with enough battles', () => {
    const trends = service.trends(
      summaries(record(2, 3), record(3, 0), record(0, 0), record(5, 1)),
    );

    // v2 and v3 have too few battles: v4 is compared with v1
    expect([...trends]).toEqual([[4, { versus: 1, points: 43 }]]);
  });

  it('counts the points between the win rates as shown, rounded', () => {
    const trends = service.trends(summaries(record(1, 2, 3), record(2, 1, 3)));

    // 17% and 33%, not the 16.7 points between 1/6 and 2/6
    expect(trends.get(2)).toEqual({ versus: 1, points: 16 });
  });
});

describe('TeamVersionService.best', () => {
  it('picks the highest win rate of the versions with enough battles', () => {
    expect(
      service.best(summaries(record(3, 2), record(4, 0), record(4, 1))),
    ).toBe(3);
  });

  it('breaks ties by battles with a result, then by the newest', () => {
    expect(service.best(summaries(record(9, 3), record(6, 2)))).toBe(1);
    expect(service.best(summaries(record(3, 2), record(3, 2)))).toBe(2);
  });

  it('has none until two versions have enough battles', () => {
    expect(service.best(summaries(record(5, 0), record(1, 0)))).toBeUndefined();
  });
});

describe('TeamVersionService.winRates', () => {
  it('lists the versions with results oldest first, with small samples', () => {
    const versions = summaries(record(2, 3), record(0, 0), record(1, 0, 1));

    expect(service.winRates(versions)).toEqual([
      { version: 1, winRate: 0.4, record: record(2, 3) },
      { version: 3, winRate: 0.5, record: record(1, 0, 1) },
    ]);
  });

  it('leaves out battles without a result', () => {
    const versions = summaries({ battles: 3, wins: 1, losses: 1, ties: 0 });

    expect(service.winRates(versions)).toEqual([
      { version: 1, winRate: 0.5, record: versions[0].record },
    ]);
  });

  it('keeps the newest versions up to the limit', () => {
    const versions = summaries(
      ...Array.from({ length: 22 }, () => record(1, 1)),
    );

    const charted = service.winRates(versions).map(({ version }) => version);
    expect(charted).toHaveLength(20);
    expect(charted[0]).toBe(3);
    expect(charted[19]).toBe(22);
    expect(service.winRates(versions, 2).map(({ version }) => version)).toEqual(
      [21, 22],
    );
  });
});

describe('TeamVersionService.total', () => {
  it('adds up the records of all the versions', () => {
    expect(
      service.total(
        summaries(record(2, 1, 1), { battles: 3, wins: 1, losses: 0, ties: 0 }),
      ),
    ).toEqual({ battles: 7, wins: 3, losses: 1, ties: 1 });
  });
});
