export type ActivityModule = 'REVIEW' | 'ERRORS' | 'WRITING' | 'ORAL';

export interface StudyActivityLog {
  id: string;
  userId: string;
  activityDate: string;
  planTaskId: string | null;
  module: ActivityModule;
  durationMinutes: number;
  isMinimumViableDay: boolean;
  createdAt: string;
}
