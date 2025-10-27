import { AuthProvider } from "./contexts/AuthContext";
import { RequestLoggerProvider } from "./contexts/RequestLoggerContext";

export default function AppProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <RequestLoggerProvider>{children}</RequestLoggerProvider>
    </AuthProvider>
  );
}
