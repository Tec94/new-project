// Which recorded parts make up a note, and what stops one from being made. No page code here, so the tests can load it.
export const parts = ({ goal, hard }) => ['open', hard, goal, `${goal}-end`];

/** The date a night belongs to. 1 a.m. is still last night. */
export const nightOf = (d) => new Date(d - 5 * 3600e3 - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 10);

const CARE = /\b(kill(ing)? my ?self|end(ing)? my (own )?life|end it all|suicid\w*|self[- ]?harm\w*|hurt(ing)? my ?self|cut(ting)? my ?self|(don'?t|do not) want to (live|be alive|be here anymore|wake up)|(can'?t|cannot) go on|want to die|better off dead)\b/i;
export const needsCare = (text) => CARE.test(text.replaceAll('’', "'"));

/** Which night it is, and how many of the seven have been heard. `nights` holds every night with a press of play. */
export function tonight({ nights, done }, today) {
  const played = nights.includes(today);
  return { night: Math.min(7, nights.length + (played ? 0 : 1)), heard: Math.min(7, nights.length - (played && done !== today ? 1 : 0)), sky: Math.min(7, nights.length) };
}
