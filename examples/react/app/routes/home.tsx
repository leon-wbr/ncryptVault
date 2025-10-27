import React from "react";
import { useAuth } from "../contexts/AuthContext";
import AuthSection from "../components/AuthSection";
import DataManager from "../components/DataManager";
import type { Route } from "./+types/home";
import RequestInspector from "~/components/RequestInspector";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "NcryptVault Demo" },
    { name: "description", content: "Welcome to React Router!" },
  ];
}

export default function Home() {
  const { isAuthenticated } = useAuth();

  return (
    <>
      {/* Auth Section */}
      <div className="lg:col-span-3 xl:col-span-2">
        <AuthSection />
      </div>

      <div className="lg:col-span-6 xl:col-span-7 border-y lg:border-y-0 lg:border-x">
        {/* Vault Section - only when authenticated */}
        {isAuthenticated && <DataManager />}
      </div>

      {/* Request Inspector */}
      <div className="lg:col-span-3">
        <RequestInspector />
      </div>
    </>
  );
}
