import TeamClient from "./TeamClient";

export default function TeamPage({ params }: { params: { id: string } }) {
  return <TeamClient id={params.id} />;
}
