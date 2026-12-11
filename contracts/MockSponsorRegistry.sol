// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./ISponsorRegistry.sol";

/// @title MockSponsorRegistry — TEST ONLY stand-in for the Atlantic SponsorRegistry
/// @notice Mirrors the real registry's funding surface (lock / lockedBalanceOf /
/// maxGasPriceOf / withdraw / claim) so the router's willPay and vault helpers
/// can be tested locally. It does NOT enforce the ERC-165 probes or the water
/// level — those are chain rules, verified against the real registry on
/// Atlantic (see lib/tx53 + track2/EVIDENCE.md).
contract MockSponsorRegistry is ISponsorRegistry {
    mapping(address => uint256) private _locked;
    mapping(address => uint256) private _maxGasPrice;
    mapping(address => uint256) private _withdrawAmount;
    mapping(address => uint256) private _withdrawReadyBlock;

    function lock() external payable override {
        _locked[msg.sender] += msg.value;
        emit Locked(msg.sender, msg.value, _locked[msg.sender]);
    }

    function lockFor(address payer) external payable override {
        _locked[payer] += msg.value;
        emit Locked(payer, msg.value, _locked[payer]);
    }

    function setMaxGasPrice(uint256 maxGasPrice) external override {
        _maxGasPrice[msg.sender] = maxGasPrice;
        emit MaxGasPriceSet(msg.sender, maxGasPrice);
    }

    function withdraw(uint256 amount) external override {
        require(_locked[msg.sender] >= amount, "insufficient locked");
        _locked[msg.sender] -= amount;
        _withdrawAmount[msg.sender] = amount;
        _withdrawReadyBlock[msg.sender] = block.number + 256;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "payout failed");
    }

    function claim() external override {
        uint256 amount = _withdrawAmount[msg.sender];
        require(amount > 0, "nothing to claim");
        require(block.number >= _withdrawReadyBlock[msg.sender], "not ready");
        _withdrawAmount[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "payout failed");
    }

    function lockedBalanceOf(address payer) external view override returns (uint256) {
        return _locked[payer];
    }

    function maxGasPriceOf(address payer) external view override returns (uint256) {
        return _maxGasPrice[payer];
    }

    function withdrawalOf(address payer)
        external
        view
        override
        returns (uint256 amount, uint256 readyBlock)
    {
        return (_withdrawAmount[payer], _withdrawReadyBlock[payer]);
    }
}
