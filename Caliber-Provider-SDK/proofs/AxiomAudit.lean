module
public import Caliber
public import CaliberActuator
public import CaliberGovernor
public import CaliberAdapter
public import CaliberCluster
public import CaliberPool
public import CaliberReport
public import CaliberProvider
public import CaliberEnvelope
public import CaliberWeights
public import CaliberWelford
public import CaliberStride
public import CaliberDepth
public import CaliberDefer
public import CaliberGovernedAdapter
public import CaliberRoute
public import CaliberFlow
public import Precedence
public import Expander

#print axioms CaliberGovernor.deficit_le_cap
#print axioms CaliberGovernor.settle_deficit_le_cap
#print axioms CaliberGovernor.settle_ge_floor
#print axioms CaliberGovernor.recovery_bounded
#print axioms CaliberGovernor.bucket_le_burst
#print axioms CaliberGovernor.share_sum_le_pool
#print axioms CaliberGovernor.sum_share_le_div
#print axioms CaliberGovernor.div_add_div_le
#print axioms CaliberGovernor.paceDelay_le_cap
#print axioms CaliberGovernor.paceDelay_ge_left
#print axioms CaliberGovernor.paceDelay_ge_right
#print axioms CaliberGovernor.paceDelay_zero
#print axioms CaliberAdapter.concurrent_no_spacing
#print axioms CaliberAdapter.queued_strict_mono
#print axioms CaliberAdapter.queued_vs_concurrent
#print axioms CaliberAdapter.queued_single
#print axioms CaliberAdapter.queued_zero_delay_no_spacing
#print axioms CaliberCluster.cluster_delay_ge_root
#print axioms CaliberCluster.cluster_delay_le
#print axioms CaliberCluster.settle_deficit_le_cap
#print axioms CaliberCluster.split_sum_le_global
#print axioms CaliberPool.pick_mem
#print axioms CaliberPool.pick_exists
#print axioms CaliberPool.last_healthy_survives
#print axioms CaliberPool.no_demote_below_threshold
#print axioms CaliberReport.report_mem
#print axioms CaliberReport.no_source_no_rows
#print axioms CaliberReport.absent_is_not_zero
#print axioms CaliberReport.row_count_empty
#print axioms CaliberProvider.pickFactory_mem
#print axioms CaliberProvider.pickFactory_prefix
#print axioms CaliberProvider.no_prefix_no_factory
#print axioms CaliberProvider.explicit_wins
#print axioms CaliberEnvelope.nest_le_fence
#print axioms CaliberEnvelope.nest_of_user_exceeds
#print axioms CaliberEnvelope.nest_idem
#print axioms CaliberEnvelope.nest_nest
#print axioms CaliberEnvelope.envelope_shares_le_fence
#print axioms CaliberEnvelope.cappedPace_le_cap
#print axioms CaliberEnvelope.patience_never_increases
#print axioms CaliberEnvelope.patience_of_user_exceeds

#print axioms CaliberWeights.clamp_nonneg
#print axioms CaliberWeights.clamp_negative
#print axioms CaliberWeights.zero_total_no_share
#print axioms CaliberWeights.shareOf_eq_share
#print axioms CaliberWeights.declared_shares_le_pool
#print axioms CaliberWeights.all_zero_shares_zero
#print axioms CaliberWeights.shareOf_le_pool

#print axioms CaliberWelford.delta2_eq
#print axioms CaliberWelford.m2_growth
#print axioms CaliberWelford.count_den_ne
#print axioms CaliberWelford.m2_mono
#print axioms CaliberWelford.m2_nonneg
#print axioms CaliberWelford.fold_m2_nonneg
#print axioms CaliberWelford.variance_nonneg
#print axioms CaliberWelford.constant_delta_zero

#print axioms CaliberStride.rebase_ge_vtime
#print axioms CaliberStride.rebase_lifts_stale
#print axioms CaliberStride.rebase_leaves_ahead
#print axioms CaliberStride.catchup_owes
#print axioms CaliberStride.catchup_needs
#print axioms CaliberStride.rebase_no_burst
#print axioms CaliberStride.weightFloor_pos
#print axioms CaliberStride.stride_pos
#print axioms CaliberStride.stride_antitone
#print axioms CaliberStride.weightFloor_identity

