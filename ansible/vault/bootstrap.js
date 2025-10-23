import axios from "axios";
import fs from "fs/promises";

const VAULT_ADDR = "http://vault:8200";
const INIT_FILE = "./vault/init.json";

// Generic retry wrapper
async function retry(fn, { retries = 5, delay = 1000, backoff = 2 } = {}) {
  let attempt = 0;
  let currentDelay = delay;

  while (attempt < retries) {
    try {
      return await fn();
    } catch (err) {
      attempt++;
      if (attempt >= retries) throw err;
      console.warn(`Retry ${attempt}/${retries} failed: ${err.message}`);
      await new Promise((res) => setTimeout(res, currentDelay));
      currentDelay *= backoff;
    }
  }
}

// Wait for Vault to be reachable
async function waitForVault() {
  return retry(
    async () => {
      const res = await axios.get(`${VAULT_ADDR}/v1/sys/health`);
      if (res.status !== 200) throw new Error("Vault not ready");
      return res.data;
    },
    { retries: 10, delay: 2000 }
  );
}

// Check if Vault is initialized
async function isInitialized() {
  const res = await axios.get(`${VAULT_ADDR}/v1/sys/init`);
  return res.data.initialized;
}

// Initialize Vault and save keys
async function initVault() {
  const res = await axios.put(`${VAULT_ADDR}/v1/sys/init`, {
    secret_shares: 5,
    secret_threshold: 3,
  });
  await fs.writeFile(INIT_FILE, JSON.stringify(res.data, null, 2));
  return res.data;
}

// Unseal Vault with first 3 keys
async function unsealVault(keys) {
  for (const key of keys.slice(0, 3)) {
    const res = await axios.post(`${VAULT_ADDR}/v1/sys/unseal`, { key });
    if (!res.data.sealed) break;
  }
}

// Main bootstrap function
export async function bootstrapVault() {
  await waitForVault();

  let keys, rootToken;

  if (!(await isInitialized())) {
    console.log("Vault not initialized — initializing...");
    const init = await initVault();
    keys = init.keys;
    rootToken = init.root_token;
  } else {
    console.log("Vault already initialized — loading keys...");
    const saved = JSON.parse(await fs.readFile(INIT_FILE));
    keys = saved.keys;
    rootToken = saved.root_token;
  }

  console.log("Unsealing Vault...");
  await unsealVault(keys);

  console.log("Vault is unsealed and ready.");
  return rootToken;
}
