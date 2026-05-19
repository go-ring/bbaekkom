import { useQuery } from '@tanstack/react-query';
import { getReportCalendar } from '../../api/report/getReportCalendar';
import type { UseReportCalendarParams } from '../../types/report';

export function useReportCalendar({
  profileId,
  year,
  month,
}: UseReportCalendarParams) {
  return useQuery({
    queryKey: ['reportCalendar', profileId, year, month],
    queryFn: () =>
      getReportCalendar({
        profileId: profileId as number,
        year,
        month,
      }),
    enabled: Boolean(profileId && year && month),
    refetchOnMount: 'always',
    staleTime: 0,
  });
}
