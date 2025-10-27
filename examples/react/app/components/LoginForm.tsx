import React, { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import Input from "./Input";
import Button from "./Button";
import Alert from "./Alert";

const LoginForm: React.FC = () => {
  const { login, loading, error } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await login(username, password);
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="username"
          label="Username"
          placeholder="Enter your username"
          value={username}
          onChange={setUsername}
          required
        />
        <Input
          id="password"
          label="Password"
          type="password"
          placeholder="Enter your password"
          value={password}
          onChange={setPassword}
          required
        />
        {error && <Alert>{error}</Alert>}
        <Button type="submit" loading={loading} loadingText="Signing in...">
          Sign In
        </Button>
      </form>
    </>
  );
};

export default LoginForm;
