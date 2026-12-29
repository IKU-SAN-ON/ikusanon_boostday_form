export type TeamCourseFormValues = {
  name: string;
  announcementChannelId: string;
  startsAt: string;
  topicDeadline: string;
  songDeadline: string;
  endsAt: string;
};

export type TeamCourseFormResult = {
  error?: string;
};
