import { capLabel } from "@/lib/agentTypes";

/** An error whose message is safe and useful to show the user as is. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

/** The text a user sees for a failed job. Anything that is not a UserFacingError gets a fixed line. */
export function userMessageOf(err: unknown, kind: string): string {
  if (err instanceof UserFacingError) return err.message;
  return `${capLabel(kind)} failed. Please try again.`;
}
