// The event types of the sound block: the only list (task U, rework cycle 1).
// High-level form: ./README.md, part "Event types". No import, no DOM, no global.

// The event types of task A (docs/specs/task-a-basic-game.md) and of task J
// (docs/specs/task-j-special-targets.md). A contract, not a tunable value.
export const EVENT_TYPES = Object.freeze([
  'button',
  'match-start',
  'target-spawn',
  'hit',
  'target-lost',
  'life-lost',
  'match-end',
  'bonus-hit',
  'forbidden-hit',
  'target-gone',
]);

// The event of a tap in the mute button (task U, docs/specs/task-u-music-mute.md).
export const MUTE_EVENT_TYPE = 'mute';
