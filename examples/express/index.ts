import express from "express";
import dotenv from "dotenv";
import { createVault } from "@ncryptvault/sdk";
import cors from "cors";

// Load environment variables
dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Initialize Vault Server
const vaultServer = createVault({
  mode: "server",
});

// Mount all handlers for all /api/* routes
app.all("/api/*", vaultServer.handlers());

app.listen(port, () => {
  console.log(`NcryptVault app listening on port ${port}`);
});
