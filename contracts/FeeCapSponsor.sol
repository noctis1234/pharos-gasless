// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title FeeCapSponsor — EIP-7702-style time-locked fee caps for Pharos native sponsorship
/// @notice Pharos Build Gasless Developer Challenge, Track 1.
/// @dev
/// The fee-cap logic itself is standard Solidity. The PLUMBING that connects a
/// native sponsored transaction (type 0x53, 8-field PaymentContext) to this
/// contract is the integration surface: the protocol / relayer MUST call
/// `authorize(account, fee)` BEFORE the sponsored tx executes (reverts when
/// the per-account daily cap or the sponsor quota would be exceeded, or when
/// the account revoked the sponsor) and `settle(account, actualFee)` after
/// execution so the books reflect the fee actually charged. Until the
/// PaymentContext layout is published, `authorize`/`settle` are the contract's
/// documented entry points — see README.md and RESEARCH.md (gaps G2–G4).
///
/// Amounts are in wei (PHRS has 18 decimals):
///   - default per-account daily cap: 0.01 PHRS (Track 1 evidence)
///   - sponsor quota (total pool): set at deploy / by owner (0.1 PHRS for
///     boundary check A)
/// A "0.005 PHRS tx" means a tx whose GAS COST is 0.005 PHRS, not a value
/// transfer; the test harness controls gas limit x gas price to land the fee
/// exactly on 0.005 / 0.01 / 0.05 / 0.1 PHRS.
///
/// Day boundary: UTC calendar day (block.timestamp / 1 days). Stated here so
/// reviewers reproduce the same reset behaviour.
contract FeeCapSponsor {
    address public immutable owner;
    uint256 public immutable defaultDailyCap;
    uint256 public sponsorQuota; // total PHRS the sponsor will pay, pool-wide
    uint256 public sponsorSpent; // total PHRS actually charged to the sponsor

    mapping(address => uint256) public dailyCap; // 0 => defaultDailyCap
    mapping(address => uint256) public spentToday; // per account, per UTC day
    mapping(address => uint256) public dayOf; // UTC day index of spentToday
    mapping(address => bool) public revoked; // account revoked this sponsor

    event Funded(address indexed from, uint256 amount);
    event QuotaSet(uint256 quota);
    event CapSet(address indexed account, uint256 cap);
    event Revoked(address indexed account);
    event Authorized(address indexed account, uint256 fee, uint256 spentToday, uint256 sponsorSpent);
    event Settled(address indexed account, uint256 estimatedFee, uint256 actualFee);

    error NotOwner();
    error SponsorRevoked(address account);
    error DailyCapExceeded(address account, uint256 spent, uint256 fee, uint256 cap);
    error SponsorQuotaExceeded(uint256 spent, uint256 fee, uint256 quota);
    error InsufficientSponsorBalance(uint256 balance, uint256 fee);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(uint256 _defaultDailyCap, uint256 _sponsorQuota) payable {
        owner = msg.sender;
        defaultDailyCap = _defaultDailyCap;
        sponsorQuota = _sponsorQuota;
        if (msg.value > 0) emit Funded(msg.sender, msg.value);
    }

    receive() external payable {
        emit Funded(msg.sender, msg.value);
    }

    function capOf(address account) public view returns (uint256) {
        uint256 c = dailyCap[account];
        return c == 0 ? defaultDailyCap : c;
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

    function setDailyCap(address account, uint256 cap) external onlyOwner {
        dailyCap[account] = cap;
        emit CapSet(account, cap);
    }

    /// @notice The account itself revokes this sponsor. After revocation no
    /// sponsored tx for the account may be authorized.
    function revoke() external {
        revoked[msg.sender] = true;
        emit Revoked(msg.sender);
    }

    /// @notice Authorize a sponsored tx fee for `account`. Called by the
    /// sponsorship path BEFORE the tx executes. Reverts (and the sponsored tx
    /// must be rejected) when revoked, over the daily cap, over the sponsor
    /// quota, or over the sponsor's funded balance.
    /// @dev Records the fee optimistically; `settle` corrects to the actual
    /// charged fee afterwards.
    function authorize(address account, uint256 fee) external {
        if (revoked[account]) revert SponsorRevoked(account);
        uint256 d = _day();
        uint256 spent = dayOf[account] == d ? spentToday[account] : 0;
        uint256 cap = capOf(account);
        if (spent + fee > cap) revert DailyCapExceeded(account, spent, fee, cap);
        if (sponsorSpent + fee > sponsorQuota) {
            revert SponsorQuotaExceeded(sponsorSpent, fee, sponsorQuota);
        }
        if (address(this).balance < fee) {
            revert InsufficientSponsorBalance(address(this).balance, fee);
        }
        dayOf[account] = d;
        spentToday[account] = spent + fee;
        sponsorSpent += fee;
        emit Authorized(account, fee, spent + fee, sponsorSpent);
    }

    /// @notice Correct the books to the fee actually charged. If the actual
    /// fee is lower than estimated, the difference is released back to the
    /// account's daily allowance and the sponsor quota.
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

    function _day() internal view returns (uint256) {
        return block.timestamp / 1 days;
    }
}
