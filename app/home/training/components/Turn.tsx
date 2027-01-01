import { Card } from 'antd';

import { type Turn } from '@/src/types/api';

import Action from './Action';

interface TurnProps {
  turn: Turn;
  /** Opens the damage calculator at the move in this position */
  onCalc?: (actionPosition: number) => void;
}

const Turn = ({ turn, onCalc }: TurnProps) => {
  return (
    <Card title={`Turn ${turn.index + 1}`}>
      {turn.actions.map((action, index) => (
        <Action
          key={index}
          action={action}
          onCalc={onCalc && (() => onCalc(index))}
        />
      ))}
    </Card>
  );
};

export default Turn;
