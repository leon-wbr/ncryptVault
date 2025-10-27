import React, { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import Button from "./Button";
import Alert from "./Alert";
import Input from "./Input";

const RegisterForm: React.FC = () => {
  const { register, loading, error } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (password !== confirmPassword) {
      setLocalError("Passwords do not match");
      return;
    }

    await register(username, password);
  };

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          id="reg-username"
          label="Username"
          placeholder="Choose a username"
          value={username}
          onChange={setUsername}
          required
        />
        <Input
          id="reg-password"
          label="Password"
          type="password"
          placeholder="Create a strong password"
          value={password}
          onChange={setPassword}
          required
        />
        <Input
          id="confirm-password"
          label="Confirm Password"
          type="password"
          placeholder="Confirm your password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          required
        />
        {(error || localError) && <Alert>{localError || error}</Alert>}
        <Button
          type="submit"
          loading={loading}
          loadingText="Creating account..."
        >
          Create Account
        </Button>
      </form>
    </>
  );
};

export default RegisterForm;
