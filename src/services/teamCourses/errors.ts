export type TeamCourseErrorCode =
  | "NOT_FOUND"
  | "VALIDATION"
  | "PROPOSAL_CLOSED"
  | "COURSE_NOT_EDITABLE"
  | "COURSE_FINISHED"
  | "CONFLICT"
  | "SONG_NOT_FOUND"
  | "SONG_DIFFICULTY_UNAVAILABLE"
  | "CATALOG_UNAVAILABLE"
  | "BOT_API_UNAVAILABLE";

export class TeamCourseError extends Error {
  readonly code: TeamCourseErrorCode;
  readonly details?: string;

  constructor(code: TeamCourseErrorCode, message: string, details?: string) {
    super(message);
    this.name = "TeamCourseError";
    this.code = code;
    this.details = details;
  }
}

export function validationError(message: string, details?: string): never {
  throw new TeamCourseError("VALIDATION", message, details);
}
