// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice One call of a sponsored transaction, as the node derives it from
/// the 0x53 envelope (Pharos Sponsored Transactions proposal).
struct Call {
    address to;
    uint256 value;
    bytes data;
}

/// @notice The 8-field context the node passes to `willPay`.
/// @dev Field order verified against the proposal
/// (PharosNetwork/pharos-proposal, proposals/sponsored_transaction.md) and
/// the deployed FaucetSponsor on Atlantic: field 4 is the gas limit,
/// field 5 the max fee per gas, field 6 the max priority fee per gas.
struct PaymentContext {
    uint256 chainId;
    address sender;
    uint64 nonce;
    uint64 gasLimit;
    uint256 maxFeePerGas;
    uint256 maxPriorityFeePerGas;
    Call[] calls;
    bytes payerData;
}

/// @notice Contract payer interface. ERC-165 interface id: 0x1e0cf379
/// (the `willPay` selector). The SponsorRegistry probes this id (plus
/// 0x01ffc9a7 = true, 0xffffffff = false) before accepting a deposit from
/// a non-empty-code payer, so a contract payer MUST implement ERC-165
/// `supportsInterface` accordingly.
interface ISponsor {
    /// @notice Called by the node, with the transaction sender as caller,
    /// before the body runs.
    /// @return willing Only the canonical ABI `true` authorizes payment.
    function willPay(PaymentContext calldata ctx) external returns (bool willing);
}
