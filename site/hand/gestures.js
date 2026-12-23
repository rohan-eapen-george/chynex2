// Joint-space studies of familiar gestures, using the original articulated model.
// These poses illustrate movement; they are not a hardware actuation solver.
export const gestures = {
    paper: [0, 0, 0, 0, 0],
    rock: [1, 1, 1, 1, 1],
    scissors: [1, 0, 0, 1, 1]
};
export function blendGesture(from, to, progress) {
    const t = Math.max(0, Math.min(1, progress));
    const eased = t * t * (3 - 2 * t);
    return from.map((value, i) => value + (to[i] - value) * eased);
}
