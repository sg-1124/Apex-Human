/** Fixed rules the search engines follow (docs/01-prd.md §7.3). Pure. */

/** A business advertising a job for the role the product replaces is a buyer, not a job seeker. */
export const JOB_AD_RULE =
  "A business's own job post for a role that the product could replace or support counts as a BUYER (they have the need now). A person looking for a job is a job seeker, not a buyer.";

/** Staffing, virtual assistant and outsourcing agencies sell staff, so they are sellers when the user sells staff. */
export const AGENCY_RULE =
  "Staffing agencies, virtual assistant (VA) agencies, BPO and outsourcing companies are SELLERS (competitors) when the user sells staff or similar services. Never pick them as buyers.";

export const BUYER_DIRECTION_RULE =
  "Only pick people or businesses who would BUY what the user sells. Drop anyone offering, advertising or selling the same thing.";

export const EXCLUDE_RULE =
  "Exclude recruiters, directories, listicles, news articles, job boards and posts older than about a month.";

export const EMAIL_RULE = "Never invent an email address. Only give an email that appears word for word in the source text; otherwise leave it empty.";
