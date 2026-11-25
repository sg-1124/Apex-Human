import ChatHome from "./ChatHome";

// Signed out, AppFrame shows the landing page instead. Signed in, `/` is the Chat home.
export default function HomePage() {
  return <ChatHome />;
}
