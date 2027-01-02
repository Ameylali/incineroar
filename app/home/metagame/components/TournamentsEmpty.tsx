import { Button } from 'antd';

import TableEmpty from '@/src/components/TableEmpty';

interface TournamentsEmptyProps {
  isError: boolean;
  onRetry: () => void;
  emptyDescription: string;
}

const TournamentsEmpty = ({
  isError,
  onRetry,
  emptyDescription,
}: TournamentsEmptyProps) => {
  if (!isError) return <TableEmpty description={emptyDescription} />;
  return (
    <TableEmpty description="Could not load tournaments.">
      <Button onClick={onRetry}>Try again</Button>
    </TableEmpty>
  );
};

export default TournamentsEmpty;