#print axioms CaliberDepth.serve_le_depth
#print axioms CaliberDepth.serve_le_available
#print axioms CaliberDepth.serve_zero
#print axioms CaliberDepth.serve_identity_below
#print axioms CaliberDepth.serve_identity_above
#print axioms CaliberDepth.serve_mono
#print axioms CaliberDepth.depthFloor_negative
#print axioms CaliberDepth.take_sum_le
#print axioms CaliberDepth.served_shares_le_pool

#print axioms CaliberDefer.defer_iff
#print axioms CaliberDefer.not_deferred_le
#print axioms CaliberDefer.deferred_implies_capped
#print axioms CaliberDefer.defer_preserves_fitting
#print axioms CaliberDefer.deferred_sends_nothing
#print axioms CaliberDefer.sent_delay_le_patience
#print axioms CaliberDefer.sent_never_at_cap
#print axioms CaliberDefer.defer_never_lengthens

#print axioms CaliberGovernedAdapter.retry_excess_witness
#print axioms CaliberGovernedAdapter.turnCharge_eq_max
#print axioms CaliberGovernedAdapter.turnCharge_single
#print axioms CaliberGovernedAdapter.forgive_full
#print axioms CaliberGovernedAdapter.forgive_none
#print axioms CaliberGovernedAdapter.forgive_clamp
#print axioms CaliberGovernedAdapter.forgive_self
#print axioms CaliberGovernedAdapter.forgive_turn

#print axioms CaliberRoute.head?_mem
#print axioms CaliberRoute.head?_isSome
#print axioms CaliberRoute.candidates_mem
#print axioms CaliberRoute.route_honours_healthy
#print axioms CaliberRoute.route_ignores_demoted
#print axioms CaliberRoute.route_no_pref
#print axioms CaliberRoute.route_mem
#print axioms CaliberRoute.route_exists
#print axioms CaliberRoute.route_honoured_mem

#print axioms CaliberFlow.reserved_spacing
#print axioms CaliberFlow.zero_pace_no_spacing
#print axioms CaliberFlow.slept_no_reservation
#print axioms CaliberFlow.spacing_needs_both

#print axioms Precedence.partner_gt_operator
#print axioms Precedence.operator_gt_user
#print axioms Precedence.partner_gt_user
#print axioms Precedence.rank_injective
#print axioms Precedence.distinct_weights_not_tied
#print axioms Precedence.live_user_is_partner
#print axioms Precedence.synthetic_partner_tag_is_partner
#print axioms Precedence.synthetic_untagged_unweighted
#print axioms Precedence.live_other_is_user
#print axioms Precedence.classify_deterministic
#print axioms Precedence.canonical_partner_tag
#print axioms Precedence.canonical_operator_tag
#print axioms Precedence.canonical_user_tag

#print axioms Expander.displayLimit_identity
#print axioms Expander.displayLimit_ge
#print axioms Expander.remaining_ge
#print axioms Expander.percent_le
#print axioms Expander.display_is_measurement
#print axioms Expander.remaining_eq_zero_iff
#print axioms Expander.hint_display

-- CaliberActuator was imported but never printed, so its theorems carried no
-- receipt: measured 2026-11-30, zero `CaliberActuator.` lines in this file while
-- the module was a build root. The import check could not see it, because the
-- import was present. These are the load-bearing ones plus the window-ceiling
-- fragment that lets a congestion preset turn the knob.
#print axioms CaliberActuator.rateFor_le
#print axioms CaliberActuator.rateFor_full
#print axioms CaliberActuator.rateFor_pos
#print axioms CaliberActuator.effectiveRate_pos
#print axioms CaliberActuator.shed_zero_below_eight
#print axioms CaliberActuator.deficitOf_zero_rate
#print axioms CaliberActuator.paceDelay_le_cap
#print axioms CaliberActuator.interactive_never_paces
#print axioms CaliberActuator.fairShare_le_pool
#print axioms CaliberActuator.rateForIn_le
#print axioms CaliberActuator.rateForIn_max_window
#print axioms CaliberActuator.rateForIn_antitone
#print axioms CaliberActuator.rateForIn_zero_ceiling
