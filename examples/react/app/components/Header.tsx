import { ShieldChevronIcon } from "@phosphor-icons/react";
import React from "react";
import { cn } from "~/utils/cn";

const Header: React.FC<{ className?: string }> = ({ className }) => {
  return (
    <header
      className={cn(
        "border-b w-full px-6 py-4 flex items-center gap-2",
        className
      )}
    >
      <ShieldChevronIcon size={24} />
      <h1 className="uppercase text-sm">NcryptVault.</h1>
    </header>
  );
};

export default Header;
