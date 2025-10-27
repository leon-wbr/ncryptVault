import React, { useState } from "react";
import { cn } from "~/utils/cn";
import { useAuth } from "../contexts/AuthContext";
import Button from "./Button";
import LoginForm from "./LoginForm";
import RegisterForm from "./RegisterForm";

const AuthSection: React.FC = () => {
  const { isAuthenticated, user, sessionToken, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<"login" | "register">("login");

  if (isAuthenticated) {
    return (
      <>
        <h2 className="text-sm font-semibold px-4 py-3 uppercase border-b">
          Session Information
        </h2>
        <div className="text-sm p-6 space-y-6">
          <div className="space-y-2">
            <p>
              <strong>Username:</strong> {user?.username || "N/A"}
            </p>
            <p>
              <strong>Session Token:</strong>{" "}
              {sessionToken ? `${sessionToken.slice(0, 10)}...` : "N/A"}
            </p>
          </div>
          <Button
            onClick={logout}
            className="bg-red-700 hover:bg-red-700 opacity-50 hover:opacity-100"
          >
            Logout
          </Button>
        </div>
      </>
    );
  }

  return (
    <div className="p-6">
      <div className="flex flex-col sm:flex-row justify-center mb-8">
        <Button
          onClick={() => setActiveTab("login")}
          className={cn(
            "w-full sm:w-1/2 flex-1 font-semibold transition-all duration-200",
            {
              "bg-blue-600 text-white hover:bg-blue-700": activeTab === "login",
            }
          )}
        >
          Login
        </Button>
        <Button
          onClick={() => setActiveTab("register")}
          className={cn(
            "w-full sm:w-1/2 flex-1 font-semibold transition-all duration-200 outline-none",
            {
              "bg-green-600 text-white hover:bg-green-700":
                activeTab === "register",
            }
          )}
        >
          Register
        </Button>
      </div>
      {activeTab === "login" ? <LoginForm /> : <RegisterForm />}
    </div>
  );
};

export default AuthSection;
