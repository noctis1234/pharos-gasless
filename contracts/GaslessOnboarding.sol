// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title GaslessOnboarding — one-time signed actions with replay protection
/// @notice Pharos Build Gasless Developer Challenge, Track 3.
/// @dev
/// A NEW user who has never sent a transaction signs a one-time action
/// off-chain (EIP-712) and a sponsor submits it on-chain, paying the gas.
/// The contract verifies the signature, consumes the user's sequential nonce
/// (so the same signed action can never execute twice), and charges the
/// sponsored fee to the sponsor's quota.
///
/// The PLUMBING that connects a native sponsored transaction (type 0x53,
/// 8-field PaymentContext) to this contract is the integration surface: in
/// the native flow the protocol / relayer calls `executeSignedAction` with
/// the user's signature carried in the PaymentContext, and the protocol
/// debits the sponsor pool per executed action. Until the PaymentContext
/// layout is published, `executeSignedAction` is the contract's documented
/// entry point — see README.md and RESEARCH.md (gaps G2–G4). The fee
/// accounting here mirrors Track 1's FeeCapSponsor.authorize/settle model:
/// `executeSignedAction` records the fee optimistically; `settle` corrects
/// the books to the fee actually charged.
///
/// Amounts are in wei (PHRS has 18 decimals):
///   - sponsored fee per action in the evidence: 0.005 PHRS
///   - sponsor quota (total pool): set at deploy (0.1 PHRS, boundary A)
/// A "0.005 PHRS tx" means a tx whose sponsored FEE is 0.005 PHRS, not a
/// value transfer; the harness accounts the fee per executed action.
///
/// Signature scheme: EIP-712, domain "GaslessOnboarding" v1, struct
///   SignedAction(address user, bytes32 actionId, bytes32 data,
///                uint256 nonce, uint256 deadline, uint256 fee)
/// Nonces are sequential per user (start at 0) and consumed on execution.
/// `data` is the action payload — for onboarding it is the hash of the
/// user's chosen profile; executing the action records it on-chain.
/// High-s (malleable) signatures are rejected.
contract GaslessOnboarding {
    address public immutable owner;
    uint256 public sponsorQuota; // total PHRS the sponsor will pay, pool-wide
    uint256 public sponsorSpent; // total PHRS actually charged to the sponsor

    mapping(address => uint256) public nonces; // next expected nonce, per user
    mapping(address => bool) public onboarded;
    mapping(address => bytes32) public profileHashOf; // payload of the onboarding action
    mapping(address => uint256) public onboardedAt;
    mapping(address => uint256) public spentToday; // per account, per UTC day (attribution)
    mapping(address => uint256) public dayOf; // UTC day index of spentToday

    bytes32 public constant ACTION_TYPEHASH =
        keccak256("SignedAction(address user,bytes32 actionId,bytes32 data,uint256 nonce,uint256 deadline,uint256 fee)");
    bytes32 private constant EIP712_DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    bytes32 private constant DOMAIN_NAME_HASH = keccak256(bytes("GaslessOnboarding"));
    bytes32 private constant DOMAIN_VERSION_HASH = keccak256(bytes("1"));
    // secp256k1 curve order / 2 — signatures with s above this are malleable.
    uint256 private constant HALF_CURVE_ORDER =
        0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    event Funded(address indexed from, uint256 amount);
    event QuotaSet(uint256 quota);
    event Onboarded(address indexed user, bytes32 indexed actionId, bytes32 data);
    event SponsoredAction(
        address indexed user, bytes32 indexed actionId, uint256 nonce, uint256 fee, uint256 sponsorSpent
    );
    event Settled(address indexed user, uint256 estimatedFee, uint256 actualFee);

    error NotOwner();
    error InvalidSignature(address user, address recovered);
    error NonceAlreadyUsed(address user, uint256 nonce);
    error ActionExpired(address user, uint256 deadline);
    error SponsorQuotaExceeded(uint256 spent, uint256 fee, uint256 quota);
    error InsufficientSponsorBalance(uint256 balance, uint256 fee);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(uint256 _sponsorQuota) payable {
        owner = msg.sender;
        sponsorQuota = _sponsorQuota;
        if (msg.value > 0) emit Funded(msg.sender, msg.value);
    }

    receive() external payable {
        emit Funded(msg.sender, msg.value);
    }

    function domainSeparator() public view returns (bytes32) {
        return
            keccak256(
                abi.encode(
                    EIP712_DOMAIN_TYPEHASH,
                    DOMAIN_NAME_HASH,
                    DOMAIN_VERSION_HASH,
                    block.chainid,
                    address(this)
                )
            );
    }

    function spentTodayOf(address account) public view returns (uint256) {
        return dayOf[account] == _day() ? spentToday[account] : 0;
    }

    function sponsorBalance() public view returns (uint256) {
        return address(this).balance;
    }

    function setSponsorQuota(uint256 quota) external onlyOwner {
        sponsorQuota = quota;
        emit QuotaSet(quota);
    }

    /// @notice Execute a new user's one-time signed action. Callable by
    /// anyone (the sponsor / relayer submits it) — the user's signature is
    /// the authorization. Reverts when the action is expired, the nonce was
    /// already used (replay), the signature does not recover to the user,
    /// or the sponsor quota / funded balance would be exceeded.
    /// @dev The nonce is consumed BEFORE any state change so a re-entrant
    /// replay inside the same call cannot double-execute.
    function executeSignedAction(
        address user,
        bytes32 actionId,
        bytes32 data,
        uint256 nonce,
        uint256 deadline,
        uint256 fee,
        bytes calldata signature
    ) external {
        if (block.timestamp > deadline) revert ActionExpired(user, deadline);
        if (nonce != nonces[user]) revert NonceAlreadyUsed(user, nonce);

        bytes32 structHash = keccak256(
            abi.encode(ACTION_TYPEHASH, user, actionId, data, nonce, deadline, fee)
        );
        bytes32 digest = keccak256(
            abi.encodePacked("\x19\x01", domainSeparator(), structHash)
        );
        address recovered = _recover(digest, signature);
        if (recovered != user) revert InvalidSignature(user, recovered);

        if (sponsorSpent + fee > sponsorQuota) {
            revert SponsorQuotaExceeded(sponsorSpent, fee, sponsorQuota);
        }
        if (address(this).balance < fee) {
            revert InsufficientSponsorBalance(address(this).balance, fee);
        }

        nonces[user] = nonce + 1;
        uint256 d = _day();
        uint256 spent = dayOf[user] == d ? spentToday[user] : 0;
        dayOf[user] = d;
        spentToday[user] = spent + fee;
        sponsorSpent += fee;
        onboarded[user] = true;
        profileHashOf[user] = data;
        onboardedAt[user] = block.timestamp;

        emit Onboarded(user, actionId, data);
        emit SponsoredAction(user, actionId, nonce, fee, sponsorSpent);
    }

    /// @notice Correct the books to the fee actually charged. If the actual
    /// fee is lower than estimated, the difference is released back to the
    /// account's daily attribution and the sponsor quota.
    function settle(address user, uint256 estimatedFee, uint256 actualFee) external {
        uint256 d = _day();
        if (dayOf[user] != d) return; // spent belongs to a previous day; nothing to correct
        if (actualFee >= estimatedFee) return; // already recorded at least the actual fee
        uint256 released = estimatedFee - actualFee;
        uint256 spent = spentToday[user];
        spentToday[user] = spent >= released ? spent - released : 0;
        sponsorSpent = sponsorSpent >= released ? sponsorSpent - released : 0;
        emit Settled(user, estimatedFee, actualFee);
    }

    /// @notice Sponsor withdraws unspent funds. Owner only.
    function withdraw(uint256 amount) external onlyOwner {
        (bool ok, ) = owner.call{value: amount}("");
        require(ok, "withdraw failed");
    }

    /// @notice ecrecover with a low-s (non-malleable) check. Returns
    /// address(0) instead of reverting so the caller can report
    /// InvalidSignature with the recovered address.
    function _recover(bytes32 digest, bytes calldata signature) internal pure returns (address) {
        if (signature.length != 65) return address(0);
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        if (uint256(s) > HALF_CURVE_ORDER) return address(0);
        if (v != 27 && v != 28) return address(0);
        return ecrecover(digest, v, r, s);
    }

    function _day() internal view returns (uint256) {
        return block.timestamp / 1 days;
    }
}
