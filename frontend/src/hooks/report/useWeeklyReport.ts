import { useQuery } from '@tanstack/react-query';
import { getWeeklyReport } from '../../api/report/getWeeklyReport';
import type { UseWeeklyReportParams } from '../../types/report';

export function useWeeklyReport({
  profileId,
  reportId,
}: UseWeeklyReportParams) {
  return useQuery({
    queryKey: ['weeklyReport', profileId, reportId],
    queryFn: () =>
      getWeeklyReport({
        profileId: profileId as number,
        reportId: reportId as number,
      }),
    enabled: Boolean(profileId && reportId),
    refetchOnMount: 'always',
    staleTime: 0,
  });
}
