require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

// RPC URL filled in from RESEARCH.md (Pharos Atlantic Testnet, chain 688689).
const ATLANTIC_RPC = process.env.ATLANTIC_RPC_URL || "";
const DEPLOYER_KEY = process.env.DEPLOYER_PRIVATE_KEY || "";

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris" },
  },
  networks: {
    hardhat: {},
    atlantic: {
      url: ATLANTIC_RPC,
      chainId: 688689,
      accounts: DEPLOYER_KEY ? [DEPLOYER_KEY] : [],
    },
  },
  etherscan: {
    apiKey: { atlantic: "empty" },
    customChains: [
      {
        network: "atlantic",
        chainId: 688689,
        urls: {
          apiURL: "https://pharos-testnet.socialscan.io/api",
          browserURL: "https://atlantic.pharosscan.xyz",
        },
      },
    ],
  },
};
