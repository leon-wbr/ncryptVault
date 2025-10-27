import {
  CellSignalSlashIcon,
  TrashIcon
} from "@phosphor-icons/react";
import React from "react";
import { useRequestLogger } from "../contexts/RequestLoggerContext";

const RequestInspector: React.FC = () => {
  const { requests, clearRequests } = useRequestLogger();

  const getStatusColor = (status?: number) => {
    if (!status) return "text-neutral-500 dark:text-neutral-400";
    if (status >= 200 && status < 300)
      return "text-green-600 dark:text-green-400";
    if (status >= 300 && status < 400)
      return "text-blue-600 dark:text-blue-400";
    if (status >= 400 && status < 500)
      return "text-yellow-700 dark:text-yellow-400";
    return "text-red-600 dark:text-red-400";
  };

  const getMethodColor = (method: string) => {
    switch (method.toUpperCase()) {
      case "GET":
        return "bg-neutral-200 dark:bg-neutral-700 text-green-800 dark:text-green-300";
      case "POST":
        return "bg-neutral-200 dark:bg-neutral-700 text-blue-800 dark:text-blue-300";
      case "PUT":
        return "bg-neutral-200 dark:bg-neutral-700 text-yellow-800 dark:text-yellow-300";
      case "DELETE":
        return "bg-neutral-200 dark:bg-neutral-700 text-red-800 dark:text-red-300";
      default:
        return "bg-neutral-200 dark:bg-neutral-700 text-neutral-800 dark:text-neutral-300";
    }
  };

  return (
    <>
      {/* Header */}
      <div className="px-4 py-3 border-b flex justify-between items-center">
        <h3 className="text-sm uppercase font-semibold text-neutral-900 dark:text-neutral-100">
          Request Inspector
        </h3>
        <button
          onClick={clearRequests}
          className="cursor-pointer text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200 p-1 transition-colors"
          title="Clear requests"
        >
          <TrashIcon />
        </button>
      </div>

      {/* Requests List */}
      <div className="overflow-y-auto">
        {requests.length === 0 ? (
          <div className="py-16 text-center text-neutral-500 dark:text-neutral-400 text-xs uppercase">
            <CellSignalSlashIcon size={32} className="mx-auto" />
            <p className="mt-3">No requests captured yet</p>
          </div>
        ) : (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-700">
            {requests.map((request) => (
              <div key={request.id} className="p-3 transition-colors">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`px-2 py-1 text-xs font-medium ${getMethodColor(request.method)}`}
                    >
                      {request.method}
                    </span>
                    <span
                      className={`text-sm font-medium ${getStatusColor(request.status)}`}
                    >
                      {request.status || "Pending"}
                    </span>
                  </div>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    {request.responseTime ? `${request.responseTime}ms` : "..."}
                  </span>
                </div>
                <div
                  className="text-xs text-neutral-700 dark:text-neutral-200 truncate uppercase mt-3"
                  title={request.url}
                >
                  {request.url}
                </div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  {request.timestamp.toLocaleTimeString()}
                </div>
                {/* Details */}
                {request.requestBody && (
                  <div className="mt-3">
                    <div className="text-xs uppercase font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Request Body:
                    </div>
                    <pre className="mt-2 text-xs border p-3 overflow-x-auto whitespace-pre-wrap">
                      {JSON.stringify(request.requestBody, null, 2)}
                    </pre>
                  </div>
                )}
                {request.responseBody && (
                  <div className="mt-2">
                    <div className="text-xs uppercase font-medium text-neutral-600 dark:text-neutral-400 mb-1">
                      Response Body:
                    </div>
                    <pre className="mt-2 text-xs border p-3 overflow-x-auto whitespace-pre-wrap">
                      {JSON.stringify(request.responseBody, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

export default RequestInspector;
