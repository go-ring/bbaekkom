import { useQuery } from '@tanstack/react-query';
import { getDailyReports } from '../../api/report/getDailyReports';
import type { UseDailyReportsParams } from '../../types/report';

export function useDailyReports({ profileId, date }: UseDailyReportsParams) {
  return useQuery({
    queryKey: ['dailyReports', profileId, date],
    queryFn: () =>
      getDailyReports({
        profileId: profileId as number,
        date,
      }),
    enabled: Boolean(profileId && date),
    refetchOnMount: 'always',
    staleTime: 0,
  });
}
