// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title MockToken — a mintable test ERC20 used as the swap asset
/// @notice Pharos Build Gasless Developer Challenge, Track 2.
/// @dev "Pharos Test Dollar" (pUSD), 6 decimals like USDC. The pack wallets
/// hold no USDC on Atlantic and there is no known mint/faucet for the live
/// test USDC, so the swap asset is self-deployed — see track2/RESEARCH.md.
contract MockToken {
    string public name = "Pharos Test Dollar";
    string public symbol = "pUSD";
    uint8 public decimals = 6;
    uint256 public totalSupply;

    address public immutable owner;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 amount);
    event Approval(address indexed owner, address indexed spender, uint256 amount);

    error NotOwner();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor() {
        owner = msg.sender;
        _mint(msg.sender, 1_000_000 * 10 ** 6); // 1,000,000 pUSD to deployer
    }

    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _transfer(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        require(allowed >= amount, "allowance");
        if (allowed != type(uint256).max) {
            allowance[from][msg.sender] = allowed - amount;
        }
        _transfer(from, to, amount);
        return true;
    }

    function _mint(address to, uint256 amount) internal {
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }

    function _transfer(address from, address to, uint256 amount) internal {
        require(balanceOf[from] >= amount, "balance");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
    }
}
