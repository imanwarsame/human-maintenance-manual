// How much heavier the next session's suggested weight is, in kg of total load.
// 2.5 kg is the smallest step for one weight. A bar, a plate-loaded machine or a
// pair of dumbbells takes that on each side, so the total goes up by 5.
const ONE_WEIGHT_KG = 2.5;
const BOTH_SIDES_KG = 5;

// One arm or leg at a time, a single weight held in both hands, or a cable stack.
const ONE_WEIGHT =
  /\b(single|one)[- ]?(arm|leg|side)|unilateral|alternating|each side|per side|\blunges?\b|split squat|step[- ]?ups?\b|goblet|kettlebell|cable|rope|bodyweight/i;

const BOTH_SIDES =
  /barbell|dumbbells?\b|\b[bd]b\b|trap bar|deadlifts?\b|\brdls?\b|squats?\b|bench press|(chest|leg|overhead|shoulder|military) press|hip thrusts?\b|bent[- ]over rows?\b/i;

/** `bothSides` is the planner's own word on it; without that, go by the name. */
export function progressionStep(name: string, bothSides?: boolean): number {
  const both = bothSides ?? (!ONE_WEIGHT.test(name) && BOTH_SIDES.test(name));
  return both ? BOTH_SIDES_KG : ONE_WEIGHT_KG;
}
