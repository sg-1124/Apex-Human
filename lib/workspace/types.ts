import type { agentConfig, agentStates, agents, messages, teamMembers, teams } from "@/lib/db/schema";

export type Agent = typeof agents.$inferSelect;
export type Team = typeof teams.$inferSelect;
export type AgentConfig = typeof agentConfig.$inferSelect;
export type AgentState = typeof agentStates.$inferSelect;
export type TeamMembers = typeof teamMembers.$inferSelect;
export type Message = typeof messages.$inferSelect;

export type WorkspaceData = {
  agents: Agent[];
  teams: Team[];
  config: AgentConfig[];
  states: AgentState[];
  teamMembers: TeamMembers[];
  /** Messages grouped by thread key (`agent_id`; for a team chat it is the team id). */
  chats: Record<string, Message[]>;
};

export type NavCounts = { pendingLeads: number; unsentDrafts: number };

export const EMPTY_WORKSPACE: WorkspaceData = {
  agents: [],
  teams: [],
  config: [],
  states: [],
  teamMembers: [],
  chats: {},
};
