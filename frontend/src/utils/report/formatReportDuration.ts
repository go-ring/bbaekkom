type DurationValue = number | string | null | undefined;

type DurationFormatOptions = {
  minimumMinutes?: number;
};

function formatReportDurationMinutes(
  value: DurationValue,
  options: DurationFormatOptions = {},
) {
  const minutes = Number(value ?? 0);
  const minimumMinutes = options.minimumMinutes ?? 0;

  if (!Number.isFinite(minutes) || minutes <= 0) {
    return minimumMinutes > 0 ? formatMinutes(minimumMinutes) : '0분';
  }

  return formatMinutes(Math.max(minimumMinutes, Math.round(minutes)));
}

export function formatReportDurationSeconds(
  value: DurationValue,
  options: DurationFormatOptions = {},
) {
  const seconds = Number(value ?? 0);

  if (!Number.isFinite(seconds) || seconds <= 0) {
    return '0분';
  }

  const minutes = Math.round(seconds / 60);

  return formatReportDurationMinutes(minutes, options);
}

export function formatReportDurationBetween(
  startedAt: string,
  endedAt: string,
  options: DurationFormatOptions = { minimumMinutes: 1 },
) {
  const started = new Date(startedAt).getTime();
  const ended = new Date(endedAt).getTime();

  if (
    !Number.isFinite(started) ||
    !Number.isFinite(ended) ||
    ended <= started
  ) {
    return '0분';
  }

  const minutes = Math.round((ended - started) / 1000 / 60);

  return formatReportDurationMinutes(minutes, options);
}

function formatMinutes(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours > 0 && remainingMinutes > 0) {
    return `${hours}시간 ${remainingMinutes}분`;
  }

  if (hours > 0) {
    return `${hours}시간`;
  }

  return `${minutes}분`;
}
