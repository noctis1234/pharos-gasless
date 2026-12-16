// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./ISponsor.sol";
import "./ISponsorRegistry.sol";

/// @title FeeCapSponsorV2 — time-locked per-account fee caps (Track 1)
/// @notice A compliant ISponsor contract payer for Pharos sponsored
/// transactions (type 0x53). Each user authorizes this sponsor with a
/// per-epoch fee budget and an expiry epoch ("time-locked fee cap",
/// EIP-7702-style authorization): the sponsor pays the user's gas only
/// while the authorization is live and the epoch budget is not exhausted,
/// and the user can revoke at any time.
///
/// @dev willPay compliance (Atlantic v0.19.0 rules):
/// - Implements ISponsor.willPay(PaymentContext), selector 0x1e0cf379,
///   plus ERC-165 supportsInterface for the SponsorRegistry probe.
/// - Reads no block.timestamp / block.number / blockhash and makes no
///   external calls, so the decision is deterministic for a given state.
///   The "daily" reset is an explicit epoch counter advanced by the
///   operator (advanceEpoch), never a clock read inside willPay.
/// - Writes only the calling sender's own storage slots
///   (mapping keyed by sender), so sponsored transactions from different
///   senders never serialise on a shared slot. currentEpoch is read-only
///   in willPay; reads do not join the write set.
/// - Trusts msg.sender only: ctx.sender must equal msg.sender.
/// - Declines by returning false, never by reverting.
/// - Reserves the worst case (gasLimit * maxFeePerGas) against the cap;
///   settlement charges actual gasUsed * effective price. Quota is
///   consumed even if the target call later reverts (the payer really
///   paid), which is the documented willPay semantics.
contract FeeCapSponsorV2 is ISponsor {
    ISponsorRegistry public immutable registry;
    address public immutable owner;

    /// @notice Master switch. Fund the registry vault before enabling.
    bool public sponsoring;

    /// @notice Current budget epoch. Advanced by the operator (e.g. once
    /// a day); advancing resets every sender's spent amount for the new
    /// epoch and expires authorizations whose validUntilEpoch has passed.
    uint64 public currentEpoch;

    struct Allowance {
        uint256 capPerEpoch; // wei of reserved fees allowed per epoch
        uint256 spentThisEpoch; // wei reserved in `epoch`
        uint64 epoch; // epoch `spentThisEpoch` belongs to
        uint64 validUntilEpoch; // authorization expiry (inclusive)
        bool revoked;
    }

    mapping(address sender => Allowance) public allowances;

    event AllowanceSet(address indexed sender, uint256 capPerEpoch, uint64 validUntilEpoch);
    event AllowanceRevoked(address indexed sender);
    event Sponsored(address indexed sender, uint64 nonce, uint256 reservedWei, uint64 epoch);
    event EpochAdvanced(uint64 newEpoch);
    event SponsoringSet(bool enabled);

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    constructor(address registry_) {
        registry = ISponsorRegistry(registry_);
        owner = msg.sender;
        sponsoring = true;
        currentEpoch = 1;
    }

    // ------------------------------------------------------------------
    // User authorization (EIP-7702-style fee cap)
    // ------------------------------------------------------------------

    /// @notice Authorize this sponsor to pay your gas up to `capPerEpoch`
    /// wei of reserved fees per epoch, until `validUntilEpoch` inclusive.
    /// Re-setting mid-epoch keeps the amount already spent this epoch.
    function setAllowance(uint256 capPerEpoch, uint64 validUntilEpoch) external {
        Allowance storage a = allowances[msg.sender];
        if (a.epoch != currentEpoch) {
            a.epoch = currentEpoch;
            a.spentThisEpoch = 0;
        }
        a.capPerEpoch = capPerEpoch;
        a.validUntilEpoch = validUntilEpoch;
        a.revoked = false;
        emit AllowanceSet(msg.sender, capPerEpoch, validUntilEpoch);
    }

    /// @notice Revoke this sponsor's authorization immediately.
    function revoke() external {
        Allowance storage a = allowances[msg.sender];
        a.revoked = true;
        a.capPerEpoch = 0;
        emit AllowanceRevoked(msg.sender);
    }

    // ------------------------------------------------------------------
    // ISponsor
    // ------------------------------------------------------------------

    function willPay(PaymentContext calldata ctx) external override returns (bool) {
        if (!sponsoring) return false;
        if (ctx.sender != msg.sender) return false;

        Allowance storage a = allowances[msg.sender];
        if (a.revoked || a.capPerEpoch == 0) return false;
        if (currentEpoch > a.validUntilEpoch) return false;

        uint256 spent = a.epoch == currentEpoch ? a.spentThisEpoch : 0;
        uint256 worst = uint256(ctx.gasLimit) * ctx.maxFeePerGas;
        if (spent + worst > a.capPerEpoch) return false;

        // Per-sender slot only; kept only when returning true.
        a.epoch = currentEpoch;
        a.spentThisEpoch = spent + worst;
        emit Sponsored(msg.sender, ctx.nonce, worst, currentEpoch);
        return true;
    }

    /// @notice ERC-165 probe used by SponsorRegistry for contract payers.
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == 0x01ffc9a7 // ERC-165 itself
            || interfaceId == 0x1e0cf379; // ISponsor.willPay selector
        // 0xffffffff correctly returns false.
    }

    // ------------------------------------------------------------------
    // Operator controls
    // ------------------------------------------------------------------

    function setSponsoring(bool enabled) external onlyOwner {
        sponsoring = enabled;
        emit SponsoringSet(enabled);
    }

    /// @notice Start a new budget epoch (e.g. daily). Resets spent amounts
    /// lazily per sender and expires authorizations past their validity.
    function advanceEpoch() external onlyOwner {
        currentEpoch += 1;
        emit EpochAdvanced(currentEpoch);
    }

    // ------------------------------------------------------------------
    // SponsorRegistry wrappers (funds are never trapped)
    // ------------------------------------------------------------------

    /// @notice Set this payer's gas-price cap in SponsorRegistry.
    /// @dev Raising the cap also raises the water level.
    function setMaxGasPrice(uint256 maxGasPrice) external onlyOwner {
        registry.setMaxGasPrice(maxGasPrice);
    }

    /// @notice Lock ETH/PROS sent with this call into the registry vault
    /// for this contract payer.
    function lockFunds() external payable onlyOwner {
        registry.lock{value: msg.value}();
    }

    /// @notice Request exit of the entire locked balance (all-or-nothing,
    /// as the registry requires). Claim after the withdrawal delay.
    function withdraw() external onlyOwner {
        registry.withdraw(registry.lockedBalanceOf(address(this)));
    }

    /// @notice Collect the withdrawn balance back into this contract
    /// after the registry's withdrawal delay has passed.
    function claim() external onlyOwner {
        registry.claim();
    }

    /// @notice Sweep this contract's own balance (e.g. after claim) to
    /// the owner.
    function sweep() external onlyOwner {
        (bool ok, ) = owner.call{value: address(this).balance}("");
        require(ok, "sweep failed");
    }

    receive() external payable {}
}
