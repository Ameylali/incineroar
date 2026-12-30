import { useQuery } from '@tanstack/react-query';
import { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { teamQueryOptions } from '../hooks/team-queries';
import { tournamentQueryOptions } from '../hooks/tournament-queries';
import {
  battleQueryOptions,
  trainingQueryOptions,
} from '../hooks/training-queries';
import { isNotFoundError } from '../utils/http-errors';

export interface CustomBreadcrumbItemProps {
  section: string;
  currPath?: Route;
}

interface ItemTitleProps {
  name?: string;
  error: Error | null;
  currPath?: Route;
}

// Breadcrumbs render in the layout, above the error boundaries, so they use
// plain queries that never throw. The pages show the errors.
const ItemTitle = ({ name, error, currPath }: ItemTitleProps) => {
  if (name === undefined) {
    if (!error) return '…';
    return isNotFoundError(error) ? 'Not found' : 'Unavailable';
  }
  if (currPath) {
    return <Link href={currPath}>{name}</Link>;
  }
  return <>{name}</>;
};

export const TeamIdItem = ({
  section,
  currPath,
}: CustomBreadcrumbItemProps) => {
  const { data, error } = useQuery(teamQueryOptions(section));
  return <ItemTitle name={data?.name} error={error} currPath={currPath} />;
};

export const MetagameIdItem = ({
  section,
  currPath,
}: CustomBreadcrumbItemProps) => {
  const { data, error } = useQuery(tournamentQueryOptions(section));
  return (
    <ItemTitle name={data?.tournament.name} error={error} currPath={currPath} />
  );
};

export const TrainingIdItem = ({
  section,
  currPath,
}: CustomBreadcrumbItemProps) => {
  const { data, error } = useQuery(trainingQueryOptions(section));
  return (
    <ItemTitle name={data?.training.name} error={error} currPath={currPath} />
  );
};

export const BattleIdItem = ({
  section,
  currPath,
}: CustomBreadcrumbItemProps) => {
  const [, , trainingId] = usePathname()
    .split('/')
    .filter((val) => val !== '');
  const { data, error } = useQuery(battleQueryOptions(trainingId, section));
  return (
    <ItemTitle name={data?.battle.name} error={error} currPath={currPath} />
  );
};
