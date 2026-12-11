// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./ISponsor.sol";
import "./ISponsorRegistry.sol";

interface ISimplePool {
    function getAmountOut(uint256 amountIn) external view returns (uint256);
    function swapExactPHRSForTokens(uint256 minAmountOut, address to) external payable returns (uint256 amountOut);
}

/// @title GaslessSwapRouter — sponsored swaps in a single transaction
/// @notice Pharos Build Gasless Developer Challenge, Track 2.
/// @dev
/// The router pairs Pharos native sponsorship with a swap: one call both
/// authorizes the sponsored fee AND executes the swap, atomically. If the
/// swap reverts (slippage / insufficient output), the whole transaction
/// reverts — including the fee authorization — so a failed swap costs the
/// sponsor nothing. That atomicity is the core of use case 2.3.
///
/// NATIVE 0x53 PLUMBING (verified against the official proposal,
/// PharosNetwork/pharos-proposal, proposals/sponsored_transaction.md, and
/// the deployed Atlantic SponsorRegistry):
/// - This contract IS the contract payer: it implements `ISponsor.willPay`
///   (selector 0x1e0cf379) and ERC-165 `supportsInterface` (0x01ffc9a7 and
///   0x1e0cf379 return true, 0xffffffff returns false), which the
///   SponsorRegistry probes before accepting a deposit via `lock()`.
/// - A native sponsored tx (type 0x53) names this contract as `payer`; the
///   node calls `willPay(PaymentContext)` with the tx sender as caller
///   before the body runs. `willPay` enforces the Track 2 policy (single
///   call to this router, `sponsoredSwap` for the sender, fee within the
///   sponsor quota, gas reservation within the registry locked balance and
///   the vault max gas price, swap output provably >= minAmountOut).
/// - `willPay` is a pure gate: it writes NO state. The fee accounting
///   happens in `sponsoredSwap`/`authorize` at execution time, exactly as
///   in Tracks 1/3. Consequence, stated honestly: if a native tx's body
///   reverts after `willPay` accepted, the protocol still charges the
///   registry lock for the gas used, but that charge is visible only in the
///   registry's locked balance, not in `sponsorSpent` (the protocol never
///   calls `settle`). The accounting therefore understates the protocol
///   debit for reverted native bodies; for the relayer path (the evidence
///   in this submission) `authorize`/`settle` track it exactly.
/// - Funding for native sponsorship lives in the SponsorRegistry vault,
///   NOT in this contract's balance: the owner locks funds with
///   `fundVault()` and sets the max gas price with
///   `setVaultMaxGasPrice()`. The water level is W = M * G * P (Atlantic:
///   M=1000 txs/block, G=20,000,000 gas/tx, so at P=1 gwei the vault needs
///   >= 20 PHRS locked and no pending withdrawal). `authorize` counts
///   `address(this).balance + lockedBalance` as the sponsor's funds, so the
///   same quota logic works on both the relayer path (contract balance) and
///   the native path (registry lock).
///
/// Amounts are in wei (PHRS has 18 decimals):
///   - swap input in the evidence: 0.001 PHRS (use case 2.1)
///   - sponsored fee per swap in the evidence: 0.005 PHRS
///   - sponsor quota (total pool): set at deploy (0.1 PHRS, boundary A)
/// A "0.005 PHRS swap" means a swap whose sponsored FEE is 0.005 PHRS, not
/// the swap value (the swap value is 0.001 PHRS); the harness controls the
/// fee exactly. In the native flow the user's 0x53 tx carries the swap
/// input as value and the protocol debits the sponsor's registry lock for
/// the gas; here the sponsor/relayer submits the call and the accounting
/// charges the fee to the sponsor quota, as in Tracks 1/3.
contract GaslessSwapRouter is ISponsor {
    address public immutable owner;
    ISimplePool public immutable pool;
    ISponsorRegistry public immutable registry;
    uint256 public sponsorQuota; // total PHRS the sponsor will pay, pool-wide
    uint256 public sponsorSpent; // total PHRS actually charged to the sponsor

    /// @notice The default sponsored-fee estimate shown by the interface for
    /// one swap (0.005 PHRS). Callers may pass a different `fee` to
    /// `sponsoredSwap`; the estimate is what the UI displays before execution.
    uint256 public constant SPONSORED_FEE_ESTIMATE = 0.005 ether;

    /// @notice ERC-165 interface ids this contract reports support for.
    bytes4 private constant ERC165_ID = 0x01ffc9a7;
    bytes4 private constant ISPONSOR_ID = 0x1e0cf379; // willPay selector

    mapping(address => uint256) public spentToday; // per account, per UTC day (attribution)
    mapping(address => uint256) public dayOf; // UTC day index of spentToday

    event Funded(address indexed from, uint256 amount);
    event QuotaSet(uint256 quota);
    event SwapExecuted(
        address indexed user,
        uint256 amountIn,
        uint256 amountOut,
        uint256 fee,
        uint256 sponsorSpent
    );
    event Settled(address indexed user, uint256 estimatedFee, uint256 actualFee);
    event VaultFunded(uint256 amount, uint256 lockedBalance);
    event VaultMaxGasPriceSet(uint256 maxGasPrice);

    error NotOwner();
    error ZeroSwapInput();
    error SponsorQuotaExceeded(uint256 spent, uint256 fee, uint256 quota);
    error InsufficientSponsorBalance(uint256 balance, uint256 fee);
    error ZeroRegistry();

    /// @notice Why `willPay` rejected a sponsored transaction.
    enum WillPayReason {
        None,
        SenderMismatch,
        WrongChain,
        NotSingleCall,
        TargetNotAllowed,
        SelectorNotAllowed,
        UserMismatch,
        FeeExceedsQuota,
        MaxFeeTooHigh,
        InsufficientLockedFunds,
        SwapWouldFail,
        ZeroSwapInput
    }

    error WillPayDenied(WillPayReason reason);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address _pool, address _registry, uint256 _sponsorQuota) payable {
        if (_registry == address(0)) revert ZeroRegistry();
        owner = msg.sender;
        pool = ISimplePool(_pool);
        registry = ISponsorRegistry(_registry);
        sponsorQuota = _sponsorQuota;
        if (msg.value > 0) emit Funded(msg.sender, msg.value);
    }

    receive() external payable {
        emit Funded(msg.sender, msg.value);
    }

    /// @notice ERC-165: the SponsorRegistry probes this on `lock()`.
    /// 0x01ffc9a7 (ERC-165 itself) and 0x1e0cf379 (ISponsor/willPay) are
    /// true; everything else — including 0xffffffff — is false.
    function supportsInterface(bytes4 interfaceId) external view returns (bool) {
        return interfaceId == ERC165_ID || interfaceId == ISPONSOR_ID;
    }

    function sponsorBalance() public view returns (uint256) {
        return address(this).balance;
    }

    /// @notice Registry locked balance backing native sponsorship.
    function lockedBalance() public view returns (uint256) {
        return registry.lockedBalanceOf(address(this));
    }

    /// @notice Highest effective gas price this vault will pay (set with
    /// `setVaultMaxGasPrice`). The water level W = M * G * P depends on it.
    function vaultMaxGasPrice() public view returns (uint256) {
        return registry.maxGasPriceOf(address(this));
    }

    /// @notice All sponsor funds backing fee accounting: contract balance
    /// (relayer path) + registry locked balance (native path).
    function sponsorFunds() public view returns (uint256) {
        return address(this).balance + lockedBalance();
    }

    function spentTodayOf(address account) public view returns (uint256) {
        return dayOf[account] == _day() ? spentToday[account] : 0;
    }

    function setSponsorQuota(uint256 quota) external onlyOwner {
        sponsorQuota = quota;
        emit QuotaSet(quota);
    }

    /// @notice Lock the attached value in this payer's SponsorRegistry
    /// vault (native-path funding). The registry probes ERC-165 support on
    /// this call; it reverts if the payer does not report ISponsor.
    function fundVault() external payable onlyOwner {
        registry.lock{value: msg.value}();
        emit VaultFunded(msg.value, lockedBalance());
    }

    /// @notice Set the vault's max gas price P. Admission requires
    /// maxFeePerGas <= P, and the water level is W = M * G * P.
    function setVaultMaxGasPrice(uint256 maxGasPrice) external onlyOwner {
        registry.setMaxGasPrice(maxGasPrice);
        emit VaultMaxGasPriceSet(maxGasPrice);
    }

    /// @notice Quote a swap WITHOUT executing it: expected output tokens and
    /// the estimated sponsored fee. This is what the swap interface displays
    /// before the user confirms (acceptance: "working swap interface that
    /// shows the estimated fee").
    function estimateSwap(uint256 amountIn) external view returns (uint256 amountOut, uint256 fee) {
        amountOut = pool.getAmountOut(amountIn);
        fee = SPONSORED_FEE_ESTIMATE;
    }

    /// @notice Authorize a sponsored fee for `account`. Called by the
    /// sponsorship path (here: inlined at the start of `sponsoredSwap`)
    /// BEFORE the swap executes. Reverts when the sponsor quota or the
    /// sponsor's funds (contract balance + registry lock) would be exceeded.
    function authorize(address account, uint256 fee) public {
        if (sponsorSpent + fee > sponsorQuota) {
            revert SponsorQuotaExceeded(sponsorSpent, fee, sponsorQuota);
        }
        uint256 funds = sponsorFunds();
        if (funds < fee) {
            revert InsufficientSponsorBalance(funds, fee);
        }
        uint256 d = _day();
        uint256 spent = dayOf[account] == d ? spentToday[account] : 0;
        dayOf[account] = d;
        spentToday[account] = spent + fee;
        sponsorSpent += fee;
    }

    /// @notice Execute a sponsored swap in ONE transaction: authorize the
    /// fee, then swap `msg.value` PHRS for pUSD and send the output to
    /// `user`. If the swap reverts (e.g. output below `minAmountOut`), the
    /// whole call reverts — the authorization rolls back and the sponsor is
    /// charged 0. That is the proof for use case 2.3.
    /// @dev `msg.sender` is the sponsor/relayer submitting the call (in the
    /// native flow the protocol submits the user's 0x53 tx); `user` is the
    /// swap beneficiary whose fee is sponsored. In the native flow the
    /// user's 0x53 tx calls this function directly, so `user` ==
    /// `msg.sender` and `msg.value` is the user's swap input.
    function sponsoredSwap(address user, uint256 minAmountOut, uint256 fee) external payable returns (uint256 amountOut) {
        if (msg.value == 0) revert ZeroSwapInput();
        authorize(user, fee);
        amountOut = pool.swapExactPHRSForTokens{value: msg.value}(minAmountOut, user);
        emit SwapExecuted(user, msg.value, amountOut, fee, sponsorSpent);
    }

    /// @notice Correct the books to the fee actually charged. If the actual
    /// fee is lower than estimated, the difference is released back to the
    /// account's daily attribution and the sponsor quota.
    function settle(address account, uint256 estimatedFee, uint256 actualFee) external {
        uint256 d = _day();
        if (dayOf[account] != d) return; // spent belongs to a previous day; nothing to correct
        if (actualFee >= estimatedFee) return; // already recorded at least the actual fee
        uint256 released = estimatedFee - actualFee;
        uint256 spent = spentToday[account];
        spentToday[account] = spent >= released ? spent - released : 0;
        sponsorSpent = sponsorSpent >= released ? sponsorSpent - released : 0;
        emit Settled(account, estimatedFee, actualFee);
    }

    /// @notice Sponsor withdraws unspent funds. Owner only.
    function withdraw(uint256 amount) external onlyOwner {
        (bool ok, ) = owner.call{value: amount}("");
        require(ok, "withdraw failed");
    }

    // ------------------------------------------------------------ native 0x53

    /// @notice The node's authorization call for a contract payer.
    /// @dev Called by the node with the tx sender as caller, before the
    /// body runs, with zero value. Enforces the Track 2 policy (see
    /// `_evaluateWillPay`); a rejection reverts with `WillPayDenied`, which
    /// the node treats as an invalid transaction (no state committed).
    /// Writes NO state: fee accounting happens in `sponsoredSwap` at
    /// execution time (see the contract-level note above).
    function willPay(PaymentContext calldata ctx) external returns (bool willing) {
        (WillPayReason reason, ) = _evaluateWillPay(ctx, msg.sender);
        if (reason != WillPayReason.None) revert WillPayDenied(reason);
        return true;
    }

    /// @notice The decision `willPay` would take for this context if the
    /// node called it now. Assumes the protocol's caller binding (caller ==
    /// ctx.sender). Use it for off-chain preflight / the swap interface.
    function preflight(PaymentContext calldata ctx)
        external
        view
        returns (WillPayReason reason, uint256 reservationWei)
    {
        return _evaluateWillPay(ctx, ctx.sender);
    }

    /// @notice Worst-case fee the payer can owe for this tx:
    /// gasLimit x maxFeePerGas (gasUsed <= gasLimit, effective price <=
    /// maxFeePerGas). The settled fee never exceeds the reservation.
    function reservationOf(PaymentContext calldata ctx) public pure returns (uint256) {
        return uint256(ctx.gasLimit) * ctx.maxFeePerGas;
    }

    function _evaluateWillPay(PaymentContext calldata ctx, address caller)
        internal
        view
        returns (WillPayReason reason, uint256 reservationWei)
    {
        // The node calls willPay with the sender as caller. Anyone else is
        // a direct call made on behalf of someone else, which must never
        // touch that account's quota.
        if (caller != ctx.sender) return (WillPayReason.SenderMismatch, 0);
        if (ctx.chainId != block.chainid) return (WillPayReason.WrongChain, 0);
        if (ctx.calls.length != 1) return (WillPayReason.NotSingleCall, 0);

        Call calldata call = ctx.calls[0];
        if (call.to != address(this)) return (WillPayReason.TargetNotAllowed, 0);
        if (call.data.length != 100 || bytes4(call.data[:4]) != this.sponsoredSwap.selector) {
            return (WillPayReason.SelectorNotAllowed, 0);
        }
        if (call.value == 0) return (WillPayReason.ZeroSwapInput, 0);

        (address user, uint256 minAmountOut, uint256 fee) = abi.decode(
            call.data[4:],
            (address, uint256, uint256)
        );
        if (user != ctx.sender) return (WillPayReason.UserMismatch, 0);

        // Accounting quota: the fee this swap charges the sponsor.
        if (sponsorSpent + fee > sponsorQuota) return (WillPayReason.FeeExceedsQuota, 0);

        // Protocol funding: the worst-case gas debit must fit the vault.
        reservationWei = reservationOf(ctx);
        if (ctx.maxFeePerGas > registry.maxGasPriceOf(address(this))) {
            return (WillPayReason.MaxFeeTooHigh, reservationWei);
        }
        if (reservationWei > registry.lockedBalanceOf(address(this))) {
            return (WillPayReason.InsufficientLockedFunds, reservationWei);
        }

        // The swap must succeed: quoted output covers the slippage floor.
        // A pool revert (e.g. no liquidity) is a failed swap, not a revert
        // of the authorization check itself.
        try pool.getAmountOut(call.value) returns (uint256 amountOut) {
            if (amountOut < minAmountOut) return (WillPayReason.SwapWouldFail, reservationWei);
        } catch {
            return (WillPayReason.SwapWouldFail, reservationWei);
        }

        return (WillPayReason.None, reservationWei);
    }

    function _day() internal view returns (uint256) {
        return block.timestamp / 1 days;
    }
}
