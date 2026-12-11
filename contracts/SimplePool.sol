// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20Minimal {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @title SimplePool — constant-product AMM for PHRS (native) / pUSD
/// @notice Pharos Build Gasless Developer Challenge, Track 2.
/// @dev No liquid venue exists on Atlantic testnet (see track2/RESEARCH.md),
/// so the pool is self-deployed. Standard x*y=k with a 0.3% swap fee.
/// Reserves are tracked explicitly (the contract also holds the PHRS).
contract SimplePool {
    IERC20Minimal public immutable token; // pUSD (6 decimals)
    uint256 public reservePHRS; // wei
    uint256 public reserveToken; // pUSD base units (6 decimals)

    event LiquidityAdded(address indexed provider, uint256 phrsAmount, uint256 tokenAmount);
    event Swap(address indexed caller, address indexed to, uint256 amountIn, uint256 amountOut);

    error InsufficientOutput(uint256 amountOut, uint256 minAmountOut);
    error InsufficientLiquidity();
    error ZeroAmount();

    constructor(address _token) {
        token = IERC20Minimal(_token);
    }

    /// @notice Add liquidity: msg.value PHRS + `tokenAmount` pUSD (approved first).
    function addLiquidity(uint256 tokenAmount) external payable {
        if (msg.value == 0 || tokenAmount == 0) revert ZeroAmount();
        require(token.transferFrom(msg.sender, address(this), tokenAmount), "token transfer");
        reservePHRS += msg.value;
        reserveToken += tokenAmount;
        emit LiquidityAdded(msg.sender, msg.value, tokenAmount);
    }

    /// @notice Constant-product quote with 0.3% fee, no state change.
    function getAmountOut(uint256 amountIn) public view returns (uint256) {
        if (reservePHRS == 0 || reserveToken == 0) revert InsufficientLiquidity();
        uint256 amountInWithFee = amountIn * 997;
        uint256 numerator = amountInWithFee * reserveToken;
        uint256 denominator = reservePHRS * 1000 + amountInWithFee;
        return numerator / denominator;
    }

    /// @notice Swap exact PHRS (msg.value) for pUSD, sent to `to`.
    /// Reverts when the output is below `minAmountOut` (slippage guard) —
    /// a revert here reverts the whole calling tx, which is what makes a
    /// failed sponsored swap cost the sponsor nothing (see GaslessSwapRouter).
    function swapExactPHRSForTokens(uint256 minAmountOut, address to) external payable returns (uint256 amountOut) {
        if (msg.value == 0) revert ZeroAmount();
        amountOut = getAmountOut(msg.value);
        if (amountOut < minAmountOut) revert InsufficientOutput(amountOut, minAmountOut);
        reservePHRS += msg.value;
        reserveToken -= amountOut;
        require(token.transfer(to, amountOut), "token payout");
        emit Swap(msg.sender, to, msg.value, amountOut);
    }
}
