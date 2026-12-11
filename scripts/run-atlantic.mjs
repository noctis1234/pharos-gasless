// Wrapper: load keys from a local .env (never commit it) and run a Hardhat
// script against Atlantic. Usage:
//   node scripts/run-atlantic.mjs deploy-track1.js
//   node scripts/run-atlantic.mjs deploy-track2.js B   (deployer = wallet B)
//   node scripts/run-atlantic.mjs evidence-track1.js
// The optional second argument selects the deployer wallet (A, B or C);
// default is C (the Track 1/3 sponsor).
//
// .env (project root, gitignored — never commit):
//   ATLANTIC_RPC_URL=https://atlantic.dplabs-internal.com
//   PRIVATE_KEY_A=0x...  PRIVATE_KEY_B=0x...  PRIVATE_KEY_C=0x...
//   (testnet-only keys. The selected wallet is also exposed to Hardhat as
//   DEPLOYER_PRIVATE_KEY; the evidence scripts read PRIVATE_KEY_A/B/C
//   directly from the environment.)
import dotenv from 'dotenv';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config(); // loads .env from the repo root (process.cwd())

const script = process.argv[2];
const wallet = (process.argv[3] || 'C').toUpperCase();
if (!script) {
  console.error('usage: node scripts/run-atlantic.mjs <hardhat-script.js> [A|B|C]');
  process.exit(1);
}
if (!['A', 'B', 'C'].includes(wallet)) {
  console.error('wallet must be A, B or C');
  process.exit(1);
}

const env = {
  ...process.env,
  ATLANTIC_RPC_URL: process.env.ATLANTIC_RPC_URL || 'https://atlantic.dplabs-internal.com',
  DEPLOYER_PRIVATE_KEY: process.env[`PRIVATE_KEY_${wallet}`] || process.env.DEPLOYER_PRIVATE_KEY || '',
  DEPLOYER_WALLET: wallet,
};

const child = spawn(
  'npx',
  ['hardhat', 'run', path.join(__dirname, script), '--network', 'atlantic'],
  { cwd: path.join(__dirname, '..'), env, stdio: 'inherit' }
);
child.on('exit', (code) => process.exit(code ?? 1));
