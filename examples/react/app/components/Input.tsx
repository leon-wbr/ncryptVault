import React, { useState, type ChangeEvent } from "react";

interface InputProps {
  value: string;
  onChange: (value: string) => void;
  id: string;
  label: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}

const Input: React.FC<InputProps> = ({
  value,
  onChange,
  id = "username",
  label = "Username",
  type = "text",
  placeholder = "Enter your username",
  required = false,
  disabled = false,
}) => {
  const [internalValue, setInternalValue] = useState(value || "");

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    setInternalValue(e.target.value);
    onChange?.(e.target.value);
  };

  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs text-gray-700 dark:text-gray-400 mb-2 uppercase"
      >
        {label}
      </label>
      <input
        type={type}
        id={id}
        value={value !== undefined ? value : internalValue}
        onChange={handleChange}
        className="w-full text-sm px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-500 focus:border-transparent transition-all duration-200 outline-none"
        placeholder={placeholder}
        required={required}
        disabled={disabled}
      />
    </div>
  );
};

export default Input;
