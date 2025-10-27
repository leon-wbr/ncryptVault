import React from "react";
import { cn } from "~/utils/cn";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  loadingText?: React.ReactNode;
  children?: React.ReactNode;
}

const Button: React.FC<ButtonProps> = ({
  loading = false,
  loadingText = "Loading...",
  children,
  disabled,
  className,
  ...props
}) => {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className={cn(
        "w-full bg-gray-700 hover:bg-gray-800 text-white text-sm uppercase cursor-pointer py-3 px-4 transition-all duration-200 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed",
        className
      )}
      {...props}
    >
      {loading ? (
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white! mr-2"></div>
          {loadingText}
        </div>
      ) : (
        children
      )}
    </button>
  );
};

export default Button;
