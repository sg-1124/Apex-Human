import AgentClient from "./AgentClient";

export default function AgentPage({ params }: { params: { id: string } }) {
  return <AgentClient id={params.id} />;
}
