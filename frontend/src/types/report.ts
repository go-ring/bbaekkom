import type { SimulationNodeDatum } from 'd3-force';
import type { ProfileColorTone } from './mypage';
import type { EmotionCode } from '../utils/report/formatEmotionName';

export type ReportCalendarDay = {
  date: string;
  dailyReportCount: number;
  dailyChatSessionIds: string[];
  weeklyReportId: number | null;
};

export type ReportCalendar = {
  year: number;
  month: number;
  days: ReportCalendarDay[];
};

type DailyReportItem = {
  chatSessionId: string;
  characterId: number;
  characterName: string;
  thumbnailImageUrl: string;
  startedAt: string;
  endedAt: string;
  conversationSummary: string;
};

type DailyWeeklyReportSummary = {
  reportId: number;
  periodStartDate: string;
  periodEndDate: string;
  totalChatSessions: number | string;
  totalChatDurationSeconds: number | string;
  createdAt: string;
  reportYear?: number;
  reportWeek?: number;
};

export type DailyReports = {
  date: string;
  dailyReports: DailyReportItem[];
  weeklyReport: DailyWeeklyReportSummary | null;
};

export type ReportKeyword = {
  reportKeywordId: number;
  keyword: string;
  frequency: number;
};

export type ParentingGuideStep = {
  step: number;
  title: string;
  action?: string;
  details: string[];
};

type ParentingGuideContent = {
  observation: string;
  guides: ParentingGuideStep[];
};

export type ParentingGuide = {
  category: 'COMMUNICATION' | 'EDUCATION' | string;
  content: string | ParentingGuideContent;
};

type EmotionScore = {
  emotionName: EmotionCode | string;
  score: number;
};

export type WeeklyReportDetail = {
  profileId: number;
  name: string;
  birthDate: string;
  gender: 'MALE' | 'FEMALE' | null;
  reportId: number;
  periodStartDate: string;
  periodEndDate: string;
  totalChatSessions: number;
  totalChatDurationSeconds: number;
  daysAfterBirth: number;
  developmentLevelSnapshot: number;
  createdAt: string;
  keywords: {
    totalWordSpoken: number;
    topWords: ReportKeyword[];
  };
  parentingRecommendation: {
    parentingGuides: ParentingGuide[];
    parentingRecommendationSummary: string;
  };
  emotionState: {
    emotionScores: EmotionScore[];
    emotionSummary: string;
  };
  developmentStatus: {
    mluScore: number;
    mluPeerAvgScore: number | null;
    sentenceCompletenessPct: number;
    contextUnderstandingScore: number;
    developmentSummary: string;
  };
};

export type ChatReportDetail = {
  profileId: number;
  chatSessionId: string;
  character: {
    characterId: number;
    characterName: string;
    thumbnailImageUrl: string;
  };
  chatSession: {
    actualDurationSeconds: number;
    startedAt: string;
    endedAt: string;
  };
  summary: {
    conversationSummary: string;
  };
};

export type ChatMessage = {
  messageId: number;
  senderType: 'USER' | 'SYSTEM';
  content: string;
  isInterrupted: boolean | null;
  createdAt: string;
};

export type ChatMessagesResponse = {
  chatSessionId: string;
  messages: ChatMessage[];
  hasNext: boolean;
  nextCursor: number | null;
};

export type GetChatMessagesParams = {
  profileId: number;
  chatSessionId: string;
  cursor?: number;
  size?: number;
};

export type GetChatReportParams = {
  profileId: number;
  chatSessionId: string;
};

export type GetDailyReportsParams = {
  profileId: number;
  date: string;
};

export type GetReportCalendarParams = {
  profileId: number;
  year: number;
  month: number;
};

export type GetWeeklyReportParams = {
  profileId: number;
  reportId: number;
};

export type UseChatMessagesParams = {
  profileId: number | null;
  chatSessionId: string | null;
  size?: number;
};

export type UseChatReportParams = {
  profileId: number | null;
  chatSessionId: string | null;
};

export type UseDailyReportsParams = {
  profileId: number | null;
  date: string;
};

export type UseReportCalendarParams = {
  profileId: number | null;
  year: number;
  month: number;
};

export type UseWeeklyReportParams = {
  profileId: number | null;
  reportId: number | null;
};

export type ReportCalendarProps = {
  year: number;
  month: number;
  days: ReportCalendarDay[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onChangeMonth: (offset: number) => void;
};

export type ReportCalendarLegendDotProps = {
  className: string;
  label: string;
};

export type ReportListSectionProps = {
  report: DailyReports;
  profileColorTone?: ProfileColorTone;
  profileName?: string;
  status?: 'default' | 'loading';
  onChatReportPress: (chatSessionId: string) => void;
  onWeeklyReportPress: (reportId: number) => void;
};

export type WeeklyReportCardProps = {
  report: DailyWeeklyReportSummary;
  profileColorTone: ProfileColorTone;
  profileName: string;
  onPress: () => void;
};

export type ChatReportCardProps = {
  item: DailyReportItem;
  onPress: () => void;
};

export type ReportStateCardProps = {
  title: string;
  description: string;
  tone?: 'default' | 'error';
};

export type WordCloudProps = {
  words: ReportKeyword[];
};

export type WordCloudNode = SimulationNodeDatum & {
  id: number;
  text: string;
  value: number;
  fontSize: number;
  color: string;
  width: number;
  height: number;
  targetX: number;
  targetY: number;
};

export type ChatDetailScreenProps = {
  chatSessionId: string | null;
  onBack: () => void;
};

export type ChatReportDetailScreenProps = {
  chatSessionId: string | null;
  onBack: () => void;
  onChatDetailPress: (chatSessionId: string) => void;
};

export type ReportVisibleMonth = {
  year: number;
  month: number;
};

export type ReportScreenProps = {
  selectedDate: string;
  visibleMonth: ReportVisibleMonth;
  onChangeSelectedDate: (date: string) => void;
  onChangeVisibleMonth: (visibleMonth: ReportVisibleMonth) => void;
  onChatReportPress: (chatSessionId: string) => void;
  onWeeklyReportPress: (reportId: number) => void;
};

export type WeeklyReportDetailScreenProps = {
  reportId: number | null;
  onBack: () => void;
};

export type WeeklyReportSectionProps = {
  availableHeight?: number;
  report: WeeklyReportDetail;
};

export type ParentingGuideCardProps = {
  guide: ParentingGuide;
};

export type EmotionDonutProps = {
  scores: EmotionScore[];
};

export type EmotionBarProps = {
  color: string;
  score: number;
};

export type DevelopmentBarsProps = {
  report: WeeklyReportDetail;
};
