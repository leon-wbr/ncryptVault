import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";

interface LoggedRequest {
  id: string;
  method: string;
  url: string;
  status?: number;
  responseTime?: number;
  requestBody?: string;
  responseBody?: string;
  timestamp: Date;
}

interface RequestLoggerContextType {
  requests: LoggedRequest[];
  clearRequests: () => void;
}

const RequestLoggerContext = createContext<
  RequestLoggerContextType | undefined
>(undefined);

export const useRequestLogger = () => {
  const context = useContext(RequestLoggerContext);
  if (!context) {
    throw new Error(
      "useRequestLogger must be used within a RequestLoggerProvider"
    );
  }
  return context;
};

interface RequestLoggerProviderProps {
  children: ReactNode;
}

export const RequestLoggerProvider: React.FC<RequestLoggerProviderProps> = ({
  children,
}) => {
  const [requests, setRequests] = useState<LoggedRequest[]>([]);

  const clearRequests = () => {
    setRequests([]);
  };

  useEffect(() => {
    const originalFetch = window.fetch;

    window.fetch = async (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      const startTime = Date.now();
      const id = Math.random().toString(36).substr(2, 9);
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const method = init?.method || "GET";

      let requestBody = "";
      if (init?.body && typeof init.body === "string") {
        requestBody = JSON.parse(init.body);
      } else if (init?.body instanceof FormData) {
        // For FormData, we can't easily preview, so skip or handle differently
        requestBody = "[FormData]";
      }

      const request: LoggedRequest = {
        id,
        method,
        url,
        requestBody,
        timestamp: new Date(),
      };

      setRequests((prev) => [request, ...prev]);

      try {
        const response = await originalFetch(input, init);
        const responseTime = Date.now() - startTime;

        // Clone the response to read the body
        const clonedResponse = response.clone();
        let responseBody = "";
        try {
          responseBody = await clonedResponse.json();
        } catch (e) {
          responseBody = "[Unable to read response body]";
        }

        setRequests((prev) =>
          prev.map((req) =>
            req.id === id
              ? { ...req, status: response.status, responseTime, responseBody }
              : req
          )
        );

        return response;
      } catch (error) {
        const responseTime = Date.now() - startTime;
        setRequests((prev) =>
          prev.map((req) =>
            req.id === id
              ? {
                  ...req,
                  status: 0,
                  responseTime,
                  responseBody: "[Network Error]",
                }
              : req
          )
        );
        throw error;
      }
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  return (
    <RequestLoggerContext.Provider value={{ requests, clearRequests }}>
      {children}
    </RequestLoggerContext.Provider>
  );
};
