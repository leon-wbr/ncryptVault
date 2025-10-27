import React from "react";

interface AlertProps {
  children: React.ReactNode;
  className?: string;
}

const Alert: React.FC<AlertProps> = ({ children, className = "" }) => {
  return (
    <div
      className={`
        bg-white text-red-600
        dark:bg-red-900 dark:text-white
        p-3 text-sm ${className}
      `}
      role="alert"
    >
      {children}
    </div>
  );
};

export default Alert;
