'use client';

import { Tabs } from 'antd';
import { use } from 'react';

import { useTrainingAnalysisQuery } from '@/src/hooks/training-queries';

import {
  createAnalyticsTabItems,
  NoBattlesAlert,
} from '../../components/AnalyticsTabs';

const Page = ({ params }: PageProps<'/home/training/[trainingId]/analyze'>) => {
  const { trainingId } = use(params);
  const { data } = useTrainingAnalysisQuery(trainingId);

  const items = createAnalyticsTabItems(data.analysis);

  return (
    <>
      <NoBattlesAlert analysis={data.analysis} />
      <Tabs items={items} />
    </>
  );
};

export default Page;
